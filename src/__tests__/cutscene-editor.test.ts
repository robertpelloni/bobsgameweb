/**
 * Tests for the cutscene tooling built in the E1–E3 editor batch:
 *  - CutsceneScriptStore (shared script library: save/list/get/delete,
 *    parse/validate) — with an in-memory localStorage stub.
 *  - EventSheetCompiler (event-sheet nodes -> CutsceneCommand[]).
 *  - ScreenRecorder mime selection (pure helper).
 * Run: npx tsx src/__tests__/cutscene-editor.test.ts
 */
let passed = 0, failed = 0;
function assert(c: boolean, m: string) { if (c) { passed++; console.log(`  ✅ ${m}`); } else { failed++; console.error(`  ❌ ${m}`); } }
function assertEqual(a: unknown, e: unknown, m: string) { if (JSON.stringify(a) === JSON.stringify(e)) { passed++; console.log(`  ✅ ${m}`); } else { failed++; console.error(`  ❌ ${m} — exp ${JSON.stringify(e)}, got ${JSON.stringify(a)}`); } }

// In-memory localStorage stub (node has none)
{
	const mem = new Map<string, string>();
	(globalThis as any).localStorage = {
		getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
		setItem: (k: string, v: string) => { mem.set(k, String(v)); },
		removeItem: (k: string) => { mem.delete(k); },
		clear: () => { mem.clear(); },
	};
}

import {
	listCutsceneScripts,
	getCutsceneScript,
	saveCutsceneScript,
	deleteCutsceneScript,
	parseCutsceneScript,
	sampleCutsceneScript,
	defaultStageCharacters,
	CUTSCENE_LIBRARY_KEY,
} from "../renderer/engine/cinematics/CutsceneScriptStore";
import { compileEventSheet, type SheetNodeLike } from "../renderer/editor/EventSheetCompiler";
import { pickRecorderMimeType, RECORDER_MIME_CANDIDATES } from "../renderer/utils/ScreenRecorder";

// ============================================================
// CutsceneScriptStore
// ============================================================
console.log("\n🎬 CutsceneScriptStore Tests");
{
	(globalThis as any).localStorage.clear();
	assertEqual(listCutsceneScripts().length, 0, "empty library lists zero scripts");

	const sample = sampleCutsceneScript();
	const stored = saveCutsceneScript(sample);
	assert(stored.savedAt > 0, "save stamps savedAt");
	assertEqual(listCutsceneScripts().length, 1, "one script after save");
	assertEqual(getCutsceneScript(sample.name)?.commands.length, sample.commands.length, "round-trip preserves commands");
	assertEqual(getCutsceneScript(sample.name)?.characters.length, 2, "round-trip preserves characters");

	// Upsert by name, no duplicate
	saveCutsceneScript({ ...sample, commands: [{ type: "end", params: {} }] });
	assertEqual(listCutsceneScripts().length, 1, "saving the same name upserts");
	assertEqual(getCutsceneScript(sample.name)?.commands.length, 1, "upsert replaced the commands");

	// Raw key holds valid JSON (other tools read this)
	const raw = (globalThis as any).localStorage.getItem(CUTSCENE_LIBRARY_KEY);
	assert(Array.isArray(JSON.parse(raw)), "library key holds a JSON array");

	assert(deleteCutsceneScript(sample.name), "delete returns true for an existing script");
	assert(!deleteCutsceneScript(sample.name), "delete returns false the second time");
	assertEqual(listCutsceneScripts().length, 0, "library empty after delete");

	// parse/validate
	assertEqual(parseCutsceneScript(null), null, "null data rejected");
	assertEqual(parseCutsceneScript({ name: "", commands: [] }), null, "empty name rejected");
	assertEqual(parseCutsceneScript({ name: "X" }), null, "missing commands rejected");
	assertEqual(parseCutsceneScript({ name: "X", commands: "nope" }), null, "non-array commands rejected");
	const parsed = parseCutsceneScript({
		name: "Mixed",
		commands: [
			{ type: "dialogue", params: { text: "hi" } },
			{ type: "explode", params: {} },
			{ type: "wait" },
		],
	});
	assertEqual(parsed?.commands.length, 2, "unknown command types are dropped, valid ones kept");
	assertEqual(parsed?.commands[1].params, {}, "missing params default to {}");
	assertEqual(parsed?.characters.length, defaultStageCharacters().length, "missing characters fall back to stage defaults");
}

