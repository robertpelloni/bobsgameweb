/**
 * CutsceneEditor — DOM authoring surface for CutsceneCommand[] scripts (E1).
 *
 * The editor the cutscene format never had: the playback engine
 * (cinematics/CutsceneEngine) has existed and worked, but its only script
 * was hard-coded in DemoWorld. This editor authors real scripts against
 * that format:
 *  - character roster (the actors move/show/hide commands address)
 *  - an ordered command list with per-type parameter forms
 *  - save/load in the shared library (CutsceneScriptStore), JSON
 *    export/import for sharing
 *  - Preview / Record Preview, which hand the script to CutsceneStageScene
 *    (via the 'preview-cutscene' document event the hosting scene listens
 *    for) — playback is the real engine, not a simulation.
 *
 * Hosted by CutsceneEditorScene, following the CustomGameEditor pattern.
 */

import { Container } from "pixi.js";
import type { CutsceneCommand } from "../engine/cinematics/CutsceneEngine";
import {
	type CutsceneScript,
	type CutsceneCharacterDef,
	listCutsceneScripts,
	getCutsceneScript,
	saveCutsceneScript,
	deleteCutsceneScript,
	parseCutsceneScript,
	serializeCutsceneScript,
	sampleCutsceneScript,
	defaultStageCharacters,
	CUTSCENE_COMMAND_TYPES,
} from "../engine/cinematics/CutsceneScriptStore";

type FieldKind = "text" | "textarea" | "number" | "checkbox" | "color" | "character";
interface FieldSpec {
	key: string;
	label: string;
	kind: FieldKind;
	step?: number;
}

const PARAM_FIELDS: Record<string, FieldSpec[]> = {
	dialogue: [
		{ key: "speaker", label: "Speaker", kind: "text" },
		{ key: "text", label: "Text", kind: "textarea" },
		{ key: "color", label: "Name color", kind: "color" },
	],
	move_camera: [
		{ key: "x", label: "Camera X", kind: "number" },
		{ key: "y", label: "Camera Y", kind: "number" },
		{ key: "speed", label: "Speed", kind: "number" },
	],
	move_character: [
		{ key: "id", label: "Character", kind: "character" },
		{ key: "x", label: "Target X", kind: "number" },
		{ key: "y", label: "Target Y", kind: "number" },
		{ key: "speed", label: "Speed", kind: "number" },
		{ key: "duration", label: "Wait (s)", kind: "number", step: 0.1 },
	],
	wait: [{ key: "duration", label: "Duration (s)", kind: "number", step: 0.1 }],
	fade: [
		{ key: "alpha", label: "Alpha (0–1)", kind: "number", step: 0.1 },
		{ key: "speed", label: "Speed", kind: "number", step: 0.1 },
	],
	play_music: [{ key: "name", label: "Track name", kind: "text" }],
	play_sfx: [{ key: "name", label: "Sound name", kind: "text" }],
	shake: [
		{ key: "amount", label: "Amount", kind: "number" },
		{ key: "duration", label: "Duration (s)", kind: "number", step: 0.1 },
	],
	set_flag: [
		{ key: "name", label: "Flag", kind: "text" },
		{ key: "value", label: "Value", kind: "checkbox" },
	],
	if_flag: [
		{ key: "name", label: "Flag", kind: "text" },
		{ key: "trueBranch", label: "True → command #", kind: "number" },
		{ key: "falseBranch", label: "False → command #", kind: "number" },
	],
	set_position: [
		{ key: "id", label: "Character", kind: "character" },
		{ key: "x", label: "X", kind: "number" },
		{ key: "y", label: "Y", kind: "number" },
	],
	show_sprite: [{ key: "id", label: "Character", kind: "character" }],
	hide_sprite: [{ key: "id", label: "Character", kind: "character" }],
	parallel: [],
	end: [],
};

