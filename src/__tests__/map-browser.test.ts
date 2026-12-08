/**
 * Unit tests for MapBrowserModel — pure map-browser filter/favorites/recents logic.
 *
 * Regression target: the v3.1.22 key-conflict bug (type-ahead filter was starved
 * because action handlers consumed letters first). These tests lock in the FILTER
 * SEMANTICS; the key-disjointness contract is enforced by MAP_BROWSER_FILTER_KEYS
 * + WorldScene's input routing (actions use only non-alphanumeric keys).
 *
 * Run with: npx tsx src/__tests__/map-browser.test.ts
 */

import {
	MapBrowserModel,
	MemoryMapBrowserStorage,
	MAP_BROWSER_FILTER_KEYS,
	MAP_BROWSER_ACTION_KEYS,
} from '../renderer/shared/MapBrowserModel';

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string): void {
	if (condition) { passed++; console.log(`  ✅ ${message}`); }
	else { failed++; console.error(`  ❌ ${message}`); }
}

function assertEqual(actual: unknown, expected: unknown, message: string): void {
	const a = JSON.stringify(actual);
	const e = JSON.stringify(expected);
	if (a === e) { passed++; console.log(`  ✅ ${message}`); }
	else { failed++; console.error(`  ❌ ${message} — expected ${e}, got ${a}`); }
}

const MAPS = [
	'TOWNYUUUpstairsYuusRoom',
	'TOWNYUUUpstairs',
	'TOWNYUUDownstairs',
	'SCHOOLHallway',
	'CITYDowntown',
	'FAMILYLivingRoom',
	'ZOOEntrance',
];

function makeModel(storage = new MemoryMapBrowserStorage()): MapBrowserModel {
	const m = new MapBrowserModel(storage);
	m.open(MAPS);
	return m;
}

// ============================================================
// Key-disjointness contract (the v3.1.22 invariant)
// ============================================================
console.log('\n🔑 Key Disjointness Contract (v3.1.22 regression)');

{
	// No action key may be a filter key (letters/digits). This is the structural
	// guarantee that an action handler can never consume a letter before the filter.
	const filterSet = new Set(MAP_BROWSER_FILTER_KEYS);
	const overlap = MAP_BROWSER_ACTION_KEYS.filter((k) => filterSet.has(k.toLowerCase()));
	assertEqual(overlap, [], 'action keys share nothing with the a-z0-9 filter key set');
	assert(MAP_BROWSER_FILTER_KEYS.includes('w'), 'filter accepts "w" (was lost to isUpPressed)');
	assert(MAP_BROWSER_FILTER_KEYS.includes('s'), 'filter accepts "s" (was lost to isDownPressed)');
	assert(MAP_BROWSER_FILTER_KEYS.includes('z'), 'filter accepts "z" (was lost to isActionPressed)');
	assert(MAP_BROWSER_FILTER_KEYS.includes('c'), 'filter accepts "c" (was lost to Start-Map action)');
	assert(MAP_BROWSER_FILTER_KEYS.includes('f'), 'filter accepts "f" (was lost to Favorite action)');
	assert(MAP_BROWSER_FILTER_KEYS.includes('v'), 'filter accepts "v" (was lost to View action)');
}

// ============================================================
// Type-ahead filter semantics
// ============================================================
console.log('\n🔎 Type-Ahead Filter Semantics');

{
	const m = makeModel();
	assertEqual(m.getFiltered().length, MAPS.length, 'empty filter shows all maps');
	for (const ch of 'town') m.appendFilter(ch);
	assertEqual(m.getFilter(), 'town', 'filter accumulates typed characters');
	const results = m.getFiltered();
	assert(results.every((n) => n.toLowerCase().includes('town')), 'results all contain "town" (case-insensitive)');
	assert(results.includes('TOWNYUUUpstairsYuusRoom'), 'matches TOWNYUUUpstairsYuusRoom');
}

{
	// The exact regression: names containing w/s/z/c/f/v must be searchable.
	const m = makeModel();
	for (const ch of 'school') m.appendFilter(ch);
	assertEqual(m.getFiltered(), ['SCHOOLHallway'], 'typing "school" finds SCHOOLHallway (uses c,h,o,l,s)');
}

