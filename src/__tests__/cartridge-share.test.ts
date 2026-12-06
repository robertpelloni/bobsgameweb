/**
 * Unit tests for CartridgeShare — 1-click URL cartridge sharing.
 *
 * Run with: npx tsx src/__tests__/cartridge-share.test.ts
 */

import { CartridgeShare, CARTRIDGE_FORMAT_VERSION, CARTRIDGE_HASH_PREFIX, MAX_CARTRIDGE_SIZE } from '../renderer/shared/CartridgeShare';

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
// Constants Tests
// ============================================================

console.log("\n⚙️ Constants Tests");

{
	assertEqual(CARTRIDGE_FORMAT_VERSION, 1, 'Format version is 1');
	assertEqual(CARTRIDGE_HASH_PREFIX, '#game=', 'Hash prefix is #game=');
}

// ============================================================
// createPayload Tests
// ============================================================

console.log("\n📦 createPayload Tests");

{
	const gameType = { name: 'Test Game', rules: { gravity: 1 } };
	const payload = CartridgeShare.createPayload(gameType, 'My Game', 'TestCreator');

	assertEqual(payload.gameType, gameType, 'GameType is preserved');
	assertEqual(payload.gameSequence, null, 'GameSequence defaults to null');
	assertEqual(payload.palette, null, 'Palette defaults to null');
	assertEqual(payload.metadata.title, 'My Game', 'Title is set');
	assertEqual(payload.metadata.creatorName, 'TestCreator', 'Creator name is set');
	assertEqual(payload.metadata.formatVersion, CARTRIDGE_FORMAT_VERSION, 'Format version is set');
	assert(payload.metadata.createdAt > 0, 'CreatedAt timestamp is set');
}

// ============================================================
// Encode/Decode Roundtrip Tests
// ============================================================

console.log("\n🔄 Encode/Decode Roundtrip Tests");

{
	const gameType = { name: 'Roundtrip Game', pieces: ['I', 'J', 'L', 'O', 'S', 'T', 'Z'] };
	const payload = CartridgeShare.createPayload(gameType, 'Roundtrip', 'Author');

	const encoded = CartridgeShare.encode(payload);
	assert(encoded.length > 0, 'Encoded string is non-empty');

	const decoded = CartridgeShare.decode(encoded);
	assert(decoded !== null, 'Decoded payload is non-null');
	assertEqual(decoded?.gameType, gameType, 'GameType roundtrips correctly');
	assertEqual(decoded?.metadata.title, 'Roundtrip', 'Title roundtrips correctly');
	assertEqual(decoded?.metadata.creatorName, 'Author', 'Creator name roundtrips correctly');
}

// ============================================================
// Full Payload Roundtrip Tests
// ============================================================

console.log("\n📦 Full Payload Roundtrip Tests");

{
	const gameType = { name: 'Full Game', rules: { gravity: 0.5, speed: 2 } };
	const gameSequence = { uuid: 'seq-123', gameUUIDs: ['g1', 'g2'] };
	const palette = { colors: [0xff0000, 0x00ff00, 0x0000ff] };
	const payload = CartridgeShare.createPayload(gameType, 'Full Cart', 'Creator', gameSequence, palette);

	const encoded = CartridgeShare.encode(payload);
	const decoded = CartridgeShare.decode(encoded);

	assert(decoded !== null, 'Full payload decodes');
	assertEqual(decoded?.gameType, gameType, 'GameType roundtrips');
	assertEqual(decoded?.gameSequence, gameSequence, 'GameSequence roundtrips');
	assertEqual(decoded?.palette, palette, 'Palette roundtrips');
}

// ============================================================
// URL Building Tests
// ============================================================

console.log("\n🌐 URL Building Tests");

{
	const payload = CartridgeShare.createPayload({ name: 'URL Game' }, 'URL Test', 'Author');
	const url = CartridgeShare.buildURL(payload, 'https://bobsgame.com');

	assert(url.startsWith('https://bobsgame.com/#game='), 'URL starts with base + hash prefix');
	assert(url.length > 30, 'URL has meaningful length');

	// Parse the URL back
	const parsed = CartridgeShare.parseURL(url);
	assert(parsed !== null, 'URL parses back to payload');
	assertEqual(parsed?.metadata.title, 'URL Test', 'Title survives URL roundtrip');
}

// ============================================================
// URL Parsing Variations Tests
// ============================================================

console.log("\n🔍 URL Parsing Variations Tests");

{
	const payload = CartridgeShare.createPayload({ name: 'Parse Game' }, 'Parse Test', 'Author');
	const encoded = CartridgeShare.encode(payload);

	// Parse from full URL
	const fromURL = CartridgeShare.parseURL(`https://bobsgame.com/#game=${encoded}`);
	assert(fromURL !== null, 'Parses from full URL');

	// Parse from hash only
	const fromHash = CartridgeShare.parseURL(`#game=${encoded}`);
	assert(fromHash !== null, 'Parses from hash only');

	// Parse from bare base64
	const fromBare = CartridgeShare.parseURL(encoded);
	assert(fromBare !== null, 'Parses from bare base64');

	// All three produce the same payload
	assertEqual(fromURL?.metadata.title, 'Parse Test', 'Full URL title matches');
	assertEqual(fromHash?.metadata.title, 'Parse Test', 'Hash-only title matches');
	assertEqual(fromBare?.metadata.title, 'Parse Test', 'Bare base64 title matches');
}

