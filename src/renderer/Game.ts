import { EventEmitter } from "eventemitter3";
import { type Application, Container, type Filter, type Ticker } from "pixi.js";
import { GameType } from "../shared/puzzle/GameType";
import { GameSequence } from "../shared/puzzle/GameSequence";
import { AudioManager } from "./audio/AudioManager";
import { AchievementManager } from "./data/AchievementManager";
import { GameMode } from "./data/HighScoreManager";
import { SceneTransition } from "./state/SceneTransition";
import { DebugConsole } from "./engine/debug/DebugConsole";
import { PerformanceMonitor } from "./engine/debug/PerformanceMonitor";
import { Camera } from "./graphics/Camera";
import { PostProcessing } from "./graphics/Filters";
import { InputManager } from "./input/InputManager";
import { GlobalSettings } from "./engine/shared/GlobalSettings";
import { BobNet } from "./puzzle/BobNet";
import { PuzzleScene, type PuzzleSceneConfig } from "./puzzle/PuzzleScene";
import { MainMenuScene } from "./scenes/MainMenuScene";
import { StateManager } from "./state/StateManager";
import { ToastManager } from "./ui/ToastManager";

export interface GameConfig {
	skipMenu?: boolean;
}

export interface GameEvents {
	"scene:change": (sceneName: string) => void;
	"game:pause": () => void;
	"game:resume": () => void;
}

export class Game extends EventEmitter<GameEvents> {
	private app: Application;
	private config: GameConfig;
	private isRunning = false;
	private isPaused = false;

	private _camera: Camera;
	private worldContainer: Container;
	private crtFilter: Filter | null = null;
	private mainMenuScene: MainMenuScene | null = null;
	private playTimeAccumulator = 0;
	private debugConsole: DebugConsole;
	private perfMonitor: PerformanceMonitor | null = null;

	constructor(app: Application, config: GameConfig = {}) {
		super();
		this.app = app;
		this.config = config;

		this.worldContainer = new Container();
		this.app.stage.addChild(this.worldContainer);
		// Force explicit z-ordering: the CRT-filtered worldContainer renders in PixiJS's
		// filter pass (drawn on top of unfiltered children), so scenes pushed later must
		// be z-sorted above it or the world covers every scene. zIndex 10 = scene layer.
		this.app.stage.sortableChildren = true;
		this.worldContainer.zIndex = 0;

		// Initialize Post-processing
		this.crtFilter = PostProcessing.createCRTFilter();
		this.worldContainer.filters = [this.crtFilter];

		this._camera = new Camera(this.worldContainer, {
			viewportWidth: app.screen.width,
			viewportHeight: app.screen.height,
			defaultZoom: 1.0,
			minZoom: 0.5,
			maxZoom: 4.0,
		});

		this.debugConsole = new DebugConsole(app.screen.width);
		this.perfMonitor = new PerformanceMonitor(app, app.stage);
		const consoleContainer = this.debugConsole.getContainer();
		if (consoleContainer) {
			this.app.stage.addChild(consoleContainer);
		}
	}

	private async loadAudioAssets(): Promise<void> {
		const soundAssets = [
			{ name: "menu_move", src: "/audio/sfx/menu_move.wav" },
			{ name: "menu_select", src: "/audio/sfx/menu_select.wav" },
			{ name: "pause", src: "/audio/sfx/pause.wav" },
			{ name: "piece_move", src: "/audio/sfx/piece_move.wav" },
			{ name: "piece_rotate", src: "/audio/sfx/piece_rotate.wav" },
			{ name: "piece_drop", src: "/audio/sfx/piece_drop.wav" },
			{ name: "piece_lock", src: "/audio/sfx/piece_lock.wav" },
			{ name: "line_clear", src: "/audio/sfx/line_clear.wav" },
			{ name: "tetris", src: "/audio/sfx/tetris.wav" },
			{ name: "level_up", src: "/audio/sfx/level_up.wav" },
			{ name: "game_over", src: "/audio/sfx/game_over.wav" },
		];

		const musicAssets = [
			{ name: "menu_music", src: "/audio/music/menu.wav" },
			{ name: "game_music", src: "/audio/music/game.wav" },
		];

		for (const asset of [...soundAssets, ...musicAssets]) {
			try {
				await AudioManager.load(asset.name, asset.src);
			} catch (e) {
				console.warn(`Audio asset not found: ${asset.src}`);
			}
		}
	}