// ============================================================
// EventSheetCompiler
// ============================================================
console.log("\n🧩 EventSheetCompiler Tests");
{
	const node = (id: string, type: string, params: Record<string, unknown> = {}, outputs: string[] = []): SheetNodeLike =>
		({ id, type, params, outputs });

	// Basic mappings in array order + trailing end
	{
		const { commands, warnings } = compileEventSheet([
			node("a", "SHOW_MESSAGE", { text: "Hello", speaker: "Elder" }),
			node("b", "WAIT", { duration: 2 }),
			node("c", "PLAY_SOUND", { name: "chime" }),
			node("d", "SET_FLAG", { name: "met_elder", value: true }),
		]);
		assertEqual(commands.map((c) => c.type), ["dialogue", "wait", "play_sfx", "set_flag", "end"], "node types map to command types in order");
		assertEqual(commands[0].params.text, "Hello", "SHOW_MESSAGE text carried");
		assertEqual(commands[0].params.speaker, "Elder", "SHOW_MESSAGE speaker carried");
		assertEqual(commands[1].params.duration, 2, "WAIT duration carried");
		assertEqual(commands[2].params.name, "chime", "PLAY_SOUND name carried");
		assertEqual(warnings.length, 0, "clean sheet compiles without warnings");
	}

	// Music variant
	{
		const { commands } = compileEventSheet([node("a", "PLAY_SOUND", { name: "theme", music: true })]);
		assertEqual(commands[0].type, "play_music", "PLAY_SOUND with music=true becomes play_music");
	}

	// CHECK_FLAG branch patching: true -> first output's start, false -> fall-through
	{
		const { commands, warnings } = compileEventSheet([
			node("a", "SET_FLAG", { name: "has_key", value: true }),
			node("b", "CHECK_FLAG", { name: "has_key" }, ["d"]),
			node("c", "SHOW_MESSAGE", { text: "Locked." }),
			node("d", "SHOW_MESSAGE", { text: "Opened!" }),
		]);
		const ifCmd = commands[1];
		assertEqual(ifCmd.type, "if_flag", "CHECK_FLAG compiles to if_flag");
		assertEqual(ifCmd.params.trueBranch, 3, "trueBranch points at the connected node's first command");
		assertEqual(ifCmd.params.falseBranch, 2, "falseBranch falls through to the next command");
		assertEqual(warnings.length, 0, "connected CHECK_FLAG warns about nothing");
	}

	// CHECK_FLAG with no target warns and falls through both ways
	{
		const { commands, warnings } = compileEventSheet([node("a", "CHECK_FLAG", { name: "x" })]);
		assertEqual(commands[0].params.trueBranch, commands[0].params.falseBranch, "untargeted CHECK_FLAG branches coincide");
		assert(warnings.some((w) => w.includes("no connected target")), "untargeted CHECK_FLAG produces a warning");
	}

	// Unsupported nodes: skipped with warnings, never faked
	{
		const { commands, warnings } = compileEventSheet([
			node("a", "GIVE_ITEM", { item: "sword" }),
			node("b", "START_BATTLE", {}),
			node("c", "SHOW_MESSAGE", { text: "after" }),
		]);
		assertEqual(commands.map((c) => c.type), ["dialogue", "end"], "unsupported nodes emit no commands");
		assertEqual(warnings.length, 2, "each unsupported node warns");
	}

	// TELEPORT maps to the stage hero with a warning
	{
		const { commands, warnings } = compileEventSheet([node("a", "TELEPORT", { x: 50, y: 60 })]);
		assertEqual(commands[0].type, "set_position", "TELEPORT compiles to set_position");
		assertEqual(commands[0].params, { id: "hero", x: 50, y: 60 }, "TELEPORT targets the hero at x/y");
		assert(warnings.some((w) => w.includes("TELEPORT")), "TELEPORT warns about the stage mapping");
	}

	// Empty sheet still terminates
	{
		const { commands } = compileEventSheet([]);
		assertEqual(commands, [{ type: "end", params: {} }], "empty sheet compiles to a lone end command");
	}
}

// ============================================================
// ScreenRecorder mime picking
// ============================================================
console.log("\n📹 ScreenRecorder Mime Tests");
{
	assertEqual(
		pickRecorderMimeType(RECORDER_MIME_CANDIDATES, (m) => m === "video/webm"),
		"video/webm",
		"picks the first supported candidate",
	);
	assertEqual(
		pickRecorderMimeType(RECORDER_MIME_CANDIDATES, () => false),
		"",
		"returns empty string when nothing is supported",
	);
	assertEqual(
		pickRecorderMimeType(RECORDER_MIME_CANDIDATES, () => { throw new Error("nope"); }),
		"",
		"a throwing isTypeSupported counts as unsupported",
	);
}

console.log(`\n${failed === 0 ? "✅" : "❌"} cutscene-editor: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