{
	const m = makeModel();
	for (const ch of 'zoo') m.appendFilter(ch);
	assertEqual(m.getFiltered(), ['ZOOEntrance'], 'typing "zoo" finds ZOOEntrance (uses z)');
}

{
	const m = makeModel();
	for (const ch of 'city') m.appendFilter(ch);
	assertEqual(m.getFiltered(), ['CITYDowntown'], 'typing "city" finds CITYDowntown (uses c)');
}

{
	const m = makeModel();
	for (const ch of 'family') m.appendFilter(ch);
	assertEqual(m.getFiltered(), ['FAMILYLivingRoom'], 'typing "family" finds FAMILYLivingRoom (uses f,a,m,i,l,y)');
}

{
	const m = makeModel();
	for (const ch of 'town') m.appendFilter(ch);
	m.backspaceFilter();
	assertEqual(m.getFilter(), 'tow', 'backspace removes one character');
	m.backspaceFilter();
	m.backspaceFilter();
	m.backspaceFilter();
	assertEqual(m.getFilter(), '', 'backspace down to empty filter');
	assertEqual(m.getFiltered().length, MAPS.length, 'empty filter restores full list');
}

{
	const m = makeModel();
	// Case-insensitivity: mixed-case input folds to lowercase for matching.
	m.appendFilter('z');
	m.appendFilter('O');
	m.appendFilter('o');
	assertEqual(m.getFilter(), 'zOo', 'appendFilter keeps characters as typed');
	assertEqual(m.getFiltered(), ['ZOOEntrance'], 'mixed-case "zOo" folds to "zoo" and matches ZOOEntrance');
}

{
	const m = makeModel();
	m.appendFilter('!'); // non-filter char must be ignored (enforces the key contract)
	assertEqual(m.getFilter(), '', 'non-alphanumeric input is rejected by appendFilter');
}

// ============================================================
// View modes
// ============================================================
console.log('\n📋 View Modes');

{
	const m = makeModel();
	assertEqual(m.getView(), 'all', 'starts in "all" view');
	m.toggleFavorite('SCHOOLHallway');
	assertEqual(m.cycleView(), 'favorites', 'cycle all -> favorites');
	assertEqual(m.getFiltered(), ['SCHOOLHallway'], 'favorites view shows only favorited maps');
	assertEqual(m.cycleView(), 'recent', 'cycle favorites -> recent');
	assertEqual(m.getFiltered(), [], 'recent view is empty before any visits');
	assertEqual(m.cycleView(), 'all', 'cycle recent -> all');
	assertEqual(m.getFiltered().length, MAPS.length, 'back to all shows everything');
}

{
	const m = makeModel();
	for (const ch of 'hall') m.appendFilter(ch);
	assertEqual(m.getFiltered(), ['SCHOOLHallway'], 'filter works within "all" view');
	m.toggleFavorite('SCHOOLHallway');
	m.cycleView(); // -> favorites (filter "hall" is still active)
	assertEqual(m.getFiltered(), ['SCHOOLHallway'], 'filter composes with favorites view (same filter, narrowed pool)');
}

// ============================================================
// Favorites
// ============================================================
console.log('\n⭐ Favorites');

{
	const storage = new MemoryMapBrowserStorage();
	const events: Array<[string, boolean]> = [];
	const m = new MapBrowserModel(storage, (name, now) => events.push([name, now]));
	m.open(MAPS);

	assertEqual(m.isFavorite('CITYDowntown'), false, 'starts unfavorited');
	assertEqual(m.toggleFavorite('CITYDowntown'), true, 'toggle -> favorited');
	assertEqual(m.isFavorite('CITYDowntown'), true, 'now favorited');
	assertEqual(m.toggleFavorite('CITYDowntown'), false, 'toggle again -> unfavorited');
	assertEqual(m.isFavorite('CITYDowntown'), false, 'now unfavorited');
	assertEqual(events, [['CITYDowntown', true], ['CITYDowntown', false]], 'favorite toggled listener fires with correct state');
}

