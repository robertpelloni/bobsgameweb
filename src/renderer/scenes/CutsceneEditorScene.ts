/**
 * CutsceneEditorScene — hosts the DOM CutsceneEditor (E1) as a game scene,
 * following the CustomGameEditorScene pattern: a centered mount div, a
 * document event for "preview this script", the overlay hides while the
 * Cutscene Stage is pushed on top, and ESC closes back to the dashboard.
 */

import { Scene, type SceneConfig } from "../state/Scene";
import { StateManager } from "../state/StateManager";
import { InputManager } from "../input/InputManager";
import { SceneTransition } from "../state/SceneTransition";
import { CutsceneEditor } from "../editor/CutsceneEditor";
import { getCutsceneScript } from "../engine/cinematics/CutsceneScriptStore";

export class CutsceneEditorScene extends Scene {
	private editor: CutsceneEditor | null = null;
	private editorDiv: HTMLDivElement | null = null;

	private previewListener: EventListener;
	private closeListener: EventListener;

	constructor(config: SceneConfig) {
		super(config);
		this.previewListener = (e: Event) => {
			const detail = (e as CustomEvent).detail as { name?: string; autoRecord?: boolean };
			void this.launchPreview(detail?.name ?? "", detail?.autoRecord === true);
		};
		this.closeListener = () => {
			StateManager.pop();
		};
	}

	public async create(): Promise<void> {
		this.editorDiv = document.createElement("div");
		this.editorDiv.id = "cutscene-editor-mount";
		this.editorDiv.style.position = "absolute";
		this.editorDiv.style.left = "50%";
		this.editorDiv.style.top = "50%";
		this.editorDiv.style.transform = "translate(-50%, -50%)";
		this.editorDiv.style.zIndex = "1000";
		document.body.appendChild(this.editorDiv);

		this.editor = new CutsceneEditor("cutscene-editor-mount");
		this.container.addChild(this.editor.pixiContainer);

		document.addEventListener("preview-cutscene", this.previewListener);
		document.addEventListener("close-cutscene-editor", this.closeListener);
	}

	private async launchPreview(name: string, autoRecord: boolean): Promise<void> {
		const script = getCutsceneScript(name);
		if (!script) return;

		if (this.editorDiv) {
			this.editorDiv.style.display = "none";
		}
		const { CutsceneStageScene } = await import("./CutsceneStageScene");
		SceneTransition.pushWithFade(
			this.app,
			new CutsceneStageScene({
				name: "cutscene-stage",
				app: this.app,
				camera: this.camera ?? undefined,
				script,
				autoRecord,
			}),
		);
	}

	public onResume(): void {
		super.onResume();
		if (this.editorDiv) {
			this.editorDiv.style.display = "block";
		}
	}

	protected onUpdate(_dt: number): void {
		if (InputManager.isCancelPressed()) {
			StateManager.pop();
		}
	}

	protected async destroy(): Promise<void> {
		document.removeEventListener("preview-cutscene", this.previewListener);
		document.removeEventListener("close-cutscene-editor", this.closeListener);
		if (this.editor) {
			this.editor.destroy();
			this.editor = null;
		}
		if (this.editorDiv) {
			this.editorDiv.remove();
			this.editorDiv = null;
		}
	}
}
