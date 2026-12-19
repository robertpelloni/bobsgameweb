/**
 * CutsceneScriptStore — the shared script library for the cutscene tools.
 *
 * One storage home for every CutsceneCommand[] script, used by:
 *  - the Cutscene Editor (E1: authoring + save/load + export/import)
 *  - the Event Sheet Editor (E2: its compiled output lands here on save,
 *    so a sheet's preview product is a real script other tools can open)
 *  - the Cutscene Stage (preview playback through CutsceneEngine)
 *
 * Storage: localStorage key `bobsgame_cutscene_library_v1`, a JSON array of
 * CutsceneScript records. This replaces the old dead end where the event
 * sheet saved to a key nothing else in the app ever read.
 */

import type { CutsceneCommand } from "./CutsceneEngine";

export interface CutsceneCharacterDef {
	id: string;
	name: string;
	color: number;
	x: number;
	y: number;
	speed: number;
	visible: boolean;
}

export interface CutsceneScript {
	name: string;
	characters: CutsceneCharacterDef[];
	commands: CutsceneCommand[];
	savedAt: number;
}

export const CUTSCENE_LIBRARY_KEY = "bobsgame_cutscene_library_v1";

export const CUTSCENE_COMMAND_TYPES: CutsceneCommand["type"][] = [
	"dialogue",
	"move_camera",
	"move_character",
	"wait",
	"fade",
	"play_music",
	"play_sfx",
	"shake",
	"set_flag",
	"if_flag",
	"set_position",
	"show_sprite",
	"hide_sprite",
	"parallel",
	"end",
];

/** The two stock stage actors every new script starts with. */
export function defaultStageCharacters(): CutsceneCharacterDef[] {
	return [
		{ id: "hero", name: "Hero", color: 0x3366ff, x: 200, y: 220, speed: 120, visible: true },
		{ id: "elder", name: "Elder", color: 0xffaa44, x: 340, y: 200, speed: 80, visible: true },
	];
}

/** A short working sample so Preview does something the first time the editor opens. */
export function sampleCutsceneScript(): CutsceneScript {
	return {
		name: "Sample — First Meeting",
		characters: defaultStageCharacters(),
		commands: [
			{ type: "fade", params: { alpha: 1, speed: 0.6 } },
			{ type: "dialogue", params: { speaker: "???", text: "... ... ...", color: 0x888888 } },
			{ type: "fade", params: { alpha: 0, speed: 0.6 } },
			{
				type: "dialogue",
				params: { speaker: "Elder", text: "Hey! You finally woke up!", color: 0xffaa44 },
			},
			{ type: "move_character", params: { id: "hero", x: 280, y: 210, speed: 120, duration: 1 } },
			{
				type: "dialogue",
				params: {
					speaker: "Elder",
					text: "This stage is live — every command you author runs through the real cutscene engine.",
					color: 0xffaa44,
				},
			},
			{ type: "shake", params: { amount: 3, duration: 0.3 } },
			{ type: "dialogue", params: { speaker: "", text: "* Edit this script, then press Preview. *", color: 0xaaddff } },
			{ type: "end", params: {} },
		],
		savedAt: 0,
	};
}

function isRecord(v: unknown): v is Record<string, unknown> {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}

function validateCharacter(raw: unknown): CutsceneCharacterDef | null {
	if (!isRecord(raw)) return null;
	if (typeof raw.id !== "string" || raw.id.length === 0) return null;
	return {
		id: raw.id,
		name: typeof raw.name === "string" ? raw.name : raw.id,
		color: typeof raw.color === "number" ? raw.color : 0xffffff,
		x: typeof raw.x === "number" ? raw.x : 0,
		y: typeof raw.y === "number" ? raw.y : 0,
		speed: typeof raw.speed === "number" ? raw.speed : 100,
		visible: typeof raw.visible === "boolean" ? raw.visible : true,
	};
}

function validateCommand(raw: unknown): CutsceneCommand | null {
	if (!isRecord(raw)) return null;
	if (typeof raw.type !== "string") return null;
	if (!CUTSCENE_COMMAND_TYPES.includes(raw.type as CutsceneCommand["type"])) return null;
	const cmd: CutsceneCommand = {
		type: raw.type as CutsceneCommand["type"],
		params: isRecord(raw.params) ? raw.params : {},
	};
	if (Array.isArray(raw.children)) {
		const kids: CutsceneCommand[] = [];
		for (const k of raw.children) {
			const c = validateCommand(k);
			if (c) kids.push(c);
		}
		cmd.children = kids;
	}
	return cmd;
}

/**
 * Parse + validate a script from unknown data. Returns null when the data
 * cannot be a cutscene script (bad name, no command list, unknown types).
 * Individual malformed commands/characters are dropped, not fatal.
 */
export function parseCutsceneScript(data: unknown): CutsceneScript | null {
	if (!isRecord(data)) return null;
	if (typeof data.name !== "string" || data.name.trim().length === 0) return null;
	if (!Array.isArray(data.commands)) return null;
	const commands: CutsceneCommand[] = [];
	for (const raw of data.commands) {
		const c = validateCommand(raw);
		if (c) commands.push(c);
	}
	const characters: CutsceneCharacterDef[] = [];
	if (Array.isArray(data.characters)) {
		for (const raw of data.characters) {
			const ch = validateCharacter(raw);
			if (ch) characters.push(ch);
		}
	}
	return {
		name: data.name,
		characters: characters.length > 0 ? characters : defaultStageCharacters(),
		commands,
		savedAt: typeof data.savedAt === "number" ? data.savedAt : 0,
	};
}

export function serializeCutsceneScript(script: CutsceneScript): string {
	return JSON.stringify(script, null, 2);
}

function readLibrary(): CutsceneScript[] {
	try {
		const raw = localStorage.getItem(CUTSCENE_LIBRARY_KEY);
		if (!raw) return [];
		const parsed: unknown = JSON.parse(raw);
		if (!Array.isArray(parsed)) return [];
		const out: CutsceneScript[] = [];
		for (const item of parsed) {
			const s = parseCutsceneScript(item);
			if (s) out.push(s);
		}
		return out;
	} catch {
		return [];
	}
}

function writeLibrary(scripts: CutsceneScript[]): void {
	localStorage.setItem(CUTSCENE_LIBRARY_KEY, JSON.stringify(scripts));
}

export function listCutsceneScripts(): CutsceneScript[] {
	return readLibrary();
}

export function getCutsceneScript(name: string): CutsceneScript | null {
	return readLibrary().find((s) => s.name === name) ?? null;
}

/** Insert or replace by name; stamps savedAt. Returns the stored record. */
export function saveCutsceneScript(script: CutsceneScript): CutsceneScript {
	const stored: CutsceneScript = { ...script, savedAt: Date.now() };
	const lib = readLibrary();
	const idx = lib.findIndex((s) => s.name === script.name);
	if (idx >= 0) lib[idx] = stored;
	else lib.push(stored);
	writeLibrary(lib);
	return stored;
}

export function deleteCutsceneScript(name: string): boolean {
	const lib = readLibrary();
	const next = lib.filter((s) => s.name !== name);
	if (next.length === lib.length) return false;
	writeLibrary(next);
	return true;
}
