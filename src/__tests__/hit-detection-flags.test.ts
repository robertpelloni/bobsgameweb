/**
 * Tests for the map-entity collision flags wired into HitDetectionSystem
 * (consolidation move #1, Dec 18, 2026):
 *
 *   - `nonWalkable` entities block movement (hit layer + entity layer).
 *   - `ignoreHitPlayer` entities never block checks made on the player's
 *     behalf, but still block checks made for other entities.
 *   - `ignoreHitLayer` movers bypass the hit layer entirely, in both the
 *     directional probe and the player AABB probe.
 *   - EntityData.fromJSON must preserve all three flags from map data
 *     (including the Java-era `ignoreHitLayer` name -> `hitLayerDisabled`).
 *
 * Run: npx tsx src/__tests__/hit-detection-flags.test.ts
 */
let passed = 0, failed = 0;
function assert(c: boolean, m: string) { if (c) { passed++; console.log(`  ✅ ${m}`); } else { failed++; console.error(`  ❌ ${m}`); } }

import {
	HitDetectionSystem,
	HitDir,
	type Collider,
} from "../renderer/engine/map/HitDetectionSystem";
import { EntityData } from "../renderer/engine/map/EntityData";

console.log("\n📦 HitDetection collision-flag Tests");

/** A system with utility layers loaded and an empty (all-walkable) hit layer. */
function makeSystem(): HitDetectionSystem {
	const sys = new HitDetectionSystem(100, 100);
	sys.loadHitLayer(new Int32Array(100 * 100));
	sys.markUtilityLayersLoaded();
	return sys;
}

/** A system whose hit layer is fully blocked (every tile non-zero). */
function makeWalledSystem(): HitDetectionSystem {
	const sys = new HitDetectionSystem(100, 100);
	const layer = new Int32Array(100 * 100);
	layer.fill(1);
	sys.loadHitLayer(layer);
	sys.markUtilityLayersLoaded();
	return sys;
}

const wall: Collider = { x: 40, y: 40, w: 16, h: 16, nonWalkable: true };
const ghost: Collider = {
	x: 40,
	y: 40,
	w: 16,
	h: 16,
	nonWalkable: true,
	ignoreHitPlayer: true,
};

// --- nonWalkable basics -------------------------------------------------
{
	const sys = makeSystem();
	sys.setColliders([wall]);
	assert(sys.checkAgainstNonWalkableEntities(48, 48) === true, "nonWalkable entity blocks a point inside it");
	assert(sys.checkAgainstNonWalkableEntities(8, 8) === false, "point outside any entity is not blocked");
	assert(sys.checkXYBlocked(48, 48) === true, "checkXYBlocked reports the entity block");
}

// --- ignoreHitPlayer ----------------------------------------------------
{
	const sys = makeSystem();
	sys.setColliders([ghost]);
	assert(
		sys.checkAgainstNonWalkableEntities(48, 48, false, undefined, true) === false,
		"ignoreHitPlayer entity does NOT block a player check",
	);
	assert(
		sys.checkAgainstNonWalkableEntities(48, 48, false, undefined, false) === true,
		"ignoreHitPlayer entity still blocks a non-player check",
	);
	assert(
		sys.checkPlayerAABB(40, 40, 16, 16) === false,
		"player AABB passes through an ignoreHitPlayer entity",
	);

	const sys2 = makeSystem();
	sys2.setColliders([wall]);
	assert(
		sys2.checkPlayerAABB(40, 40, 16, 16) === true,
		"player AABB is blocked by a plain nonWalkable entity",
	);
}

// --- ignoreHitLayer -----------------------------------------------------
{
	const sys = makeWalledSystem();
	assert(
		sys.checkHitBoxInDirection(80, 80, 16, 16, HitDir.DOWN) === true,
		"blocked hit layer stops a normal mover (directional probe)",
	);
	const ghostMover: Collider = {
		x: 80,
		y: 80,
		w: 16,
		h: 16,
		nonWalkable: false,
		ignoreHitLayer: true,
	};
	assert(
		sys.checkHitBoxInDirection(80, 80, 16, 16, HitDir.DOWN, false, undefined, false, ghostMover) === false,
		"ignoreHitLayer mover (explicit) bypasses the hit layer",
	);
	// Legacy path: no explicit mover, collider found by coordinate match.
	sys.setColliders([ghostMover]);
	assert(
		sys.checkHitBoxInDirection(80, 80, 16, 16, HitDir.DOWN) === false,
		"ignoreHitLayer mover (coordinate-match fallback) bypasses the hit layer",
	);
}

// --- EntityData.fromJSON flag preservation ------------------------------
{
	const full = EntityData.fromJSON({
		nonWalkable: true,
		ignoreHitPlayer: true,
		ignoreHitEntities: true,
		hitLayerDisabled: true,
	});
	assert(full.nonWalkable === true, "fromJSON keeps nonWalkable");
	assert(full.ignoreHitPlayer === true, "fromJSON keeps ignoreHitPlayer");
	assert(full.ignoreHitEntities === true, "fromJSON keeps ignoreHitEntities");
	assert(full.hitLayerDisabled === true, "fromJSON keeps hitLayerDisabled");

	const legacy = EntityData.fromJSON({ ignoreHitLayer: true });
	assert(
		legacy.hitLayerDisabled === true,
		"fromJSON maps Java-era ignoreHitLayer onto hitLayerDisabled",
	);

	const plain = EntityData.fromJSON({});
	assert(
		plain.nonWalkable === false &&
			plain.ignoreHitPlayer === false &&
			plain.ignoreHitEntities === false &&
			plain.hitLayerDisabled === false,
		"fromJSON defaults all collision flags to false",
	);
}

console.log(`\n${"=".repeat(50)}`);
console.log(`Results: ${passed} passed, ${failed} failed, ${passed + failed} total`);
if (failed > 0) process.exit(1);