	async init(): Promise<void> {
		console.log("Game initializing...");
		InputManager.init();
		AchievementManager.init();
		ToastManager.init(this.app);

		this.app.ticker.add(this.update, this);
		this.app.ticker.stop();

		await this.loadAudioAssets();

		(window as unknown as { __bg?: unknown }).__bg = { StateManager };
		if (!this.config.skipMenu) {
			await this.createMainMenuScene();

			const hash = window.location.hash;
			if (hash.startsWith("#play=")) {
				console.log("[Game] Intercepted deep link for custom game.");
				try {
					const b64 = hash.replace("#play=", "");
					const jsonObj = BobNet.fromBase64GZippedGSON(b64);
					if (jsonObj) {
						const gameType = new GameType();
						Object.assign(gameType, jsonObj);

						const puzzleConfig: PuzzleSceneConfig = {
							name: "puzzle",
							app: this.app,
							camera: this._camera,
							gameType,
							gameMode: gameType.gameMode as any,
							startLevel: 1,
						};
						const puzzleScene = new PuzzleScene(puzzleConfig);
						StateManager.pushSync(this.mainMenuScene!); // Put menu in background
						StateManager.pushSync(puzzleScene);
					} else {
						throw new Error("Failed to parse custom game JSON");
					}
				} catch (e) {
					console.error("[Game] Deep link error:", e);
					this.showMainMenu();
				}
			} else if (hash.startsWith("#replay=")) {
				console.log("[Game] Intercepted deep link for replay.");
				try {
					const b64 = hash.replace("#replay=", "");
					const jsonObj = BobNet.fromBase64GZippedGSON(b64);
					if (jsonObj) {
						const puzzleConfig: PuzzleSceneConfig = {
							name: "puzzle-replay",
							app: this.app,
							camera: this._camera,
							replayData: JSON.stringify(jsonObj),
						};
						const puzzleScene = new PuzzleScene(puzzleConfig);
						StateManager.pushSync(this.mainMenuScene!);
						StateManager.pushSync(puzzleScene);
					} else {
						throw new Error("Failed to parse replay JSON");
					}
				} catch (e) {
					console.error("[Game] Deep link error:", e);
					this.showMainMenu();
				}
			} else if (hash.startsWith("#cartridge=")) {
				console.log("[Game] Intercepted deep link for cartridge (GameType or GameSequence).");
				try {
					const b64 = hash.replace("#cartridge=", "");
					const jsonObj = BobNet.fromBase64GZippedGSON(b64);
					if (jsonObj) {
						// Auto-detect: GameSequence has `gameTypes` array; GameType has `pieceTypes`/`blockTypes`
						if (Array.isArray(jsonObj.gameTypes)) {
							const seq = new GameSequence();
							Object.assign(seq, jsonObj);
							const firstGame = seq.gameTypes[0] ?? new GameType();
							const puzzleConfig: PuzzleSceneConfig = {
								name: "puzzle-cartridge",
								app: this.app,
								camera: this._camera,
								gameType: firstGame,
								gameMode: firstGame.gameMode as any,
								startLevel: 1,
							};
							const puzzleScene = new PuzzleScene(puzzleConfig);
							StateManager.pushSync(this.mainMenuScene!);
							StateManager.pushSync(puzzleScene);
						} else {
							const gameType = new GameType();
							Object.assign(gameType, jsonObj);
							const puzzleConfig: PuzzleSceneConfig = {
								name: "puzzle-cartridge",
								app: this.app,
								camera: this._camera,
								gameType,
								gameMode: gameType.gameMode as any,
								startLevel: 1,
							};
							const puzzleScene = new PuzzleScene(puzzleConfig);
							StateManager.pushSync(this.mainMenuScene!);
							StateManager.pushSync(puzzleScene);
						}
					} else {
						throw new Error("Failed to parse cartridge JSON");
					}
				} catch (e) {
					console.error("[Game] Cartridge deep link error:", e);
					this.showMainMenu();
				}
			} else if (hash === "#puzzle") {
				// Deep link: boot straight into a playable puzzle game (default rules).
				// WHY: Lets QA and users share a direct URL to the puzzle game without
				// walking the dashboard menu (also the visual-QA entry point).
				console.log("[Game] Deep link: loading PuzzleScene directly (default rules)");
				try {
					const gameType = new GameType();
					// gameMode must be a real GameMode ('marathon'|'sprint'|'ultra').
					// gameType.gameMode is a GamePlayMode (and undefined for a bare
					// new GameType()), which hung PuzzleScene - use the default 'marathon'.
					const puzzleConfig: PuzzleSceneConfig = {
						name: "puzzle-deeplink",
						app: this.app,
						camera: this._camera,
						gameType,
						gameMode: "marathon",
						startLevel: 1,
					};
					// Match MainMenuScene.startGame's proven render path: dashboard base +
					// SceneTransition.pushWithFade(PuzzleScene). Raw StateManager.push did not
					// run the fade/layer setup and left the world scene visible on top.
					await StateManager.push(this.mainMenuScene!);
					await SceneTransition.pushWithFade(this.app, new PuzzleScene(puzzleConfig));
				} catch (e) {
					console.error("[Game] #puzzle deep link error:", e);
					this.showMainMenu();
				}
			} else if (hash === "#editor") {
				// Deep link: boot straight into the Custom Game Rule Editor.
				console.log("[Game] Deep link: loading CustomGameEditorScene directly");
				try {
					const { CustomGameEditorScene } = await import("./scenes/CustomGameEditorScene");
					await StateManager.push(this.mainMenuScene!);
					await SceneTransition.pushWithFade(this.app, new CustomGameEditorScene({
						name: "custom-editor",
						app: this.app,
						camera: this._camera,
					}));
				} catch (e) {
					console.error("[Game] #editor deep link error:", e);
					this.showMainMenu();
				}
			} else if (hash === "#widgets") {
				// Deep link: live GWEN/TWL widget toolkit showcase (visual QA + demo).
				console.log("[Game] Deep link: loading WidgetGalleryScene directly");
				try {
					const { WidgetGalleryScene } = await import("./scenes/WidgetGalleryScene");
					await StateManager.push(this.mainMenuScene!);
					await SceneTransition.pushWithFade(this.app, new WidgetGalleryScene({
						name: "widget-gallery",
						app: this.app,
						camera: this._camera,
					}));
				} catch (e) {
					console.error("[Game] #widgets deep link error:", e);
					this.showMainMenu();
				}
			} else if (hash === "#world") {
				console.log("[Game] Deep link: loading WorldScene directly (with Dashboard base scene)");
				const { WorldScene } = await import("./scenes/WorldScene");
				const worldScene = new WorldScene({
					name: "world",
					app: this.app,
					camera: this._camera,
				});
				if (this.mainMenuScene) {
					await StateManager.push(this.mainMenuScene);
				}
				await StateManager.push(worldScene);
			} else if (hash === "#menu") {
				this.showMainMenu();
			} else {
				// Default: seed the Consolidated Omni-Engine Dashboard at the base of
				// the scene stack, then push WorldScene on top so "Quit to Menu" /
				// "☰ Omni-Dashboard" transitions cleanly without emptying StateManager.
				console.log("[Game] Default: loading WorldScene over Consolidated Dashboard");
				const { WorldScene } = await import("./scenes/WorldScene");
				const worldScene = new WorldScene({
					name: "world",
					app: this.app,
					camera: this._camera,
				});
				if (this.mainMenuScene) {
					await StateManager.push(this.mainMenuScene);
				}
				await StateManager.push(worldScene);
			}
		}

		this.isRunning = true;
		console.log("Game initialized");
	}

