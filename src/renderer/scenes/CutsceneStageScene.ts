/**
 * CutsceneStageScene — the test stage for cutscene scripts (E1/E2 preview,
 * E3 recording surface).
 *
 * Hosts the REAL cinematics/CutsceneEngine over a simple stage backdrop and
 * plays a CutsceneScript end to end:
 *   SPACE / ENTER / click stage — advance dialogue
 *   R — replay from the top
 *   ● Record button (or the editor's "Record Preview") — record the stage
 *     canvas to a downloadable .webm via ScreenRecorder
 *   ESC — back to the editor (stops + saves a recording in progress)
 *
 * Music/SFX/flag commands have no game audio/flag store on a bare stage, so
 * the stage logs them to its event line as they fire — the author sees the
 * command execute; nothing pretends to play a sound that isn't wired here.
 */

import { Container, Graphics, Text, TextStyle } from "pixi.js";
import { Scene, type SceneConfig } from "../state/Scene";
import { StateManager } from "../state/StateManager";
import { InputManager, Key } from "../input/InputManager";
import { CutsceneEngine } from "../engine/cinematics/CutsceneEngine";
import type { CutsceneScript } from "../engine/cinematics/CutsceneScriptStore";
import {
	ScreenRecorder,
	downloadBlob,
	recordingFilename,
	recorderSupported,
} from "../utils/ScreenRecorder";

export interface CutsceneStageConfig extends SceneConfig {
	script: CutsceneScript;
	autoRecord?: boolean;
}

export class CutsceneStageScene extends Scene<CutsceneStageConfig> {
	private engine!: CutsceneEngine;
	private flags = new Map<string, boolean>();
	private recorder = new ScreenRecorder();
	private finished = false;

	private statusText!: Text;
	private logText!: Text;
	private recButton!: Container;
	private recLabel!: Text;
	private recDot!: Graphics;
	private recUiTimer = 0;

	constructor(config: CutsceneStageConfig) {
		super(config);
	}

	public async create(): Promise<void> {
		this.drawBackdrop();
		this.setupEngine();
		this.createUi();
		this.container.addChild(this.engine.container);
		// UI above the engine's own rendering
		this.container.addChild(this.statusText, this.logText, this.recButton);
		this.startPlayback();
		if (this.config.autoRecord) {
			this.beginRecording();
		}
	}

	private drawBackdrop(): void {
		const g = new Graphics();
		g.rect(0, 0, this.width, this.height);
		g.fill(0x14101f);

		// Floor boards
		const floor = new Graphics();
		floor.rect(60, 60, this.width - 120, this.height - 120);
		floor.fill(0x2a1f33);
		floor.stroke({ color: 0x4a3560, width: 3 });
		for (let x = 92; x < this.width - 60; x += 32) {
			floor.moveTo(x, 62);
			floor.lineTo(x, this.height - 62);
			floor.stroke({ color: 0x3a2a48, width: 1, alpha: 0.5 });
		}
		// A rug the actors stand on
		const rug = new Graphics();
		rug.roundRect(this.width / 2 - 190, this.height / 2 - 90, 380, 180, 10);
		rug.fill({ color: 0x5a2440, alpha: 0.8 });
		rug.stroke({ color: 0xccaa66, width: 2, alpha: 0.6 });

		const clickLayer = new Graphics();
		clickLayer.rect(0, 0, this.width, this.height);
		clickLayer.fill({ color: 0xffffff, alpha: 0 });
		clickLayer.eventMode = "static";
		clickLayer.on("pointerdown", () => {
			if (this.engine?.active) this.engine.advance();
		});

		this.container.addChild(g, floor, rug, clickLayer);
	}

	private setupEngine(): void {
		this.engine = new CutsceneEngine(this.width, this.height);
		this.engine.setCallbacks({
			onPlayMusic: (name) => this.logEvent(`♪ music: ${name} (stage has no audio hook — command fired)`),
			onPlaySFX: (name) => this.logEvent(`♪ sfx: ${name} (stage has no audio hook — command fired)`),
			onGetFlag: (name) => this.flags.get(name) ?? false,
			onSetFlag: (name, value) => {
				this.flags.set(name, value);
				this.logEvent(`⚑ flag ${name} = ${value}`);
			},
		});
	}

	private startPlayback(): void {
		const script = this.config.script;
		// loadScript clears the character roster, so register after loading.
		this.engine.loadScript(script.commands);
		for (const ch of script.characters) {
			this.engine.addCharacter({ ...ch });
		}
		this.finished = false;
		this.setStatus(`▶ Playing "${script.name}" — SPACE/click advances dialogue`);
		this.engine.play(() => {
			this.finished = true;
			this.setStatus(`■ Finished "${script.name}" — R: replay • ESC: back to editor`);
		});
	}

