/**
 * ECS World.loadState() rollback — round-trip integrity test.
 *
 * WHY: `loadState()` used to be a stub (it logged "Rolling back" and restored nothing),
 * which kept the ECS rollback history disabled. It now merges the serializable component
 * DATA back onto live instances while preserving non-serializable PixiJS refs. This test
 * proves the two invariants that matter for logic rollback:
 *   1. Serializable scalar data is actually rolled back (a mutated value returns to the
 *      snapshotted value).
 *   2. PixiJS refs (which `saveState` degrades to "[ClassName]" strings) are NOT clobbered
 *      back to those placeholder strings — the live object survives the restore.
 *
 * Run: npx tsx src/__tests__/ecs-rollback.test.ts
 */
import { World } from "../renderer/engine/ecs/World";

let passed = 0;
let failed = 0;
function assert(condition: boolean, message: string): void {
	if (condition) { passed++; console.log(`  PASS ${message}`); }
	else { failed++; console.error(`  FAIL ${message}`); }
}

/** Stand-in for a PixiJS display object: `saveState` degrades it to "[Sprite]". */
class Sprite {
	render(): string { return "r"; }
}

const world = new World();
const id = world.createEntity();

const comp: Record<string, unknown> = {
	typeName: "Transform",
	x: 5,
	y: 10,
	label: "player",
	sprite: new Sprite(),
};
world.addComponent(id, comp as never);

// Snapshot, then mutate the live component to simulate time advancing past the snapshot.
const snapshot = world.saveState();
comp.x = 999;
comp.y = 888;
comp.label = "mutated";
comp.sprite = new Sprite(); // different live ref (must survive, not become "[Sprite]")

world.loadState(snapshot);

const restored = world.getComponent(id, "Transform") as Record<string, unknown> | undefined;
assert(restored !== undefined, "component still present after loadState");

// 1. Serializable data actually rolled back.
assert(restored!.x === 5, `scalar x rolled back (999 -> ${restored!.x})`);
assert(restored!.y === 10, `scalar y rolled back (888 -> ${restored!.y})`);
assert(restored!.label === "player", `string field rolled back ("mutated" -> "${restored!.label}")`);

// 2. PixiJS ref NOT clobbered to a placeholder string.
assert(restored!.sprite instanceof Sprite,
	"PixiJS ref preserved as a live object (not clobbered to '[Sprite]' string)");
assert(typeof restored!.sprite !== "string",
	"ref field is not a placeholder string after restore");

// 3. Unknown entities in the snapshot are tolerated (no throw) — best-effort restore.
let threw = false;
try {
	world.loadState({ tick: 0, entities: JSON.stringify({ "nonexistent-entity": { Ghost: { a: 1 } } }) });
} catch {
	threw = true;
}
assert(!threw, "loadState tolerates snapshot entities absent from the live world");

// 4. Corrupt snapshot is rejected gracefully (no throw).
threw = false;
try {
	world.loadState({ tick: 0, entities: "{ not valid json" });
} catch {
	threw = true;
}
assert(!threw, "loadState rejects corrupt snapshot JSON without throwing");

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