	private async createMainMenuScene(): Promise<void> {
		if (this.mainMenuScene !== null) {
			return;
		}
		// Note: `Scene.onEnter()` invokes `await this.create()` automatically when
		// `StateManager.push()` activates the scene; avoiding an eager `create()`
		// here prevents duplicate child containers and double particle loops.
		this.mainMenuScene = new MainMenuScene({
			name: "main-menu",
			app: this.app,
			camera: this._camera,
		});
	}

	private splashShown = false;

	private showMainMenu(): void {
		if (this.mainMenuScene) {
			StateManager.push(this.mainMenuScene);
			this.isPaused = false;
			this.emit("game:resume");

			// Show splash screen only on first load
			if (!this.splashShown) {
				this.splashShown = true;
				import("./scenes/SplashScene").then(({ SplashScene }) => {
					const splash = new SplashScene({
						name: "splash",
						app: this.app,
						camera: this._camera,
					});
					splash.create().then(() => StateManager.push(splash));
				});

				// Auto-login if enabled
				this.tryAutoLogin();
			}
		}
	}

	private autoLoggedIn = false;

	private tryAutoLogin(): void {
		if (this.autoLoggedIn) return;
		const settings = new GlobalSettings();
		if (!settings.get("autoLogin") || !settings.get("username")) return;

		const username = String(settings.get("username"));
		console.log(`Auto-login as ${username}...`);

		import("./scenes/LoginScene").then(({ LoginScene }) => {
			const login = new LoginScene({
				name: "login-auto",
				app: this.app,
				camera: this._camera,
				onLogin: (name, socket) => {
					console.log(`Auto-logged in as ${name}`);
					this.autoLoggedIn = true;
					// Keep socket alive for online features
					(this as any)._onlineSocket = socket;
				},
			});
			login.create().then(() => {
				// Auto-submit the login form
				setTimeout(() => {
					(login as any).attemptLogin?.();
				}, 2000);
			});
		});
	}