	private createUi(): void {
		const title = new Text({
			text: `🎬 Cutscene Stage — ${this.config.script.name}`,
			style: new TextStyle({ fill: 0xccaa66, fontSize: 15, fontWeight: "bold" }),
		});
		title.position.set(14, 10);

		const help = new Text({
			text: "SPACE/ENTER/click: advance • R: replay • ESC: back",
			style: new TextStyle({ fill: 0x7788aa, fontSize: 11 }),
		});
		help.position.set(14, 32);

		this.statusText = new Text({
			text: "",
			style: new TextStyle({ fill: 0xaaddff, fontSize: 12 }),
		});
		this.statusText.anchor.set(0.5, 0);
		this.statusText.position.set(this.width / 2, 10);

		this.logText = new Text({
			text: "",
			style: new TextStyle({ fill: 0x88aa88, fontSize: 11 }),
		});
		this.logText.position.set(14, this.height - 24);

		// Record button (top-right)
		this.recButton = new Container();
		this.recButton.position.set(this.width - 150, 8);
		const bg = new Graphics();
		bg.roundRect(0, 0, 138, 30, 6);
		bg.fill({ color: 0x1a1a2e, alpha: 0.9 });
		bg.stroke({ color: 0x666688, width: 1 });
		this.recDot = new Graphics();
		this.recDot.circle(16, 15, 6);
		this.recDot.fill(0x883333);
		this.recLabel = new Text({
			text: "Record",
			style: new TextStyle({ fill: 0xdddddd, fontSize: 12, fontWeight: "bold" }),
		});
		this.recLabel.position.set(28, 8);
		this.recButton.addChild(bg, this.recDot, this.recLabel);
		this.recButton.eventMode = "static";
		this.recButton.cursor = "pointer";
		this.recButton.on("pointerdown", () => void this.toggleRecording());

		this.container.addChild(title, help);
	}

	private setStatus(text: string): void {
		if (this.statusText) this.statusText.text = text;
	}

	private logEvent(text: string): void {
		if (this.logText) this.logText.text = text;
	}

	private beginRecording(): void {
		if (this.recorder.recording) return;
		try {
			this.recorder.start(this.app.canvas as HTMLCanvasElement, 60);
			this.logEvent("● Recording started — stop to download the .webm");
		} catch (e) {
			this.logEvent(`⚠ ${e instanceof Error ? e.message : String(e)}`);
		}
	}

	private async toggleRecording(): Promise<void> {
		if (this.recorder.recording) {
			const blob = await this.recorder.stop();
			downloadBlob(blob, recordingFilename(this.config.script.name));
			this.logEvent(`■ Recording saved (${Math.round(blob.size / 1024)} KB webm downloaded)`);
		} else {
			if (!recorderSupported()) {
				this.logEvent("⚠ Screen recording is not supported in this browser.");
				return;
			}
			this.beginRecording();
		}
		this.refreshRecUi();
	}

	private refreshRecUi(): void {
		if (!this.recDot || !this.recLabel) return;
		this.recDot.clear();
		this.recDot.circle(16, 15, 6);
		if (this.recorder.recording) {
			const secs = Math.floor(this.recorder.elapsedSeconds);
			const mm = String(Math.floor(secs / 60));
			const ss = String(secs % 60).padStart(2, "0");
			this.recDot.fill(0xff3333);
			this.recLabel.text = `Stop ${mm}:${ss}`;
		} else {
			this.recDot.fill(0x883333);
			this.recLabel.text = "Record";
		}
	}

	protected onUpdate(dt: number): void {
		if (this.engine) {
			this.engine.update(dt);
			// The game loop (Game.update -> StateManager.update) never calls
			// Scene.render(), so imperative renderers like CutsceneEngine
			// must draw from onUpdate — the same pattern DemoWorld uses.
			this.engine.render();
		}
		if (InputManager.isKeyPressed(Key.Space) || InputManager.isKeyPressed(Key.Enter)) {
			if (this.engine?.active) this.engine.advance();
		}
		if (InputManager.isKeyPressed(Key.R) && this.finished) {
			this.startPlayback();
		}
		if (this.recorder.recording) {
			this.recUiTimer += dt;
			if (this.recUiTimer > 0.25) {
				this.recUiTimer = 0;
				this.refreshRecUi();
			}
		}
		if (InputManager.isCancelPressed()) {
			if (this.recorder.recording) {
				void this.toggleRecording();
			}
			StateManager.pop();
		}
	}

	protected async destroy(): Promise<void> {
		if (this.recorder.recording) {
			const blob = await this.recorder.stop();
			downloadBlob(blob, recordingFilename(this.config.script.name));
		}
	}
}
