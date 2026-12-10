#!/usr/bin/env node
/**
 * run-tests.mjs — parallel unit-test runner for the tsx-based test suites.
 *
 * WHY: The old `run-tests.sh` ran every `src/__tests__/*.test.ts` SEQUENTIALLY, so 25+
 * tsx cold-starts (~10s each) plus a few heavy suites pushed the full gate past 500s. It
 * also grepped only for a `Results:` line, so tests printing `N passed, N failed`
 * (physics-stress, shop-config, ...) were tallied as "0 passed, 0 failed" — false
 * confidence. This runner:
 *   1. Runs suites concurrently (default 4; override with CONCURRENCY=N) — one tsx
 *      cold-start is unavoidable, but N at once collapses the wall-clock time.
 *   2. Uses the child's EXIT CODE as the pass/fail source of truth (a failing suite
 *      exits non-zero), and parses `N passed` / `N failed` from the tail robustly
 *      regardless of the `Results:` prefix.
 *   3. Throttles each child to below-normal priority (nice) so the workstation stays
 *      responsive while the suite hammers the CPU.
 *
 * Usage:
 *   node scripts/run-tests.mjs                 # run all unit suites, 4 at a time
 *   node scripts/run-tests.mjs --filter puzzle # only suites matching "puzzle"
 *   CONCURRENCY=8 node scripts/run-tests.mjs   # run 8 at a time
 *
 * Exit code is non-zero if any suite fails.
 */
import { readdirSync, rmSync, mkdtempSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir, cpus } from "node:os";
import { join, basename } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const TEST_DIR = join(ROOT, "src", "__tests__");
// CPU-adaptive default concurrency: half the cores (min 2, max 8). Parallel enough to collapse the
// wall-clock across 40+ tsx cold-starts without starving the workstation; CONCURRENCY env overrides.
const DEFAULT_CONCURRENCY = Math.min(8, Math.max(2, Math.ceil(cpus().length / 2)));
const CONCURRENCY = Math.max(1, parseInt(process.env.CONCURRENCY ?? String(DEFAULT_CONCURRENCY), 10) || DEFAULT_CONCURRENCY);
// Per-suite timeout: a hung suite is killed (and marked failed) so one stuck test can't block the pool.
const SUITE_TIMEOUT_MS = Math.max(30, parseInt(process.env.SUITE_TIMEOUT_S ?? "180", 10) || 180) * 1000;

// --- CLI: --filter <pattern> --------------------------------------------------
const filterIdx = process.argv.indexOf("--filter");
const FILTER = filterIdx >= 0 ? (process.argv[filterIdx + 1] ?? "") : "";

// --- Discover unit suites (skip Playwright visual/ which needs a browser) ------
const suites = readdirSync(TEST_DIR)
	.filter((f) => f.endsWith(".test.ts"))
	.map((f) => join(TEST_DIR, f))
	.filter((p) => !p.includes(`${join("src", "__tests__", "visual")}`))
	.filter((p) => (FILTER ? basename(p).includes(FILTER) : true))
	.sort();

if (suites.length === 0) {
	console.error(`No test suites matched${FILTER ? ` filter "${FILTER}"` : ""}.`);
	process.exit(1);
}

console.log("==========================================");
console.log("  bob's game — Unit Test Suite Runner (parallel)");
console.log(`  ${suites.length} suites · concurrency ${CONCURRENCY}${FILTER ? ` · filter "${FILTER}"` : ""}`);
console.log("==========================================\n");

const resultsDir = mkdtempSync(join(tmpdir(), "bobs-tests-"));

/** Run one suite with `nice` (below-normal priority) and capture output + exit code. */
function runSuite(file) {
	return new Promise((resolve) => {
		const outPath = join(resultsDir, `${basename(file)}.out`);
		// `nice` throttles CPU priority; on platforms without it the shell falls back.
		// `nice` throttles CPU priority on POSIX so the workstation stays responsive;
		// Windows has no `nice`, so it runs at normal priority there. The command is
		// passed as ONE shell string (not an args array) to avoid the DEP0190 warning.
		const useNice = process.platform !== "win32";
		const quoted = `"${file}"`;
		const cmdLine = useNice ? `nice -n 10 npx tsx ${quoted}` : `npx tsx ${quoted}`;
		const child = spawn(cmdLine, { cwd: ROOT, shell: true });
		let out = "";
		let timedOut = false;
		// Kill a hung suite after SUITE_TIMEOUT_MS so a single stuck test can't block the whole pool.
		const timer = setTimeout(() => {
			timedOut = true;
			try {
				child.kill("SIGTERM");
			} catch {
				/* child already exited */
			}
		}, SUITE_TIMEOUT_MS);
		child.stdout.on("data", (d) => (out += d));
		child.stderr.on("data", (d) => (out += d));
		child.on("close", (code) => {
			clearTimeout(timer);
			if (timedOut) out += `\n[run-tests] suite timed out after ${SUITE_TIMEOUT_MS / 1000}s and was killed\n`;
			writeFileSync(outPath, out, "utf8");
			resolve({ file, code: timedOut ? 1 : (code ?? 1), out });
		});
		child.on("error", (e) => {
			clearTimeout(timer);
			writeFileSync(outPath, String(e), "utf8");
			resolve({ file, code: 1, out: String(e) });
		});
	});
}

/** Parse `N passed` / `N failed` from the tail of a suite's output (format-agnostic). */
function parseCounts(out) {
	const tail = out.slice(-2000);
	const pass = tail.match(/(\d+)\s+passed/);
	const fail = tail.match(/(\d+)\s+failed/);
	return {
		passed: pass ? parseInt(pass[1], 10) : 0,
		failed: fail ? parseInt(fail[1], 10) : 0,
	};
}

// --- Worker pool: keep CONCURRENCY children in flight -------------------------
const results = [];
let next = 0;
async function worker() {
	while (next < suites.length) {
		const i = next++;
		const file = suites[i];
		const name = basename(file);
		process.stdout.write(`▶ ${name} ...\n`);
		const r = await runSuite(file);
		const counts = parseCounts(r.out);
		// A suite is green only if it exited 0 AND didn't report failed assertions.
		const ok = r.code === 0 && counts.failed === 0;
		results[i] = { name, ok, code: r.code, ...counts, out: r.out };
		console.log(`  ${ok ? "✅" : "❌"} ${name}: ${counts.passed} passed, ${counts.failed} failed${r.code !== 0 ? ` (exit ${r.code})` : ""}`);
	}
}
await Promise.all(Array.from({ length: Math.min(CONCURRENCY, suites.length) }, worker));

// --- Aggregate ----------------------------------------------------------------
let totalPass = 0;
let totalFail = 0;
const failedSuites = [];
for (const r of results) {
	if (!r) continue;
	totalPass += r.passed;
	totalFail += r.failed;
	if (!r.ok) failedSuites.push(r.name);
}

console.log("\n==========================================");
console.log(`  TOTAL: ${totalPass} passed, ${totalFail} failed`);
console.log(`  Suites: ${results.filter((r) => r?.ok).length}/${suites.length} green`);
if (failedSuites.length) {
	console.log("  ❌ Failed suites:");
	for (const s of failedSuites) console.log(`     - ${s}`);
}
console.log("==========================================");

rmSync(resultsDir, { recursive: true, force: true });
process.exit(failedSuites.length > 0 || totalFail > 0 ? 1 : 0);