const DEFAULT_PARAMS: Record<string, Record<string, unknown>> = {
	dialogue: { speaker: "", text: "", color: 0xffffff },
	move_camera: { x: 0, y: 0, speed: 100 },
	move_character: { id: "hero", x: 200, y: 200, speed: 100, duration: 1 },
	wait: { duration: 1 },
	fade: { alpha: 1, speed: 1 },
	play_music: { name: "" },
	play_sfx: { name: "" },
	shake: { amount: 5, duration: 0.5 },
	set_flag: { name: "", value: true },
	if_flag: { name: "", trueBranch: 0, falseBranch: 0 },
	set_position: { id: "hero", x: 200, y: 200 },
	show_sprite: { id: "hero" },
	hide_sprite: { id: "hero" },
	parallel: {},
	end: {},
};

function summarize(cmd: CutsceneCommand): string {
	const p = cmd.params;
	switch (cmd.type) {
		case "dialogue":
			return `${p.speaker ? p.speaker + ": " : ""}"${String(p.text ?? "").slice(0, 34)}"`;
		case "wait":
			return `${p.duration ?? 1}s`;
		case "fade":
			return `to alpha ${p.alpha ?? 1} @ ${p.speed ?? 1}`;
		case "move_camera":
			return `→ (${p.x ?? 0}, ${p.y ?? 0}) @ ${p.speed ?? 100}`;
		case "move_character":
			return `${p.id} → (${p.x ?? 0}, ${p.y ?? 0})`;
		case "set_position":
			return `${p.id} at (${p.x ?? 0}, ${p.y ?? 0})`;
		case "show_sprite":
		case "hide_sprite":
			return `${p.id}`;
		case "play_music":
		case "play_sfx":
			return `${p.name ?? ""}`;
		case "shake":
			return `amount ${p.amount ?? 5}, ${p.duration ?? 0.5}s`;
		case "set_flag":
			return `${p.name} = ${p.value !== false}`;
		case "if_flag":
			return `if ${p.name} → #${p.trueBranch} else #${p.falseBranch}`;
		case "parallel":
			return `${cmd.children?.length ?? 0} children`;
		case "end":
			return "";
		default:
			return "";
	}
}

function el<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	styles: Partial<CSSStyleDeclaration>,
	text?: string,
): HTMLElementTagNameMap[K] {
	const node = document.createElement(tag);
	Object.assign(node.style, styles);
	if (text !== undefined) node.textContent = text;
	return node;
}

const BTN: Partial<CSSStyleDeclaration> = {
	background: "#1d2440",
	color: "#dde6ff",
	border: "1px solid #3a4670",
	borderRadius: "5px",
	padding: "5px 10px",
	cursor: "pointer",
	fontSize: "12px",
	fontFamily: "inherit",
};
const INPUT: Partial<CSSStyleDeclaration> = {
	background: "#12162a",
	color: "#e8eeff",
	border: "1px solid #33406b",
	borderRadius: "4px",
	padding: "4px 6px",
	fontSize: "12px",
	fontFamily: "inherit",
};

export class CutsceneEditor {
	/** Kept for the hosting-scene pattern; the editor itself is pure DOM. */
	pixiContainer = new Container();

	private root: HTMLDivElement;
	private script: CutsceneScript;
	private selected = -1;

	private nameInput!: HTMLInputElement;
	private openSelect!: HTMLSelectElement;
	private listDiv!: HTMLDivElement;
	private formDiv!: HTMLDivElement;
	private rosterDiv!: HTMLDivElement;
	private statusDiv!: HTMLDivElement;

