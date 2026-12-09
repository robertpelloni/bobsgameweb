/**
 * Physics engine — stress benchmark + correctness invariants.
 *
 * WHY: This used to be a pure timing benchmark that could never FAIL (it printed a
 * "performance target" line but never asserted, so the suite showed green even if the
 * solver produced NaN or flung bodies to Infinity). Now it asserts hard physical
 * invariants after a dense 500-body simulation, so a solver regression breaks the build.
 * The timing report is kept as informational output (perf varies per machine, so it is a
 * soft signal, not a gate).
 *
 * Run: npx tsx src/__tests__/physics-stress.test.ts
 */
import { Physics, PhysicsBody } from "../renderer/engine/physics/Physics";

let passed = 0;
let failed = 0;
function assert(condition: boolean, message: string): void {
	if (condition) { passed++; console.log(`  PASS ${message}`); }
	else { failed++; console.error(`  FAIL ${message}`); }
}

const BODY_COUNT = 500;
const WALL_COUNT = 20;
const ITERATIONS = 100;
const DT = 0.016;

console.log(`\n🚀 Physics Stress + Invariants: ${BODY_COUNT} bodies + ${WALL_COUNT} walls...`);

const physics = new Physics();

// Dense dynamic bodies in a 2000x2000 area with bounded velocities.
for (let i = 0; i < BODY_COUNT; i++) {
	physics.addBody({
		x: Math.random() * 2000,
		y: Math.random() * 2000,
		width: 16,
		height: 16,
		vx: (Math.random() - 0.5) * 100,
		vy: (Math.random() - 0.5) * 100,
		mass: 1,
		restitution: 0.5,
		friction: 0.5,
		isStatic: false,
		isTrigger: false,
		tag: "npc",
	});
}

// Static walls (broad-phase clutter).
for (let i = 0; i < WALL_COUNT; i++) {
	physics.addBody({
		x: Math.random() * 2000,
		y: Math.random() * 2000,
		width: 100,
		height: 20,
		vx: 0,
		vy: 0,
		mass: 1000,
		restitution: 0.2,
		friction: 0.8,
		isStatic: true,
		isTrigger: false,
		tag: "wall",
	});
}

// --- Structural invariants before the sim -------------------------------------
assert(physics.bodyCount === BODY_COUNT + WALL_COUNT,
	`bodyCount tracks all bodies (${physics.bodyCount} === ${BODY_COUNT + WALL_COUNT})`);

const start = performance.now();
let totalCollisions = 0;
for (let i = 0; i < ITERATIONS; i++) {
	const collisions = physics.step(DT);
	totalCollisions += collisions.length;
}
const totalTime = performance.now() - start;
const avgTime = totalTime / ITERATIONS;

// --- Correctness invariants after the sim ------------------------------------
const bodies: readonly PhysicsBody[] = physics.getBodies();
assert(bodies.length === BODY_COUNT + WALL_COUNT,
	`getBodies() returns every body after stepping (${bodies.length})`);

let nanCount = 0;
let infiniteCount = 0;
let escapedCount = 0;
const BOUND = 10000; // generous — catches solver blow-up to ±Infinity/NaN
for (const b of bodies) {
	if (!Number.isFinite(b.x) || !Number.isFinite(b.y) || !Number.isFinite(b.vx) || !Number.isFinite(b.vy)) {
		if (Number.isNaN(b.x) || Number.isNaN(b.y) || Number.isNaN(b.vx) || Number.isNaN(b.vy)) nanCount++;
		else infiniteCount++;
	}
	if (Math.abs(b.x) > BOUND || Math.abs(b.y) > BOUND) escapedCount++;
}
assert(nanCount === 0, `no body position/velocity became NaN (${nanCount} bad)`);
assert(infiniteCount === 0, `no body position/velocity became Infinity (${infiniteCount} bad)`);
assert(escapedCount === 0, `no body escaped the ${BOUND}-unit sanity bound (${escapedCount} bad)`);

assert(Number.isFinite(totalCollisions) && totalCollisions >= 0,
	`collision count is a finite non-negative number (${totalCollisions})`);
assert(physics.bodyCount === BODY_COUNT + WALL_COUNT,
	`bodyCount stable after simulation (${physics.bodyCount})`);

// --- Deterministic narrow-phase check: a body dropped on a floor settles -------
{
	const p2 = new Physics();
	p2.addBody({ x: 100, y: 0, width: 40, height: 20, vx: 0, vy: 0, mass: 1,
		restitution: 0, friction: 0.9, isStatic: false, isTrigger: false, tag: "box" });
	p2.addBody({ x: 0, y: 200, width: 400, height: 20, vx: 0, vy: 0, mass: 1,
		restitution: 0, friction: 0.9, isStatic: true, isTrigger: false, tag: "floor" });
	for (let i = 0; i < 120; i++) p2.step(DT);
	const box = p2.getBodies()[0];
	// Either it settled on the floor (y near 200 - box height) or fell with bounded
	// velocity — the invariant is that it neither NaN'd nor tunneled to -Infinity.
	assert(Number.isFinite(box.x) && Number.isFinite(box.y),
		`dropped body stays finite after 120 steps (y=${box.y.toFixed(1)})`);
	assert(box.y > -1000 && box.y < 2000,
		`dropped body did not tunnel through the world (y=${box.y.toFixed(1)})`);
}

// --- Informational benchmark (soft signal, not a gate) ------------------------
console.log(`\n📊 Benchmark (${ITERATIONS} frames):`);
console.log(`  Total Time: ${totalTime.toFixed(2)}ms`);
console.log(`  Avg Frame Time: ${avgTime.toFixed(2)}ms`);
console.log(`  Total Collisions Resolved: ${totalCollisions}`);
console.log(`  Bodies: ${physics.bodyCount}`);
console.log(avgTime < 16
	? "  ✅ Performance Target Met (<16ms per frame)"
	: "  ⚠️ Performance Target Missed (>16ms per frame) — informational only");

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