// ============================================================
// isCartridgeURL Tests
// ============================================================

console.log("\n🔎 isCartridgeURL Tests");

{
	assert(CartridgeShare.isCartridgeURL('https://bobsgame.com/#game=abc123'), 'Detects full URL with cartridge');
	assert(CartridgeShare.isCartridgeURL('#game=abc123'), 'Detects hash with cartridge');
	assert(CartridgeShare.isCartridgeURL('game=abc123'), 'Detects bare prefix');
	assert(!CartridgeShare.isCartridgeURL('https://bobsgame.com/#replay=abc'), 'Rejects non-cartridge hash');
	assert(!CartridgeShare.isCartridgeURL('https://bobsgame.com/'), 'Rejects plain URL');
}

// ============================================================
// Error Handling Tests
// ============================================================

console.log("\n🛡️ Error Handling Tests");

{
	// Encode with missing gameType
	const badPayload = { gameType: null, metadata: { creatorName: '', title: '', description: '', formatVersion: 1, createdAt: 0 } } as never;
	const encoded = CartridgeShare.encode(badPayload);
	assertEqual(encoded, '', 'Encode returns empty string for missing gameType');

	// Decode invalid base64
	const decoded = CartridgeShare.decode('not-valid-base64!!!');
	assertEqual(decoded, null, 'Decode returns null for invalid base64');

	// Decode empty string
	const decoded2 = CartridgeShare.decode('');
	assertEqual(decoded2, null, 'Decode returns null for empty string');

	// Parse invalid URL
	const parsed = CartridgeShare.parseURL('https://bobsgame.com/#game=!!!invalid!!!');
	assertEqual(parsed, null, 'Parse returns null for invalid cartridge data');
}

// ============================================================
// Version Compatibility Tests
// ============================================================

console.log("\n📋 Version Compatibility Tests");

{
	// Create a payload with a future format version
	const futurePayload = CartridgeShare.createPayload({ name: 'Future' }, 'Future Cart', 'Author');
	futurePayload.metadata.formatVersion = 99;

	const encoded = CartridgeShare.encode(futurePayload);
	const decoded = CartridgeShare.decode(encoded);

	// Should still decode (best-effort) but with a warning
	assert(decoded !== null, 'Future format version decodes best-effort');
	assertEqual(decoded?.metadata.formatVersion, 99, 'Future version preserved in payload');
}

// ============================================================
// Large Payload Tests
// ============================================================

console.log("\n📏 Large Payload Tests");

{
	// Generate a large game type with many entries
	const largeGameType: Record<string, unknown> = { name: 'Large Game', entries: [] };
	const entries: unknown[] = [];
	for (let i = 0; i < 1000; i++) {
		entries.push({ id: i, name: `Entry ${i}`, value: Math.random() });
	}
	largeGameType.entries = entries;

	const payload = CartridgeShare.createPayload(largeGameType, 'Large Cartridge', 'Author');
	const encoded = CartridgeShare.encode(payload);
	assert(encoded.length > 0, 'Large payload encodes successfully');

	const decoded = CartridgeShare.decode(encoded);
	assert(decoded !== null, 'Large payload decodes successfully');
	assertEqual((decoded?.gameType as Record<string, unknown>)?.name, 'Large Game', 'Large payload name survives roundtrip');
}

// ============================================================
// Size Limit Tests
// ============================================================

console.log("\n📏 Size Limit Tests");

{
	assertEqual(MAX_CARTRIDGE_SIZE, 512 * 1024, 'Max cartridge size is 512KB');

	// Decode rejects oversized input
	const oversized = 'A'.repeat(MAX_CARTRIDGE_SIZE + 1);
	const decoded = CartridgeShare.decode(oversized);
	assertEqual(decoded, null, 'Decode rejects oversized payload');

	// Decode rejects empty/null input
	assertEqual(CartridgeShare.decode(''), null, 'Decode rejects empty string');

	// Encode rejects gameType that would exceed raw JSON limit (4x encoded max).
	// Use random-like data to prevent gzip compression from shrinking it below the limit.
	const hugeEntries: string[] = [];
	for (let i = 0; i < 100000; i++) {
		hugeEntries.push(`entry-${i}-${Math.random().toString(36).slice(2)}`);
	}
	const hugeGameType: Record<string, unknown> = { entries: hugeEntries };
	const payload = CartridgeShare.createPayload(hugeGameType, 'Huge', 'Author');
	const encoded = CartridgeShare.encode(payload);
	assertEqual(encoded, '', 'Encode returns empty for oversized cartridge');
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