{
	const storage = new MemoryMapBrowserStorage();
	const m1 = new MapBrowserModel(storage);
	m1.open(MAPS);
	m1.toggleFavorite('ZOOEntrance');
	m1.toggleFavorite('CITYDowntown');

	// New model on same storage = persistence round-trip.
	const m2 = new MapBrowserModel(storage);
	m2.open(MAPS);
	assertEqual(m2.isFavorite('ZOOEntrance'), true, 'favorite persists across model instances');
	assertEqual(m2.isFavorite('CITYDowntown'), true, 'second favorite persists');
	assertEqual(m2.getFavorites(), ['CITYDowntown', 'ZOOEntrance'], 'favorites ordered most-recent-first');
}

{
	const storage = new MemoryMapBrowserStorage();
	storage.setItem('bobsgame_map_favs', '{corrupt json');
	const m = new MapBrowserModel(storage);
	m.open(MAPS);
	assertEqual(m.getFavorites(), [], 'corrupt favorites JSON degrades to empty (no crash)');
	assertEqual(m.getFiltered().length, MAPS.length, 'browser still works after corrupt prefs');
}

// ============================================================
// Recents
// ============================================================
console.log('\n🕘 Recents');

{
	const storage = new MemoryMapBrowserStorage();
	const m = new MapBrowserModel(storage);
	m.open(MAPS);
	m.pushRecent('TOWNYUUUpstairs');
	m.pushRecent('SCHOOLHallway');
	m.pushRecent('CITYDowntown');
	assertEqual(m.getRecent(), ['CITYDowntown', 'SCHOOLHallway', 'TOWNYUUUpstairs'], 'recents are most-recent-first');

	m.pushRecent('SCHOOLHallway'); // revisit -> moves to front, de-dupes
	assertEqual(m.getRecent(), ['SCHOOLHallway', 'CITYDowntown', 'TOWNYUUUpstairs'], 'revisit de-duplicates and promotes to front');
}

{
	const storage = new MemoryMapBrowserStorage();
	const m = new MapBrowserModel(storage);
	m.open(MAPS);
	for (let i = 0; i < 30; i++) m.pushRecent(`MAP${i}`);
	assertEqual(m.getRecent().length, 20, 'recents capped at 20');
	assertEqual(m.getRecent()[0], 'MAP29', 'most recent kept at front after cap');
}

{
	const storage = new MemoryMapBrowserStorage();
	const m = new MapBrowserModel(storage);
	m.open(MAPS);
	m.pushRecent('GHOSTTOWNDeleted'); // not in the known set
	m.cycleView(); // -> favorites
	m.cycleView(); // -> recent
	assertEqual(m.getFiltered(), [], 'recent view drops maps not in the known set');
}

{
	const storage = new MemoryMapBrowserStorage();
	const m1 = new MapBrowserModel(storage);
	m1.open(MAPS);
	m1.pushRecent('TOWNYUUDownstairs');
	const m2 = new MapBrowserModel(storage);
	m2.open(MAPS);
	assertEqual(m2.getRecent(), ['TOWNYUUDownstairs'], 'recents persist across model instances');
}

// ============================================================
// Open / reset
// ============================================================
console.log('\n🔁 Open / Reset');

{
	const m = makeModel();
	for (const ch of 'city') m.appendFilter(ch);
	m.toggleFavorite('CITYDowntown');
	m.cycleView();
	m.open(MAPS); // re-open resets view + filter, keeps persisted favorites/recents
	assertEqual(m.getView(), 'all', 're-open resets view to "all"');
	assertEqual(m.getFilter(), '', 're-open clears the filter');
	assertEqual(m.isFavorite('CITYDowntown'), true, 're-open keeps persisted favorites');
}

// ============================================================
// Results
// ============================================================
console.log('\n' + '='.repeat(50));
console.log(`  MapBrowserModel Results: ${passed} passed, ${failed} failed`);
console.log('='.repeat(50));
if (failed > 0) process.exit(1);
