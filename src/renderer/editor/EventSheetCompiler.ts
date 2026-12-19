/**
 * EventSheetCompiler — compiles an Event Sheet Editor node graph into a
 * CutsceneCommand[] script the real CutsceneEngine can play.
 *
 * This is the bridge the editor always lacked: its nodes used to save to a
 * localStorage key nothing read, and its advertised "P — Preview" did
 * nothing. Now P compiles the sheet and plays it on the Cutscene Stage.
 *
 * Ordering semantics (documented, deliberately simple):
 *  - Commands are emitted in NODE ARRAY ORDER (the order nodes were
 *    created), which is how sheets are naturally built top-to-bottom.
 *  - Node `outputs` connections are used for exactly one thing: a
 *    CHECK_FLAG node's first output is the jump target of its compiled
 *    `if_flag` (trueBranch). The false branch falls through to the next
 *    command, matching the engine's index-based branching.
 *
 * Node mapping:
 *  - SHOW_MESSAGE {text, speaker?, color?}  -> dialogue
 *  - WAIT {duration?}                       -> wait
 *  - PLAY_SOUND {name?, music?}             -> play_sfx (or play_music when music=true)
 *  - SET_FLAG {name?, value?}               -> set_flag
 *  - CHECK_FLAG {name?}                     -> if_flag (branches patched in pass 2)
 *  - TELEPORT {x?, y?}                      -> set_position for the stage hero
 *  - GIVE_ITEM, START_BATTLE                -> NOT compiled: the cutscene
 *    engine has no inventory/battle commands. They are reported in
 *    `warnings` and skipped — never silently faked.
 *  - unknown types                          -> warning + skip
 */

import type { CutsceneCommand } from "../engine/cinematics/CutsceneEngine";

export interface SheetNodeLike {
	id: string;
	type: string;
	params: Record<string, unknown>;
	outputs: string[];
}

export interface CompileResult {
	commands: CutsceneCommand[];
	warnings: string[];
}

function num(v: unknown, fallback: number): number {
	return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

function str(v: unknown, fallback: string): string {
	return typeof v === "string" && v.length > 0 ? v : fallback;
}

export function compileEventSheet(nodes: SheetNodeLike[]): CompileResult {
	const commands: CutsceneCommand[] = [];
	const warnings: string[] = [];
	/** node id -> index of the first command it emitted (for if_flag targets) */
	const nodeStart = new Map<string, number>();
	/** CHECK_FLAG node id -> index of its if_flag command (patched in pass 2) */
	const pendingBranches: { node: SheetNodeLike; cmdIndex: number }[] = [];

	for (const node of nodes) {
		nodeStart.set(node.id, commands.length);
		switch (node.type) {
			case "SHOW_MESSAGE":
				commands.push({
					type: "dialogue",
					params: {
						speaker: str(node.params.speaker, ""),
						text: str(node.params.text, ""),
						...(typeof node.params.color === "number" ? { color: node.params.color } : {}),
					},
				});
				break;

			case "WAIT":
				commands.push({ type: "wait", params: { duration: num(node.params.duration, 1) } });
				break;

			case "PLAY_SOUND":
				commands.push({
					type: node.params.music === true ? "play_music" : "play_sfx",
					params: { name: str(node.params.name, "default") },
				});
				break;

			case "SET_FLAG":
				commands.push({
					type: "set_flag",
					params: {
						name: str(node.params.name, "flag"),
						value: node.params.value !== false,
					},
				});
				break;

			case "CHECK_FLAG": {
				const cmdIndex = commands.length;
				commands.push({
					type: "if_flag",
					params: { name: str(node.params.name, "flag"), trueBranch: 0, falseBranch: 0 },
				});
				pendingBranches.push({ node, cmdIndex });
				break;
			}

			case "TELEPORT":
				commands.push({
					type: "set_position",
					params: {
						id: "hero",
						x: num(node.params.x, 200),
						y: num(node.params.y, 200),
					},
				});
				warnings.push(
					"TELEPORT node compiled as set_position for the stage hero (the cutscene stage has no map warps).",
				);
				break;

			case "GIVE_ITEM":
				warnings.push(
					"GIVE_ITEM node skipped: the cutscene engine has no inventory command. Nothing was faked in its place.",
				);
				break;

			case "START_BATTLE":
				warnings.push(
					"START_BATTLE node skipped: the cutscene engine has no battle command. Nothing was faked in its place.",
				);
				break;

			default:
				warnings.push(`Unknown node type "${node.type}" skipped.`);
				break;
		}
	}

	// Pass 2: patch if_flag branches now that every node's start index is known.
	for (const { node, cmdIndex } of pendingBranches) {
		const cmd = commands[cmdIndex];
		const fallThrough = Math.min(cmdIndex + 1, commands.length);
		const targetId = node.outputs[0];
		let trueBranch = fallThrough;
		if (targetId && nodeStart.has(targetId)) {
			trueBranch = nodeStart.get(targetId)!;
		} else {
			warnings.push(
				"CHECK_FLAG node has no connected target node: its true branch falls through like the false branch.",
			);
		}
		cmd.params.trueBranch = trueBranch;
		cmd.params.falseBranch = fallThrough;
	}

	commands.push({ type: "end", params: {} });
	return { commands, warnings };
}
