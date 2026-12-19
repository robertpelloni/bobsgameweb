/**
 * Tests for the Simple/Advanced interface mode (Stage 4, Dec 18, 2026 —
 * Robert's Dec 15 ruling for this game: a Settings Standard/Full switch
 * AND a dashboard Extras entry point, confirmed as this lane's own case
 * under the Dec 18 case-by-case mode rule).
 *
 * The switch itself is UIParity (shared/UIParity.ts):
 *   - SIMPLE ('parity', the default) shows only parity-tier elements.
 *   - ADVANCED ('innovation') reveals advanced-tier elements (editors,
 *     deep systems, tech demos) — nothing is removed in either mode.
 * SettingsScene's "Interface Mode" row and MainMenuScene's "Extras" card
 * both drive this same module; these tests lock the gating contract they
 * rely on. Headless-safe: with no localStorage, UIParity falls back to
 * in-memory state at the parity default.
 *
 * Run: npx tsx src/__tests__/ui-parity-mode.test.ts
 */
let passed = 0, failed = 0;
function assert(c: boolean, m: string) { if (c) { passed++; console.log(`  ✅ ${m}`); } else { failed++; console.error(`  ❌ ${m}`); } }

import { UIParity } from "../shared/UIParity";

console.log("\n📦 UIParity Simple/Advanced mode Tests");

{
	assert(UIParity.get() === "parity", "default mode is parity (SIMPLE)");
	assert(UIParity.isParity() === true, "isParity() true by default");
	assert(UIParity.visible("parity") === true, "parity-tier elements visible in SIMPLE");
	assert(UIParity.visible("advanced") === false, "advanced-tier elements (Extras) hidden in SIMPLE");
	assert(UIParity.visible() === true, "untagged elements default to visible in both modes");

	UIParity.set("innovation");
	assert(UIParity.isInnovation() === true, "set('innovation') enters ADVANCED");
	assert(UIParity.visible("advanced") === true, "advanced-tier elements visible in ADVANCED");
	assert(UIParity.visible("parity") === true, "parity-tier elements still visible in ADVANCED (nothing removed)");

	const flipped = UIParity.toggle();
	assert(flipped === "parity" && UIParity.isParity(), "toggle() flips ADVANCED back to SIMPLE");
	assert(UIParity.visible("advanced") === false, "advanced-tier hidden again after flip back");

	let seen: string | null = null;
	const off = UIParity.onChange((m) => { seen = m; });
	UIParity.set("innovation");
	assert(seen === "innovation", "onChange listener notified of mode change");
	off();
	UIParity.set("parity");
	assert(seen === "innovation", "unsubscribed listener not notified again");

	// Leave the shared singleton at the default for any later suite in-process.
	UIParity.set("parity");
}

console.log(`\n${"=".repeat(50)}`);
console.log(`Results: ${passed} passed, ${failed} failed, ${passed + failed} total`);
if (failed > 0) process.exit(1);