	start(): void {
		// Always start the ticker — init() may have already set isRunning=true
		// but the ticker was stopped during init and needs to be explicitly started.
		console.log("Game starting...");
		this.isRunning = true;
		this.app.ticker.start();
	}

	stop(): void {
		if (!this.isRunning) return;
		console.log("Game stopping...");
		this.isRunning = false;
		this.app.ticker.stop();
	}

	pause(): void {
		if (this.isPaused) return;
		this.isPaused = true;
		this.emit("game:pause");
	}

	resume(): void {
		if (!this.isPaused) return;
		this.isPaused = false;
		this.emit("game:resume");
	}

	private update(ticker: Ticker): void {
		if (this.isPaused) return;
		const dt = ticker.deltaMS / 1000;

		// Track total play time for achievements in whole-second batches
		this.playTimeAccumulator += dt;
		if (this.playTimeAccumulator >= 1) {
			const wholeSeconds = Math.floor(this.playTimeAccumulator);
			this.playTimeAccumulator -= wholeSeconds;
			AchievementManager.incrementStat("totalPlayTimeSeconds", wholeSeconds);
		}

		// Update toast notifications
		ToastManager.update(dt);

		// Update shaders
		if (this.crtFilter) {
			if (this.crtFilter.resources?.uTime)
				(this.crtFilter.resources.uTime as any).value += dt;
		}

		InputManager.update();
		StateManager.update(dt);

		this._camera.update(ticker.deltaMS);

		// Debug console
		this.debugConsole.update(ticker.deltaMS);
		if ((InputManager as any).isKeyPressed("Backquote")) {
			this.debugConsole.toggle();
		}
		if (this.debugConsole.isVisible()) {
			this.debugConsole.updateStats({
				scene: "active",
			});
		}

		// Performance monitor (F3 toggle)
		if ((InputManager as any).isKeyPressed("F3")) {
			this.perfMonitor?.toggle();
		}
		this.perfMonitor?.update(ticker.deltaMS / 60);
	}

	resize(width: number, height: number): void {
		this.app.renderer.resize(width, height);
		this._camera.resize(width, height);
		StateManager.resize(width, height);
		this.debugConsole.resize(width);
	}

	get width(): number {
		return this.app.screen.width;
	}

	get height(): number {
		return this.app.screen.height;
	}

	get stage(): Container {
		return this.app.stage;
	}

	get camera(): Camera {
		return this._camera;
	}

	get world(): Container {
		return this.worldContainer;
	}

	get pixi(): Application {
		return this.app;
	}
}