	constructor(mountId: string) {
		const mount = document.getElementById(mountId);
		if (!mount) throw new Error(`CutsceneEditor mount #${mountId} not found`);
		this.root = el("div", {
			background: "#0d0d17",
			border: "2px solid #3a4670",
			borderRadius: "10px",
			color: "#e8eeff",
			fontFamily: "monospace",
			fontSize: "12px",
			width: "min(1220px, 97vw)",
			maxHeight: "94vh",
			overflowY: "auto",
			padding: "12px 14px",
			boxSizing: "border-box",
		});
		mount.appendChild(this.root);

		// Start from the saved library, or seed the sample so Preview works
		// the first time the editor is ever opened.
		const lib = listCutsceneScripts();
		if (lib.length > 0) {
			this.script = lib[0];
		} else {
			this.script = saveCutsceneScript(sampleCutsceneScript());
		}
		this.selected = this.script.commands.length > 0 ? 0 : -1;

		this.buildChrome();
		this.renderAll();
	}

	destroy(): void {
		this.root.remove();
	}

	// ---------------------------------------------------------------
	private buildChrome(): void {
		const header = el("div", { display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" });
		header.appendChild(el("span", { fontSize: "15px", fontWeight: "bold", color: "#ccaa66" }, "🎬 CUTSCENE EDITOR"));
		this.nameInput = el("input", { ...INPUT, width: "240px" });
		this.nameInput.addEventListener("input", () => {
			this.script.name = this.nameInput.value;
		});
		header.appendChild(this.nameInput);

		const mkBtn = (label: string, fn: () => void, extra: Partial<CSSStyleDeclaration> = {}) => {
			const b = el("button", { ...BTN, ...extra }, label);
			b.addEventListener("click", fn);
			return b;
		};
		header.appendChild(mkBtn("New", () => this.newScript()));
		header.appendChild(mkBtn("Save", () => this.save()));
		header.appendChild(mkBtn("Export", () => this.exportJson()));
		const importLabel = el("label", { ...BTN, display: "inline-block" }, "Import");
		const fileInput = el("input", { display: "none" });
		fileInput.type = "file";
		fileInput.accept = ".json,application/json";
		fileInput.addEventListener("change", () => void this.importJson(fileInput));
		importLabel.appendChild(fileInput);
		header.appendChild(importLabel);
		header.appendChild(
			mkBtn("▶ Preview", () => this.preview(false), { background: "#14532d", borderColor: "#22aa66" }),
		);
		header.appendChild(
			mkBtn("● Record Preview", () => this.preview(true), { background: "#5a1a1a", borderColor: "#aa3333" }),
		);
		header.appendChild(
			mkBtn("✕ Close", () => document.dispatchEvent(new CustomEvent("close-cutscene-editor"))),
		);
		this.root.appendChild(header);

		const openRow = el("div", { display: "flex", gap: "8px", alignItems: "center", marginTop: "8px" });
		openRow.appendChild(el("span", { color: "#8899bb" }, "Saved scripts:"));
		this.openSelect = el("select", { ...INPUT, minWidth: "220px" });
		openRow.appendChild(this.openSelect);
		openRow.appendChild(mkBtn("Open", () => this.openSelected()));
		openRow.appendChild(mkBtn("Delete", () => this.deleteSelected()));
		this.root.appendChild(openRow);

		const main = el("div", {
			display: "grid",
			gridTemplateColumns: "300px 1fr 340px",
			gap: "12px",
			marginTop: "12px",
			alignItems: "start",
		});
		const colTitle = (t: string) =>
			el("div", { color: "#ccaa66", fontWeight: "bold", marginBottom: "6px", fontSize: "12px" }, t);

		const rosterCol = el("div", {});
		rosterCol.appendChild(colTitle("CHARACTERS (stage actors)"));
		this.rosterDiv = el("div", {});
		rosterCol.appendChild(this.rosterDiv);
		const addChar = el("button", { ...BTN, marginTop: "6px" }, "+ Add character");
		addChar.addEventListener("click", () => {
			const n = this.script.characters.length + 1;
			this.script.characters.push({
				id: `actor${n}`,
				name: `Actor ${n}`,
				color: 0xffffff,
				x: 160,
				y: 200,
				speed: 100,
				visible: true,
			});
			this.renderAll();
		});
		rosterCol.appendChild(addChar);
		main.appendChild(rosterCol);

		const listCol = el("div", {});
		listCol.appendChild(colTitle("COMMANDS (played top → bottom)"));
		this.listDiv = el("div", { display: "flex", flexDirection: "column", gap: "4px" });
		listCol.appendChild(this.listDiv);
		main.appendChild(listCol);

		const formCol = el("div", {});
		formCol.appendChild(colTitle("INSPECTOR"));
		this.formDiv = el("div", {});
		formCol.appendChild(this.formDiv);
		main.appendChild(formCol);

		this.root.appendChild(main);

		this.statusDiv = el("div", {
			marginTop: "10px",
			color: "#88cc88",
			minHeight: "16px",
			borderTop: "1px solid #26305a",
			paddingTop: "8px",
		});
		this.root.appendChild(this.statusDiv);
	}

	// ---------------------------------------------------------------
	private status(msg: string, isError = false): void {
		this.statusDiv.textContent = msg;
		this.statusDiv.style.color = isError ? "#ff8888" : "#88cc88";
	}

	private renderAll(): void {
		this.nameInput.value = this.script.name;
		this.refreshOpenSelect();
		this.renderRoster();
		this.renderList();
		this.renderForm();
	}

	private refreshOpenSelect(): void {
		const lib = listCutsceneScripts();
		this.openSelect.replaceChildren();
		for (const s of lib) {
			const opt = document.createElement("option");
			opt.value = s.name;
			opt.textContent = `${s.name} (${s.commands.length} cmds)`;
			if (s.name === this.script.name) opt.selected = true;
			this.openSelect.appendChild(opt);
		}
	}

	private renderRoster(): void {
		this.rosterDiv.replaceChildren();
		this.script.characters.forEach((ch, i) => {
			const row = el("div", {
				display: "grid",
				gridTemplateColumns: "1fr 1fr 52px 52px 52px 30px 18px",
				gap: "4px",
				marginBottom: "4px",
				alignItems: "center",
			});
			const textIn = (val: string, set: (v: string) => void, title: string) => {
				const inp = el("input", { ...INPUT, width: "100%", boxSizing: "border-box" });
				inp.value = val;
				inp.title = title;
				inp.addEventListener("input", () => set(inp.value));
				return inp;
			};
			const numIn = (val: number, set: (v: number) => void, title: string) => {
				const inp = el("input", { ...INPUT, width: "100%", boxSizing: "border-box" });
				inp.type = "number";
				inp.value = String(val);
				inp.title = title;
				inp.addEventListener("input", () => {
					const v = Number(inp.value);
					if (Number.isFinite(v)) set(v);
				});
				return inp;
			};
			row.appendChild(textIn(ch.id, (v) => (ch.id = v || ch.id), "id (commands address actors by id)"));
			row.appendChild(textIn(ch.name, (v) => (ch.name = v), "display name"));
			const colorIn = el("input", { width: "100%", height: "24px", padding: "0", background: "none", border: "none" });
			colorIn.type = "color";
			colorIn.value = `#${(ch.color >>> 0).toString(16).padStart(6, "0")}`;
			colorIn.title = "color";
			colorIn.addEventListener("input", () => {
				ch.color = parseInt(colorIn.value.slice(1), 16);
			});
			row.appendChild(colorIn);
			row.appendChild(numIn(ch.x, (v) => (ch.x = v), "start X"));
			row.appendChild(numIn(ch.y, (v) => (ch.y = v), "start Y"));
			row.appendChild(numIn(ch.speed, (v) => (ch.speed = v), "speed"));
			const vis = el("input", {});
			vis.type = "checkbox";
			vis.checked = ch.visible;
			vis.title = "visible at start";
			vis.addEventListener("change", () => (ch.visible = vis.checked));
			row.appendChild(vis);
			const del = el("button", { ...BTN, padding: "2px 5px" }, "✕");
			del.addEventListener("click", () => {
				this.script.characters.splice(i, 1);
				this.renderAll();
			});
			row.appendChild(del);
			this.rosterDiv.appendChild(row);
		});
		if (this.script.characters.length === 0) {
			this.rosterDiv.appendChild(
				el("div", { color: "#8899bb" }, "No characters — movement/show commands will have nobody to address."),
			);
		}
	}

	private renderList(): void {
		this.listDiv.replaceChildren();
		this.script.commands.forEach((cmd, i) => {
			const row = el("div", {
				display: "flex",
				gap: "8px",
				alignItems: "center",
				padding: "5px 8px",
				borderRadius: "5px",
				cursor: "pointer",
				background: i === this.selected ? "#24306b" : "#151a30",
				border: i === this.selected ? "1px solid #6688ff" : "1px solid #26305a",
			});
			row.appendChild(el("span", { color: "#66779c", minWidth: "26px" }, `#${i}`));
			row.appendChild(
				el("span", { color: "#aaddff", fontWeight: "bold", minWidth: "118px" }, cmd.type),
			);
			row.appendChild(el("span", { color: "#c6d2ee" }, summarize(cmd)));
			row.addEventListener("click", () => {
				this.selected = i;
				this.renderList();
				this.renderForm();
			});
			this.listDiv.appendChild(row);
		});
		if (this.script.commands.length === 0) {
			this.listDiv.appendChild(el("div", { color: "#8899bb" }, "No commands yet — add one in the inspector."));
		}

		const bar = el("div", { display: "flex", gap: "6px", marginTop: "8px" });
		const mk = (label: string, fn: () => void) => {
			const b = el("button", { ...BTN }, label);
			b.addEventListener("click", fn);
			return b;
		};
		bar.appendChild(mk("↑ Move up", () => this.moveSelected(-1)));
		bar.appendChild(mk("↓ Move down", () => this.moveSelected(1)));
		bar.appendChild(mk("Duplicate", () => this.duplicateSelected()));
		bar.appendChild(mk("Delete", () => this.deleteSelectedCommand()));
		this.listDiv.appendChild(bar);
	}

	private renderForm(): void {
		this.formDiv.replaceChildren();

		// Add-command row
		const addRow = el("div", { display: "flex", gap: "6px", marginBottom: "10px" });
		const typeSel = el("select", { ...INPUT, flex: "1" });
		for (const t of CUTSCENE_COMMAND_TYPES) {
			const opt = document.createElement("option");
			opt.value = t;
			opt.textContent = t;
			typeSel.appendChild(opt);
		}
		addRow.appendChild(typeSel);
		const addBtn = el("button", { ...BTN }, "+ Add command");
		addBtn.addEventListener("click", () => {
			const type = typeSel.value as CutsceneCommand["type"];
			const cmd: CutsceneCommand = {
				type,
				params: { ...DEFAULT_PARAMS[type] },
			};
			const at = this.selected >= 0 ? this.selected + 1 : this.script.commands.length;
			this.script.commands.splice(at, 0, cmd);
			this.selected = at;
			this.renderList();
			this.renderForm();
		});
		addRow.appendChild(addBtn);
		this.formDiv.appendChild(addRow);

		const cmd = this.script.commands[this.selected];
		if (!cmd) {
			this.formDiv.appendChild(el("div", { color: "#8899bb" }, "Select a command to edit its parameters."));
			return;
		}

		this.formDiv.appendChild(
			el("div", { color: "#aaddff", fontWeight: "bold", marginBottom: "6px" }, `#${this.selected} — ${cmd.type}`),
		);
		const fields = PARAM_FIELDS[cmd.type] ?? [];
		for (const f of fields) {
			const row = el("div", { display: "flex", gap: "8px", alignItems: "center", marginBottom: "6px" });
			row.appendChild(el("span", { minWidth: "118px", color: "#aabbee" }, f.label));
			row.appendChild(this.fieldInput(cmd, f));
			this.formDiv.appendChild(row);
		}
		if (cmd.type === "parallel") {
			this.formDiv.appendChild(
				el("div", { color: "#8899bb", marginBottom: "6px" }, "Parallel children are edited in the raw JSON below (children array)."),
			);
		}

		// Raw params JSON — the escape hatch that covers every field.
		this.formDiv.appendChild(el("div", { color: "#aabbee", margin: "8px 0 4px" }, "Raw params (JSON)"));
		const raw = el("textarea", {
			...INPUT,
			width: "100%",
			height: "90px",
			boxSizing: "border-box",
			resize: "vertical",
		});
		const payload: Record<string, unknown> = { params: cmd.params };
		if (cmd.children) payload.children = cmd.children;
		raw.value = JSON.stringify(payload, null, 1);
		this.formDiv.appendChild(raw);
		const apply = el("button", { ...BTN, marginTop: "6px" }, "Apply JSON");
		apply.addEventListener("click", () => {
			try {
				const parsed = JSON.parse(raw.value) as Record<string, unknown>;
				if (typeof parsed.params !== "object" || parsed.params === null) {
					throw new Error("params must be an object");
				}
				cmd.params = parsed.params as Record<string, unknown>;
				if (Array.isArray(parsed.children)) {
					cmd.children = parsed.children as CutsceneCommand[];
				}
				this.status(`Command #${this.selected} updated from JSON.`);
				this.renderList();
				this.renderForm();
			} catch (e) {
				this.status(`JSON error: ${e instanceof Error ? e.message : String(e)}`, true);
			}
		});
		this.formDiv.appendChild(apply);
	}

	private fieldInput(cmd: CutsceneCommand, f: FieldSpec): HTMLElement {
		const cur = cmd.params[f.key];
		if (f.kind === "checkbox") {
			const inp = el("input", {});
			inp.type = "checkbox";
			inp.checked = cur !== false;
			inp.addEventListener("change", () => {
				cmd.params[f.key] = inp.checked;
				this.renderList();
			});
			return inp;
		}
		if (f.kind === "color") {
			const inp = el("input", { height: "26px", width: "70px", padding: "0", background: "none", border: "none" });
			inp.type = "color";
			const n = typeof cur === "number" ? cur : 0xffffff;
			inp.value = `#${(n >>> 0).toString(16).padStart(6, "0")}`;
			inp.addEventListener("input", () => {
				cmd.params[f.key] = parseInt(inp.value.slice(1), 16);
				this.renderList();
			});
			return inp;
		}
		if (f.kind === "character") {
			const sel = el("select", { ...INPUT, flex: "1" });
			for (const ch of this.script.characters) {
				const opt = document.createElement("option");
				opt.value = ch.id;
				opt.textContent = `${ch.name} (${ch.id})`;
				if (cur === ch.id) opt.selected = true;
				sel.appendChild(opt);
			}
			sel.addEventListener("change", () => {
				cmd.params[f.key] = sel.value;
				this.renderList();
			});
			return sel;
		}
		if (f.kind === "textarea") {
			const inp = el("textarea", { ...INPUT, flex: "1", height: "56px", resize: "vertical" });
			inp.value = typeof cur === "string" ? cur : "";
			inp.addEventListener("input", () => {
				cmd.params[f.key] = inp.value;
				this.renderList();
			});
			return inp;
		}
		const inp = el("input", { ...INPUT, flex: "1" });
		if (f.kind === "number") {
			inp.type = "number";
			if (f.step !== undefined) inp.step = String(f.step);
			inp.value = typeof cur === "number" ? String(cur) : "";
			inp.addEventListener("input", () => {
				const v = Number(inp.value);
				if (Number.isFinite(v)) {
					cmd.params[f.key] = v;
					this.renderList();
				}
			});
		} else {
			inp.value = typeof cur === "string" ? cur : "";
			inp.addEventListener("input", () => {
				cmd.params[f.key] = inp.value;
				this.renderList();
			});
		}
		return inp;
	}

	// ---------------------------------------------------------------
	private moveSelected(dir: -1 | 1): void {
		const i = this.selected;
		const j = i + dir;
		if (i < 0 || j < 0 || j >= this.script.commands.length) return;
		const cmds = this.script.commands;
		[cmds[i], cmds[j]] = [cmds[j], cmds[i]];
		this.selected = j;
		this.renderList();
		this.renderForm();
	}

	private duplicateSelected(): void {
		if (this.selected < 0) return;
		const copy = JSON.parse(JSON.stringify(this.script.commands[this.selected])) as CutsceneCommand;
		this.script.commands.splice(this.selected + 1, 0, copy);
		this.selected += 1;
		this.renderList();
		this.renderForm();
	}

	private deleteSelectedCommand(): void {
		if (this.selected < 0) return;
		this.script.commands.splice(this.selected, 1);
		if (this.selected >= this.script.commands.length) this.selected = this.script.commands.length - 1;
		this.renderList();
		this.renderForm();
	}

	private newScript(): void {
		this.script = {
			name: "Untitled Cutscene",
			characters: defaultStageCharacters(),
			commands: [{ type: "end", params: {} }],
			savedAt: 0,
		};
		this.selected = 0;
		this.renderAll();
		this.status("New script started — it is not saved until you press Save.");
	}

	private save(): void {
		if (!this.script.name.trim()) {
			this.status("Give the script a name before saving.", true);
			return;
		}
		const stored = saveCutsceneScript(this.script);
		this.script = stored;
		this.refreshOpenSelect();
		this.status(`Saved "${stored.name}" — ${stored.commands.length} commands in the shared library.`);
	}

	private openSelected(): void {
		const name = this.openSelect.value;
		const found = getCutsceneScript(name);
		if (!found) {
			this.status(`"${name}" is no longer in the library.`, true);
			return;
		}
		this.script = found;
		this.selected = this.script.commands.length > 0 ? 0 : -1;
		this.renderAll();
		this.status(`Opened "${found.name}".`);
	}

	private deleteSelected(): void {
		const name = this.openSelect.value;
		if (!name) return;
		if (deleteCutsceneScript(name)) {
			this.status(`Deleted "${name}" from the library.`);
			if (this.script.name === name) this.newScript();
			else this.refreshOpenSelect();
		}
	}

	private exportJson(): void {
		const blob = new Blob([serializeCutsceneScript(this.script)], { type: "application/json" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = `${this.script.name.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "cutscene"}.json`;
		document.body.appendChild(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(url), 5000);
		this.status(`Exported "${this.script.name}" as JSON.`);
	}

	private async importJson(input: HTMLInputElement): Promise<void> {
		const file = input.files?.[0];
		input.value = "";
		if (!file) return;
		try {
			const text = await file.text();
			const parsed = parseCutsceneScript(JSON.parse(text));
			if (!parsed) throw new Error("not a valid cutscene script (needs a name and a commands array)");
			this.script = parsed;
			this.selected = this.script.commands.length > 0 ? 0 : -1;
			this.renderAll();
			this.status(`Imported "${parsed.name}" — press Save to keep it in the library.`);
		} catch (e) {
			this.status(`Import failed: ${e instanceof Error ? e.message : String(e)}`, true);
		}
	}

	private preview(autoRecord: boolean): void {
		if (this.script.commands.length === 0) {
			this.status("Nothing to preview — the script has no commands.", true);
			return;
		}
		// Preview always plays the saved record, so what you see is what
		// every other tool (and the stage) will load.
		this.save();
		document.dispatchEvent(
			new CustomEvent("preview-cutscene", {
				detail: { name: this.script.name, autoRecord },
			}),
		);
	}
}
