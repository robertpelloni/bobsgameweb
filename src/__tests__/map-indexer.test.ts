/**
 * MapIndexer.indexLegacyAssets() — world-graph integrity validator test.
 *
 * WHY: `indexLegacyAssets()` used to be a no-op stub. It now scans the legacy door
 * graph and reports broken destinations / dangling arrivals / unreachable maps. This
 * test exercises it against the real door data. Note: the full 280-map corpus is loaded
 * by an async fetch in the browser and is EMPTY in bare Node/tsx, so the validator must
 * NOT report false "broken" links when the corpus isn't loaded (it reports them as
 * "unverified" instead). We assert the reliable door-graph invariants here.
 *
 * Run: npx tsx src/__tests__/map-indexer.test.ts
 */
import { MapIndexer } from "../renderer/engine/map/MapIndexer";

let passed = 0;
let failed = 0;
function assert(condition: boolean, message: string): void {
	if (condition) { passed++; console.log(`  PASS ${message}`); }
	else { failed++; console.error(`  FAIL ${message}`); }
}

const s = await MapIndexer.indexLegacyAssets();

assert(Number.isFinite(s.mapsWithDoors) && s.mapsWithDoors > 0,
	`found maps with door graphs (${s.mapsWithDoors})`);
assert(Number.isFinite(s.totalDoors) && s.totalDoors > 0,
	`door count is positive (${s.totalDoors})`);
assert(Number.isFinite(s.totalWarps) && s.totalWarps >= 0,
	`warp count is finite and non-negative (${s.totalWarps})`);
assert(Array.isArray(s.brokenDestinations) && Array.isArray(s.danglingArrivals)
	&& Array.isArray(s.unverifiedDestinations) && Array.isArray(s.unreachableMaps),
	"all integrity collections are arrays");

// The validator must not fabricate broken links when the corpus is not loaded: with an
// empty corpus, every unconfirmable destination must land in `unverifiedDestinations`,
// and `brokenDestinations` must stay empty (no false severed-link alarms).
if (!s.corpusLoaded) {
	assert(s.brokenDestinations.length === 0,
		`no false "broken" links when the corpus is not loaded (${s.brokenDestinations.length})`);
	console.log(`  (corpus not loaded in Node — ${s.unverifiedDestinations.length} destinations reported unverified, not broken)`);
} else {
	// Corpus loaded (browser): broken links are authoritative. Keep them a minority.
	assert(s.brokenDestinations.length < s.totalDoors,
		`broken destinations are a minority of doors (not a severed graph): ${s.brokenDestinations.length}/${s.totalDoors}`);
	assert(s.danglingArrivals.length < s.totalDoors,
		`dangling arrivals are a minority of doors: ${s.danglingArrivals.length}/${s.totalDoors}`);
}

// Structural sanity: every collection's contents are well-formed strings.
assert(s.brokenDestinations.every((x) => typeof x === "string" && x.includes("->")),
	"broken destination entries are well-formed map->map refs");
assert(s.danglingArrivals.every((x) => typeof x === "string" && x.includes("#")),
	"dangling arrival entries are well-formed map#door refs");

console.log(`\n📊 World-graph integrity:`);
console.log(`  Maps with doors     : ${s.mapsWithDoors}`);
console.log(`  Doors / warps       : ${s.totalDoors} / ${s.totalWarps}`);
console.log(`  Broken destinations : ${s.brokenDestinations.length}`);
console.log(`  Unverified (no corpus): ${s.unverifiedDestinations.length}`);
console.log(`  Dangling arrivals   : ${s.danglingArrivals.length}`);
console.log(`  Unreachable maps    : ${s.unreachableMaps.length}`);

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
