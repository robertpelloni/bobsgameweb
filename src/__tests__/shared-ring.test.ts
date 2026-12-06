/**
 * Unit tests for SharedArrayBufferRing — IDEAS.md #6 (zero-copy worker ring).
 *
 * Run with: npx tsx src/__tests__/shared-ring.test.ts
 */

import {
    SharedGridRing,
    GridRingReader,
    DEFAULT_RING_CONFIG,
    decompressGrid,
} from '../renderer/engine/network/SharedArrayBufferRing';

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string): void {
	if (condition) { passed++; console.log(`  ✅ ${message}`); }
	else { failed++; console.error(`  ❌ ${message}`); }
}

function assertEqual(actual: unknown, expected: unknown, message: string): void {
	if (JSON.stringify(actual) === JSON.stringify(expected)) {
		passed++; console.log(`  ✅ ${message}`);
	} else {
		failed++; console.error(`  ❌ ${message} — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
	}
}

// ============================================================
// Default Config Tests
// ============================================================

console.log("\n⚙️ Default Config Tests");

{
	assertEqual(DEFAULT_RING_CONFIG.maxOpponents, 100, 'Default max opponents is 100');
	assertEqual(DEFAULT_RING_CONFIG.maxWidth, 10, 'Default max width is 10');
	assertEqual(DEFAULT_RING_CONFIG.maxHeight, 20, 'Default max height is 20');
}

// ============================================================
// Ring Construction Tests
// ============================================================

console.log("\n🏗️ Ring Construction Tests");

{
	const ring = new SharedGridRing();
	assertEqual(ring.slotSize, 200, 'Slot size is 10*20 = 200 bytes');
	assertEqual(ring.totalSize, 20000, 'Total size is 200*100 = 20000 bytes');
	assert(ring.getSlots().length === 100, 'Ring has 100 slots');

	const custom = new SharedGridRing({ maxOpponents: 5, maxWidth: 8, maxHeight: 16 });
	assertEqual(custom.slotSize, 128, 'Custom slot size is 8*16 = 128');
	assertEqual(custom.getSlots().length, 5, 'Custom ring has 5 slots');
}

// ============================================================
// Write/Read Roundtrip Tests
// ============================================================

console.log("\n🔄 Write/Read Roundtrip Tests");

{
	const ring = new SharedGridRing();
	const gridData = new Uint8Array(200);
	for (let i = 0; i < 200; i++) gridData[i] = i % 256;

	ring.writeGrid(0, gridData, 'Alice');
	const readData = ring.readGrid(0);

	assert(readData !== null, 'Read returns data');
	assertEqual(readData?.length, 200, 'Read data is 200 bytes');
	assertEqual(readData?.[0], 0, 'First byte matches');
	assertEqual(readData?.[199], 199 % 256, 'Last byte matches');
	assertEqual(ring.getSlots()[0].name, 'Alice', 'Slot name updated');
	assert(ring.getSlots()[0].dirty, 'Slot is dirty after write');
}

// ============================================================
// Multi-Slot Tests
// ============================================================

console.log("\n📊 Multi-Slot Tests");

{
	const ring = new SharedGridRing();
	for (let i = 0; i < 10; i++) {
		const data = new Uint8Array(200);
		data.fill(i);
		ring.writeGrid(i, data, `Player ${i}`);
	}

	for (let i = 0; i < 10; i++) {
		const data = ring.readGrid(i);
		assertEqual(data?.[0], i, `Slot ${i} first byte is ${i}`);
	}

	assertEqual(ring.getDirtyCount(), 10, '10 dirty slots after 10 writes');
}

// ============================================================
// Zero-Copy Subarray Tests
// ============================================================

console.log("\n🔒 Zero-Copy Subarray Tests");

{
	const ring = new SharedGridRing();
	const data = new Uint8Array(200);
	data.fill(42);
	ring.writeGrid(0, data);

	const view = ring.readGrid(0);
	assert(view !== null, 'View is non-null');
	// Modify through the view
	if (view) {
		view[0] = 99;
	}
	// Read back — should see the modification (zero-copy)
	const view2 = ring.readGrid(0);
	assertEqual(view2?.[0], 99, 'Zero-copy: modification through view is visible on re-read');
}

// ============================================================
// Edge Cases
// ============================================================

console.log("\n🧪 Edge Cases");

{
	const ring = new SharedGridRing();

	// Out-of-range slot access
	assertEqual(ring.readGrid(-1), null, 'Negative slot returns null');
	assertEqual(ring.readGrid(100), null, 'Out-of-range slot returns null');

	// Write with oversized data
	const hugeData = new Uint8Array(500);
	hugeData.fill(7);
	ring.writeGrid(0, hugeData);
	const readData = ring.readGrid(0);
	assertEqual(readData?.length, 200, 'Oversized write truncated to slot size');

	// Clear slot
	ring.clearSlot(0);
	assertEqual(ring.getSlots()[0].name, 'Player 1', 'Clear resets name');
	assert(!ring.getSlots()[0].dirty, 'Clear resets dirty flag');
	assertEqual(ring.readGrid(0)?.[0], 0, 'Clear zeroes data');
}

// ============================================================
// GridRingReader Tests
// ============================================================

console.log("\n📖 GridRingReader Tests");

{
	const ring = new SharedGridRing();
	const reader = new GridRingReader(ring);

	// No dirty boards initially
	assertEqual(reader.getDirtyBoards().length, 0, 'No dirty boards initially');

	// Write 3 boards
	for (let i = 0; i < 3; i++) {
		const data = new Uint8Array(200);
		data.fill(i + 1);
		ring.writeGrid(i, data, `P${i}`);
	}

	const boards = reader.getDirtyBoards();
	assertEqual(boards.length, 3, 'Reader returns 3 dirty boards');
	assertEqual(reader.boardsRendered, 3, 'boardsRendered tracks count');
	assertEqual(reader.getDirtyBoards().length, 0, 'Dirty flags cleared after read');

	const stats = reader.getStats();
	assertEqual(stats.totalSlots, 100, 'Stats: 100 total slots');
	assertEqual(stats.dirtySlots, 0, 'Stats: 0 dirty slots after read');
}

// ============================================================
// Decompress Helper Tests
// ============================================================

console.log("\n🗜️ Decompress Helper Tests");

{
	// Successful decompress
	const result = decompressGrid(new Uint8Array([1, 2, 3]), (d) => d);
	assert(result !== null, 'Decompress succeeds with valid function');
	assertEqual(result?.length, 3, 'Decompress returns 3 bytes');

	// Failed decompress
	const failResult = decompressGrid(new Uint8Array([1]), () => { throw new Error('bad data'); });
	assertEqual(failResult, null, 'Decompress returns null on failure');
}

// ============================================================
// Results
// ============================================================

console.log("\n==================================================");
console.log(`Results: ${passed} passed, ${failed} failed, ${passed + failed} total`);
if (failed > 0) {
	console.error(`❌ ${failed} TESTS FAILED`);
	process.exit(1);
} else {
	console.log("✅ ALL TESTS PASSED");
}
