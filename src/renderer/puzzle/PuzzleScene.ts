// @ts-nocheck
import { Scene, SceneConfig } from '../state/Scene';
import { StateManager } from '../state/StateManager';
import { InputManager, Key } from '../input/InputManager';
import { AudioManager } from '../audio/AudioManager';
import { PuzzleGame, GameState, MovementType, networkManager } from './index';
import { PuzzleRenderer } from './PuzzleRenderer';
import { GameType } from './index';
import { GameOverScene, GameStats } from '../scenes/GameOverScene';
import { PauseOverlay } from '../scenes/PauseOverlay';
import { TouchControls } from '../ui/TouchControls';
import { UISurface } from '../../shared/UISurface';
import { SafeHTML } from '../ui/SafeHTML';
import { ReplayRecorder, ReplayPlayer, GhostRacePlayer } from '../../shared/puzzle/Replay';
import { SharedGridRing, GridRingReader } from '../engine/network/SharedArrayBufferRing';
import { BobNet } from './BobNet';
import { GameMode } from '../data/HighScoreManager';
import { AchievementManager } from '../data/AchievementManager';
import { getAchievementIdentity, getPlayerDisplayName } from '../data/AchievementIdentity';
import { SERVER_URL } from '../../shared/Config';
import { todayDateStr, recordDailyPlay, getDailyStreak, getDailyDaysPlayed, getDailyPersonalBest } from '../../shared/DailyChallenge';
import { OverdriveBattle, OverdriveBattleConfig } from '../engine/puzzle/OverdriveBattle';
import { Text, TextStyle, Container, Graphics } from 'pixi.js';

export interface PuzzleSceneConfig extends SceneConfig {
  gameType?: GameType;
  gameMode?: GameMode;
  startLevel?: number;
  seed?: number;
  multiplayer?: boolean;
  isSpectator?: boolean;
  replayData?: string;
  /** Arcade cabinet context (IDEAS.md #2) — enables Gold wagers and high-score plaques. */
  arcadeCabinet?: {
    name: string;
    wagerGold: number;
    region: string;
  };
  /** Overdrive battle config (IDEAS.md #3) — enables puzzle-combat hybrid mode. */
  overdriveBattle?: Partial<OverdriveBattleConfig>;
  /** Ghost replay data (IDEAS.md #9) — JSON string for Sprint ghost racing. */
  ghostReplayData?: string;
  /** Daily Challenge — submit the final score to the date-keyed daily leaderboard. */
  dailyChallenge?: boolean;
}

export interface PuzzleKeyBindings {
  left: Key | string;
  right: Key | string;
  down: Key | string;
  hardDrop: Key | string;
  rotateCW: Key | string;
  rotateCCW: Key | string;
  rotate180: Key | string;
  hold: Key | string;
  pause: Key | string;
  restart: Key | string;
}

const DEFAULT_BINDINGS: PuzzleKeyBindings = {
  left: Key.Left,
  right: Key.Right,
  down: Key.Down,
  hardDrop: Key.Space,
  rotateCW: Key.Up,
  rotateCCW: Key.Z,
  rotate180: Key.A,
  hold: Key.C,
  pause: Key.Escape,
  restart: Key.R,
};

export class PuzzleScene extends Scene<PuzzleSceneConfig> {
  private game: PuzzleGame;
  private renderer: PuzzleRenderer;
  private bindings: PuzzleKeyBindings;
  private pauseOverlay: PauseOverlay | null = null;
  private touchControls: TouchControls | null = null;

  private opponentGame: PuzzleGame | null = null;
  private opponentRenderer: PuzzleRenderer | null = null;

  private gameType: GameType;
  private gameMode: GameMode;
  private startLevel: number;
  private seed?: number;

  private soundsLoaded: boolean = false;
  private gameTime: number = 0;
  private frameCount: number = 0;

  private chatContainer: HTMLElement | null = null;
  private chatInputActive: boolean = false;
  private helpOverlay: HTMLElement | null = null;
  private spectatorBanner: Text | null = null;
  private spectatorStatsContainer: Container | null = null;
  private p1NameText: Text | null = null;
  private p2NameText: Text | null = null;

  private knownOpponents: Map<string, PuzzleGame> = new Map();
  private knownPlayers: Map<string, { name: string, elo: number }> = new Map();

  private isReplayMode: boolean = false;
  private replayPlayer: ReplayPlayer | null = null;
  private replayRecorder: ReplayRecorder = new ReplayRecorder();
  /** Arcade cabinet context (IDEAS.md #2) — enables Gold wagers and high-score plaques. */
  private arcadeCabinet: PuzzleSceneConfig['arcadeCabinet'] = null;
  /** Daily Challenge — flag to submit the score to the date-keyed daily leaderboard. */
  private dailyChallenge = false;
  /** Overdrive battle bridge (IDEAS.md #3) — converts puzzle clears to boss damage. */
  private overdriveBattle: OverdriveBattle | null = null;
  /** Ghost race player (IDEAS.md #9) — race against a replay ghost in Sprint mode. */
  private ghostRace: GhostRacePlayer | null = null;
  /** Shared grid ring (IDEAS.md #6) — zero-copy opponent board rendering. */
  private gridRing: SharedGridRing | null = null;
  private gridRingReader: GridRingReader | null = null;
  /** Ring render stats for HUD/debug (IDEAS.md #6). */
  private gridRingStats: { totalSlots: number; dirtySlots: number; isShared: boolean } | null = null;
  /** Ring opponent mini-board render surface (IDEAS.md #6) — one Graphics per dirty slot. */
  private ringBoardsContainer: Container | null = null;
  private ringBoardGraphics: Map<number, Graphics> = new Map();
  /** Ghost race HUD (IDEAS.md #9) — progress bars + win/lose banner (was console-only). */
  private ghostHudContainer: Container | null = null;
  private ghostResultBanner: Text | null = null;

  constructor(config: PuzzleSceneConfig, bindings?: Partial<PuzzleKeyBindings>) {
    super(config);
    this.gameType = config.gameType ?? new GameType();
    this.gameMode = config.gameMode ?? 'marathon';
    this.startLevel = config.startLevel ?? 1;
    this.seed = config.seed;
    this.bindings = { ...DEFAULT_BINDINGS, ...bindings };
    this.arcadeCabinet = config.arcadeCabinet ?? null;
    this.dailyChallenge = config.dailyChallenge ?? false;
    if (config.overdriveBattle) {
      this.overdriveBattle = new OverdriveBattle(config.overdriveBattle);
    }
    // Ghost race (IDEAS.md #9) — Sprint mode loads a ghost replay for side-by-side racing
    if (this.gameMode === 'sprint' && config.ghostReplayData) {
      this.ghostRace = new GhostRacePlayer();
      if (this.ghostRace.load(config.ghostReplayData)) {
        console.log('[GhostRace] Loaded ghost:', this.ghostRace.getGhostName(), 'target:', this.ghostRace.getGhostTargetLines(), 'lines');
      } else {
        this.ghostRace = null;
      }
    }
    // Shared grid ring (IDEAS.md #6) — initialize for multiplayer opponent rendering
    if (this.gameMode === 'multiplayer' || this.gameMode === 'online') {
      this.gridRing = new SharedGridRing();
      this.gridRingReader = new GridRingReader(this.gridRing);
    }

    this.game = new PuzzleGame(this, this.seed ?? Date.now());
    this.game.currentGameType = this.gameType;

    if (this.config.replayData) {
        this.isReplayMode = true;
        this.replayPlayer = new ReplayPlayer();
        const data = this.replayPlayer.loadJSON(this.config.replayData);
        if (data && data.seed) {
            this.seed = data.seed;
            this.game = new PuzzleGame(this, this.seed);
            this.game.currentGameType = this.gameType;
            console.log(`[Replay] Loaded replay for ${data.playerName} with seed ${data.seed}`);
        }
    }

    this.renderer = new PuzzleRenderer({
      cellSize: 32,
      gridOffsetX: 0,
      gridOffsetY: 50,
    });

    if (config.multiplayer) {
      this.opponentGame = new PuzzleGame(this, 0);
      this.opponentGame.currentGameType = this.gameType;
      this.opponentRenderer = new PuzzleRenderer({
        cellSize: 20,
        gridOffsetX: 0,
        gridOffsetY: 50,
        isOpponent: true
      });
    }
  }

  public async create(): Promise<void> {
    this.renderer.attachGame(this.game);
    this.container.addChild(this.renderer.container);

    if (this.opponentGame && this.opponentRenderer) {
      this.opponentRenderer.attachGame(this.opponentGame);
      this.container.addChild(this.opponentRenderer.container);
    }

    // Ring opponent mini-board surface (IDEAS.md #6) — created lazily only in
    // multiplayer so single-player scenes never allocate the container.
    if (this.gridRingReader) {
      this.ringBoardsContainer = new Container();
      this.container.addChild(this.ringBoardsContainer);
    }

    // Ghost race HUD (IDEAS.md #9) — only in Sprint with a loaded ghost.
    if (this.ghostRace) {
      this.ghostHudContainer = new Container();
      this.container.addChild(this.ghostHudContainer);
    }

    this.centerRenderer();
    this.createPauseOverlay();
    
    // Auto-enable touch controls via UISurface (hardware touch, mobile surface,
    // or the Settings "Mobile Touch HUD Override" — one source of truth).
    if (UISurface.supports('touch')) {
        this.touchControls = new TouchControls(this.width, this.height);
        this.container.addChild(this.touchControls);
    }

    this.loadSounds();
    this.setupGameEvents();

    if (this.config.multiplayer) {
      networkManager.connect(SERVER_URL);
      networkManager.setGame(this.game);
      this.setupNetworkHandlers();
      this.createChatUI();
      this.loadAchievementSnapshot();
      this.autoMatchmake();
    }

    this.createHelpOverlay();
    
    if (this.config.isSpectator) {
        this.createSpectatorBanner();
        this.createSpectatorStats();
    } else if (this.isReplayMode) {
        this.createReplayBanner();
    }

    this.game.initGame();
    this.game.start();
  }

  private createSpectatorStats(): void {
      this.spectatorStatsContainer = new Container();
      this.container.addChild(this.spectatorStatsContainer);

      const style = new TextStyle({ fill: '#ffffff', fontSize: 18, fontWeight: 'bold' });
      
      this.p1NameText = new Text({ text: 'Player 1: Loading...', style });
      this.p2NameText = new Text({ text: 'Player 2: Loading...', style });

      this.p1NameText.position.set(200, 100);
      this.p2NameText.position.set(this.width - 400, 100);

      this.spectatorStatsContainer.addChild(this.p1NameText, this.p2NameText);
  }

  private createSpectatorBanner(): void {
    const style = new TextStyle({
        fontFamily: 'Arial Black, Arial, sans-serif',
        fontSize: 32,
        fontWeight: 'bold',
        fill: 0xff0000,
        stroke: { color: 0x000000, width: 4 },
        letterSpacing: 4,
    });
    this.spectatorBanner = new Text({ text: 'SPECTATOR MODE', style });
    this.spectatorBanner.anchor.set(0.5);
    this.spectatorBanner.position.set(this.width / 2, 50);
    this.container.addChild(this.spectatorBanner);
  }

  private createReplayBanner(): void {
    const style = new TextStyle({
        fontFamily: 'Arial Black, Arial, sans-serif',
        fontSize: 32,
        fontWeight: 'bold',
        fill: 0xffaa00,
        stroke: { color: 0x000000, width: 4 },
        letterSpacing: 4,
    });
    const banner = new Text({ text: 'REPLAY MODE', style });
    banner.anchor.set(0.5);
    banner.position.set(this.width / 2, 50);
    this.container.addChild(banner);
  }

  /**
   * Auto-matchmaking: try to join an existing puzzle room, or create one.
   * Runs once when the network connects. Uses room_list to find open rooms
   * with fewer than 2 players; creates a new room if none are available.
   */
  private autoMatchmake(): void {
    let matched = false;

    // Listen for room list to find an open room
    const onRoomList = (rooms: any[]) => {
      if (matched) return;
      const openRoom = rooms.find((r: any) =>
        r.playerCount !== undefined && r.playerCount < 2 && !r.password);
      if (openRoom) {
        matched = true;
        networkManager.joinRoom(openRoom.id ?? openRoom.roomID);
        console.log('[PuzzleScene] Joined room:', openRoom.name ?? openRoom.id);
      } else {
        matched = true;
        const roomName = `Puzzle ${Math.floor(Math.random() * 10000)}`;
        networkManager.createRoom(roomName, {
          gameType: this.gameType ?? 'PUZZLE',
          maxPlayers: 2,
        });
        console.log('[PuzzleScene] Created room:', roomName);
      }
    };

    networkManager.on('room_list', onRoomList);
    // Request room list once connected
    if (networkManager.connected) {
      networkManager.listRooms();
    } else {
      networkManager.on('connected', () => networkManager.listRooms());
    }
  }

  private setupNetworkHandlers(): void {
    networkManager.on('connected', () => {
        this.loadAchievementSnapshot();
    });

    networkManager.on('joinedRoom', (room: any) => {
        if (room.playerData) {
            for (const [id, data] of Object.entries(room.playerData)) {
                this.knownPlayers.set(id, data as any);
            }
            this.updateSpectatorNames();
        }
    });

    networkManager.on('roomUpdated', (data: any) => {
        if (data.playerData) {
            for (const [id, dataObj] of Object.entries(data.playerData)) {
                this.knownPlayers.set(id, dataObj as any);
            }
            this.updateSpectatorNames();
        }
    });

    networkManager.on('opponentFrame', (data: any) => {
      const { id, state } = data;
      
      if (this.config.isSpectator) {
          if (!this.knownOpponents.has(id)) {
              if (this.knownOpponents.size === 0) {
                  this.knownOpponents.set(id, this.game);
              } else if (this.knownOpponents.size === 1 && this.opponentGame) {
                  this.knownOpponents.set(id, this.opponentGame);
              }
              this.updateSpectatorNames();
          }
          const targetGame = this.knownOpponents.get(id);
          if (targetGame) targetGame.applyState(state);
      } else {
          if (this.opponentGame) {
              this.opponentGame.applyState(state);
          }
      }

      // IDEAS.md #6 — write opponent grid state into the shared ring for
      // zero-copy multi-opponent rendering (100-player rooms collapse to 1-2 draw calls).
      if (this.gridRing && state?.grid) {
          try {
              const flat = this.flattenGridState(state.grid);
              if (flat) {
                  const slot = this.getOpponentSlot(id);
                  if (slot >= 0) this.gridRing.writeGrid(slot, flat, state.name);
              }
          } catch (e) {
              // Non-fatal: ring is an optimization, not a correctness path.
              console.warn('[PuzzleScene] Grid ring write failed:', e);
          }
      }
    });
  }

  /**
   * Flatten a 2D grid state into a Uint8Array for the shared ring.
   * Grid state is (Block|null)[][] — we encode each cell as 1 (filled) or 0 (empty).
   * Returns null if the grid structure is unexpected.
   */
  private flattenGridState(grid: any): Uint8Array | null {
      if (!Array.isArray(grid)) return null;
      const height = grid.length;
      const width = height > 0 && Array.isArray(grid[0]) ? grid[0].length : 0;
      if (width === 0 || height === 0) return null;
      const flat = new Uint8Array(width * height);
      for (let y = 0; y < height; y++) {
          const row = grid[y];
          if (!Array.isArray(row)) continue;
          for (let x = 0; x < width && x < flat.length; x++) {
              flat[y * width + x] = row[x] != null ? 1 : 0;
          }
      }
      return flat;
  }

  /** Get the ring slot index for an opponent ID (0-based, -1 if unknown). */
  private getOpponentSlot(id: string): number {
      if (!this.knownOpponents.has(id)) {
          // Auto-assign next slot for unknown opponents
          const idx = this.knownOpponents.size;
          if (idx < (this.gridRing?.getSlots().length ?? 0)) {
              return idx;
          }
          return -1;
      }
      let idx = 0;
      for (const key of this.knownOpponents.keys()) {
          if (key === id) return idx;
          idx++;
      }
      return -1;
  }

  private updateSpectatorNames(): void {
      if (!this.config.isSpectator) return;
      
      let index = 0;
      for (const [id, game] of this.knownOpponents) {
          const data = this.knownPlayers.get(id);
          const nameStr = data ? `${data.name} [${data.elo}]` : 'Unknown';
          if (index === 0 && this.p1NameText) this.p1NameText.text = `Player 1: ${nameStr}`;
          if (index === 1 && this.p2NameText) this.p2NameText.text = `Player 2: ${nameStr}`;
          index++;
      }
  }

  private createPauseOverlay(): void {
    this.pauseOverlay = new PauseOverlay({
      width: this.width,
      height: this.height,
      onResume: () => this.resumeGame(),
      onRestart: () => this.restartFromPause(),
      onAchievements: () => this.openAchievementsFromPause(),
      onQuit: () => this.quitToMenu(),
    });
    this.container.addChild(this.pauseOverlay.container);
  }

  private createHelpOverlay(): void {
    this.helpOverlay = document.createElement('div');
    this.helpOverlay.style.position = 'absolute';
    this.helpOverlay.style.right = '20px';
    this.helpOverlay.style.top = '20px';
    this.helpOverlay.style.background = 'rgba(0,0,0,0.8)';
    this.helpOverlay.style.color = '#fff';
    this.helpOverlay.style.padding = '15px';
    this.helpOverlay.style.borderRadius = '8px';
    this.helpOverlay.style.border = '1px solid #4a6a8a';
    this.helpOverlay.style.fontFamily = 'monospace';
    this.helpOverlay.style.display = 'none';
    this.helpOverlay.style.zIndex = '1000';
    
    SafeHTML.set(this.helpOverlay, `
      <h3 style="margin-top:0; color:#ffcc00;">Controls</h3>
      <p><b>Left/Right:</b> Move Piece</p>
      <p><b>Down:</b> Soft Drop</p>
      <p><b>Space:</b> Hard Drop</p>
      <p><b>Up/X:</b> Rotate CW</p>
      <p><b>Z:</b> Rotate CCW</p>
      <p><b>C:</b> Hold Piece</p>
      <p><b>ESC:</b> Pause Game</p>
      <p><b>R:</b> Restart</p>
      ${this.config.multiplayer ? '<p><b>T:</b> Chat</p>' : ''}
      <hr style="border-color:#4a6a8a; margin:10px 0;">
      <p style="color:#888; margin-bottom:0;">Press F1 to close</p>
    `);
    
    document.body.appendChild(this.helpOverlay);
  }

  private toggleHelpOverlay(): void {
    if (!this.helpOverlay) return;
    if (this.helpOverlay.style.display === 'none') {
      this.helpOverlay.style.display = 'block';
    } else {
      this.helpOverlay.style.display = 'none';
    }
  }

  private centerRenderer(): void {
    if (this.opponentRenderer) {
      const pBounds = this.renderer.getGridBounds();
      const oBounds = this.opponentRenderer.getGridBounds();
      
      const totalWidth = pBounds.width + oBounds.width + 100;
      const startX = (this.width - totalWidth) / 2;
      
      this.renderer.setPosition(startX, 0);
      this.opponentRenderer.setPosition(startX + pBounds.width + 100, 100);
    } else {
      const bounds = this.renderer.getGridBounds();
      const totalWidth = bounds.width + 400;
      const offsetX = (this.width - totalWidth) / 2;
      this.renderer.setPosition(offsetX, 0);
    }
  }

  private loadSounds(): void {
    const sounds = [
      { name: 'puzzle_move', src: 'audio/sfx/move.wav' },
      { name: 'puzzle_rotate', src: 'audio/sfx/rotate.wav' },
      { name: 'puzzle_drop', src: 'audio/sfx/drop.wav' },
      { name: 'puzzle_lock', src: 'audio/sfx/lock.wav' },
      { name: 'puzzle_clear', src: 'audio/sfx/clear.wav' },
      { name: 'puzzle_tetris', src: 'audio/sfx/tetris.wav' },
      { name: 'puzzle_hold', src: 'audio/sfx/hold.wav' },
      { name: 'puzzle_levelup', src: 'audio/sfx/levelup.wav' },
      { name: 'puzzle_gameover', src: 'audio/sfx/gameover.wav' },
    ];

    for (const sound of sounds) {
      try {
        AudioManager.load(sound.name, sound.src);
      } catch {
        // Intentionally empty
      }
    }
    this.soundsLoaded = true;
  }

  private setupGameEvents(): void {
    this.game.on('pieceMoved', (_piece, movement) => {
      if (movement === MovementType.LEFT || movement === MovementType.RIGHT) {
        this.playSound('puzzle_move');
      } else if (
        movement === MovementType.ROTATE_CLOCKWISE ||
        movement === MovementType.ROTATE_COUNTERCLOCKWISE ||
        movement === MovementType.ROTATE_180
      ) {
        this.playSound('puzzle_rotate');
      } else if (movement === MovementType.HARD_DROP) {
        this.playSound('puzzle_drop');
        this.renderer.shake(3);
        InputManager.vibrate(0, 100, 0.5, 0.5);
        AchievementManager.incrementStat('totalHardDrops');
      } else if (movement === MovementType.HOLD) {
        this.playSound('puzzle_hold');
      }
    });

    this.game.on('pieceLocked', () => {
      this.playSound('puzzle_lock');
    });

    this.game.on('linesCleared', (lines: number[], chain: number, combo: number) => {
      const lineCount = lines.length;
      let popupText = '';
      let popupColor = 0xffffff;
      let scale = 1.0;

      // Overdrive battle bridge (IDEAS.md #3) — convert clears to boss damage.
      // Wrapped in try/catch so a bridge failure never breaks core puzzle gameplay.
      if (this.overdriveBattle) {
        try {
          const garbage = this.overdriveBattle.processLineClear(lineCount, this.game.lastTSpin >= 1);
          if (garbage > 0) {
            console.log(`[Overdrive] Sent ${garbage} garbage rows to boss (HP: ${this.overdriveBattle.bossHP})`);
          }
          if (this.overdriveBattle.spellCharge >= 1.0) {
            console.log('[Overdrive] Spell charged! Press S to cast.');
          }
        } catch (err) {
          console.error('[Overdrive] Bridge error (non-fatal):', err);
        }
      }

      // Achievement tracking
      AchievementManager.incrementStat('totalLinesCleared', lineCount);
      AchievementManager.setStatMax('maxCombo', combo);
      if (lineCount >= 4) {
          AchievementManager.incrementStat('tetrisClears');
      }

      // T-spin display
      if (this.game.lastTSpin >= 1) {
          const tspinLabel = this.game.lastTSpin >= 2 ? 'T-SPIN' : 'T-SPIN MINI';
          popupText = tspinLabel + ' ' + popupText;
          popupColor = this.game.lastTSpin >= 2 ? 0xffff00 : 0xaaffaa;
          scale += 0.3;
          this.playSound('puzzle_tetris');
      }

      if (lineCount === 1) {
          popupText = 'SINGLE';
          popupColor = 0x88ccff;
      } else if (lineCount === 2) {
          popupText = 'DOUBLE!';
          popupColor = 0x44ff44;
          scale = 1.1;
      } else if (lineCount === 3) {
          popupText = 'TRIPLE!!';
          popupColor = 0xffaa00;
          scale = 1.3;
      } else if (lineCount >= 4) {
          popupText = 'TETRIS!!!';
          popupColor = 0xff00ff;
          scale = 1.6;
          this.playSound('puzzle_tetris');
      }

      if (combo > 1) {
          popupText += `\n${combo} COMBO!`;
          scale += 0.2;
      }

      if (lineCount < 4) {
          this.playSound('puzzle_clear');
      }

      if (popupText) {
          this.renderer.spawnPopup(popupText, popupColor, scale);
      }

      for (const y of lines) {
        this.renderer.spawnLineClearParticles(y - 5, popupColor);
      }
    });

    this.game.on('levelUp', () => {
      this.playSound('puzzle_levelup');
    });

    this.game.on('garbageSent', (amount: number) => {
    });

    this.game.on('garbageReceived', (amount: number) => {
      this.renderer.shake(amount * 2 + 5);
      InputManager.vibrate(0, 200, 0.8, 1.0); // Heavy rumble on taking garbage
    });

    this.game.on('gameOver', () => {
      this.playSound('puzzle_gameover');
      InputManager.vibrate(0, 500, 1.0, 1.0); // Massive rumble on death
      this.showGameOver();
    });

    this.game.on('win', () => {
      this.playSound('puzzle_gameover');
      this.showGameOver(true);
    });
  }

  private showGameOver(isWin: boolean = false): void {
    console.log(isWin ? 'Game Won!' : 'Game Over');
    const playerName = getPlayerDisplayName();

    // ── Arcade cabinet high-score submission (IDEAS.md #2) ──
    if (this.arcadeCabinet) {
      this.submitArcadeHighScore(playerName);
    }

    // ── Daily Challenge leaderboard submission (date-keyed bucket) ──
    if (this.dailyChallenge) {
      this.submitDailyChallengeScore(playerName);
    }

    // ── Achievement tracking on game end ──
    AchievementManager.setStatMax('highestScore', this.game.score);
    if (this.gameMode === 'sprint' && this.game.linesClearedTotal >= 40) {
        if (this.gameTime < 60) AchievementManager.setStat('sprintSub60', 1);
        if (this.gameTime < 30) AchievementManager.setStat('sprintSub30', 1);
    }
    // Track which modes have been played
    const modesKey = `_played_${this.gameMode}`;
    if (!AchievementManager.getStat(modesKey)) {
        AchievementManager.setStat(modesKey, 1);
        const marathonPlayed = AchievementManager.getStat('_played_marathon');
        const sprintPlayed = AchievementManager.getStat('_played_sprint');
        const ultraPlayed = AchievementManager.getStat('_played_ultra');
        const stackPlayed = AchievementManager.getStat('_played_stack');
        const total = (marathonPlayed ? 1 : 0) + (sprintPlayed ? 1 : 0) + (ultraPlayed ? 1 : 0) + (stackPlayed ? 1 : 0);
        AchievementManager.setStat('modesPlayed', total);
    }

    // Save replay locally
    const replayJson = this.replayRecorder.exportJSON({
        gameTypeUUID: this.gameType.uuid,
        seed: this.seed,
        playerName,
        score: this.game.score,
        lines: this.game.linesClearedTotal,
        time: this.gameTime
    });
    localStorage.setItem(`replay_${Date.now()}`, replayJson);
    console.log(`[Replay] Saved to local storage.`);

    let replayB64: string | undefined = undefined;
    try {
        replayB64 = BobNet.toBase64GZippedGSON(JSON.parse(replayJson));
    } catch (e) {
        console.error("Failed to serialize replay for upload", e);
    }

    networkManager.reportScore({
      mode: this.gameMode,
      name: playerName,
      score: this.game.score,
      lines: this.game.linesClearedTotal,
      time: this.gameTime,
      replay: replayB64
    });
    this.saveAchievementSnapshot();

    const stats: GameStats = {
      score: this.game.score,
      level: this.game.currentLevel,
      lines: this.game.linesClearedTotal,
      time: this.gameTime,
      gameType: this.gameType,
      gameMode: this.gameMode,
    };

    const gameOverScene = new GameOverScene({
      name: 'game-over',
      app: this.app,
      camera: this.camera ?? undefined,
      stats,
      isWin,
      onReplay: () => {
        StateManager.pop();
        this.restart();
      },
      onMainMenu: () => {
        StateManager.pop();
        StateManager.pop();
      },
    });

    StateManager.push(gameOverScene);
  }

  /**
   * Submit score to the Hetzner arcade cabinet high-score API (IDEAS.md #2).
   * Fire-and-forget: failures are logged but don't block the game-over flow.
   */
  private submitArcadeHighScore(playerName: string): void {
    if (!this.arcadeCabinet) return;
    const payload = {
      name: playerName,
      score: this.game.score,
      cabinet: this.arcadeCabinet.name,
      region: this.arcadeCabinet.region,
    };
    fetch(`${SERVER_URL}/arcade/highscores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then((r) => r.json())
      .then((data) => {
        console.log(`[Arcade] High score submitted for "${this.arcadeCabinet?.name}" — rank #${data.rank}`);
      })
      .catch((err) => {
        console.warn('[Arcade] High score submission failed:', err);
      });
  }

  /**
   * Submit the final score to the Hetzner Daily Challenge leaderboard (date-keyed).
   * Fire-and-forget: failures are logged but never block the game-over flow.
   */
  private submitDailyChallengeScore(playerName: string): void {
    const dateStr = todayDateStr();
    // Track the personal streak / PB locally (best-effort, client-side).
    recordDailyPlay(dateStr, this.game.score);
    // Sync the daily stats into the achievement system so streak/participation badges unlock.
    AchievementManager.setStat('dailyStreak', getDailyStreak());
    AchievementManager.setStat('dailyDaysPlayed', getDailyDaysPlayed());
    AchievementManager.setStatMax('dailyBestScore', getDailyPersonalBest());
    const payload = {
      name: playerName,
      score: this.game.score,
      lines: this.game.linesClearedTotal,
      date: dateStr,
    };
    fetch(`${SERVER_URL}/daily/highscores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then((r) => r.json())
      .then((data) => {
        console.log(`[Daily] Challenge score submitted for ${dateStr} — rank #${data.rank}`);
      })
      .catch((err) => {
        console.warn('[Daily] Challenge score submission failed:', err);
      });
  }

  private resumeGame(): void {
    this.game.resume();
    this.pauseOverlay?.hide();
  }

  private restartFromPause(): void {
    this.pauseOverlay?.hide();
    this.restart();
  }

  private async openAchievementsFromPause(): Promise<void> {
    this.pauseOverlay?.hide();
    const { AchievementsScene } = await import('../scenes/AchievementsScene');
    const achievementsScene = new AchievementsScene({
      name: 'achievements',
      app: this.app,
      camera: this.camera ?? undefined,
    });
    StateManager.push(achievementsScene);
  }

  private quitToMenu(): void {
    if (this.config.multiplayer) {
      networkManager.disconnect();
      while (StateManager.current && StateManager.current.name !== 'main-menu') {
        StateManager.popSync();
      }
    } else {
      StateManager.popSync();
    }
  }

  private loadAchievementSnapshot(): void {
    if (!networkManager.connected) return;
    const identity = getAchievementIdentity();
    networkManager.loadAchievementData(identity, (data: any) => {
      if (data?.success && data.snapshot) {
        AchievementManager.mergeSnapshot(data.snapshot);
      }
    });
  }

  private saveAchievementSnapshot(): void {
    if (!networkManager.connected) return;
    const identity = getAchievementIdentity();
    networkManager.saveAchievementData(identity, AchievementManager.exportSnapshot());
  }

  private playSound(name: string): void {
    if (this.soundsLoaded && AudioManager.isLoaded(name)) {
      AudioManager.playSound(name);
    }
  }

  public onUpdate(dt: number): void {
    if (this.pauseOverlay?.visible) {
      this.pauseOverlay.update();
      return;
    }

    if (this.game.state === GameState.PLAYING) {
      this.gameTime += dt;
      this.frameCount++;

      // Ghost race tick (IDEAS.md #9) — advance ghost alongside live gameplay
      if (this.ghostRace) {
        try {
          this.ghostRace.tick();
          if (this.ghostRace.isGhostFinished()) {
            const playerWon = this.ghostRace.hasPlayerWon(this.game.linesClearedTotal, this.game.elapsedTime ?? 0);
            console.log(`[GhostRace] Ghost finished. Player ${playerWon ? 'WON' : 'LOST'}.`);
            this.showGhostResultBanner(playerWon);
          }
        } catch (err) {
          console.error('[GhostRace] Tick error (non-fatal):', err);
        }
        this.renderGhostHud();
      }

      if (this.gameMode === 'sprint' && this.game.linesClearedTotal >= 40 && !this.game.won) {
        this.game.won = true;
      }

      if (this.gameMode === 'ultra' && this.gameTime >= 180 && !this.game.complete) {
        this.game.complete = true;
        this.game.emit('gameOver');
      }

      if (this.config.multiplayer && this.frameCount % 5 === 0) {
        networkManager.sendFrame(this.game.getState());
      }
    }

    this.processInput();
    this.game.update();
    this.renderer.update();
    this.opponentRenderer?.update();
    this.renderGridRingBoards();
  }

  /**
   * Render all dirty opponent boards from the shared ring (IDEAS.md #6).
   *
   * Each dirty slot's flattened grid (Uint8Array, 1=filled/0=empty) is drawn as a
   * mini-board via one cached Graphics per slot. Only dirty slots are redrawn this
   * frame, so a 100-player room costs ~1-2 redraws/frame instead of 100 full renders.
   *
   * Layout: mini-boards tile left-to-right along the right edge of the screen in a
   * grid of up to 2 columns, so opponents are visible without obscuring the main board.
   */
  private renderGridRingBoards(): void {
      if (!this.gridRingReader || !this.ringBoardsContainer) return;
      try {
          const boards = this.gridRingReader.getDirtyBoards();
          this.gridRingStats = this.gridRingReader.getStats();
          if (boards.length === 0) return;

          const slots = this.gridRing.getSlots();
          // Mini-board geometry: 10x20 ring slots at 4px/cell => 40x80px thumbnails.
          const cell = 4;
          const boardW = 40;
          const boardH = 80;
          const gap = 8;
          const cols = 2;
          // Anchor the thumbnail grid to the top-right corner.
          const originX = this.width - cols * (boardW + gap) - 10;
          const originY = 60;

          for (const board of boards) {
              const slot = slots[board.slot];
              if (!slot) continue;
              let g = this.ringBoardGraphics.get(board.slot);
              if (!g) {
                  g = new Graphics();
                  this.ringBoardGraphics.set(board.slot, g);
                  this.ringBoardsContainer.addChild(g);
              }
              g.clear();
              const gx = originX + (board.slot % cols) * (boardW + gap);
              const gy = originY + Math.floor(board.slot / cols) * (boardH + gap + 12);
              const w = slot.width;
              const h = slot.height;

              // Panel background + border.
              g.roundRect(gx - 2, gy - 2, boardW + 4, boardH + 4, 3);
              g.fill({ color: 0x0a0a2a, alpha: 0.85 });
              g.stroke({ color: 0x4466aa, width: 1, alpha: 0.8 });

              // Filled cells only (empty cells leave the panel background).
              for (let y = 0; y < h && y * w < board.data.length; y++) {
                  for (let x = 0; x < w; x++) {
                      if (board.data[y * w + x]) {
                          g.rect(gx + x * cell, gy + y * cell, cell - 1, cell - 1);
                          g.fill({ color: 0x44ddff, alpha: 0.9 });
                      }
                  }
              }

              // Player name label under the thumbnail.
              if (board.name) {
                  const label = new Text({
                      text: board.name,
                      style: new TextStyle({ fontFamily: 'monospace', fontSize: 8, fill: 0x8888aa }),
                  });
                  label.anchor.set(0.5, 0);
                  label.position.set(gx + boardW / 2, gy + boardH + 2);
                  this.ringBoardsContainer.addChild(label);
              }
          }
      } catch (e) {
          console.warn('[PuzzleScene] Grid ring render failed:', e);
      }
  }

  /**
   * Render the ghost race HUD (IDEAS.md #9).
   *
   * GhostRacePlayer derives progress from tick ratio (no per-frame board state), so
   * a full ghost-piece overlay isn't possible. Instead we surface the actual race
   * signal: side-by-side progress bars toward the ghost's target line count, with a
   * live AHEAD/BEHIND readout — turning a console-only race into a visible one.
   */
  private renderGhostHud(): void {
      if (!this.ghostRace || !this.ghostHudContainer) return;
      this.ghostHudContainer.removeChildren();

      const targetLines = Math.max(1, this.ghostRace.getGhostTargetLines());
      const playerLines = this.game.linesClearedTotal ?? 0;
      const ghostLines = this.ghostRace.getGhostLines();
      const playerPct = Math.min(1, playerLines / targetLines);
      const ghostPct = Math.min(1, ghostLines / targetLines);

      // Panel anchored top-right (left of ring mini-boards would overlap in MP, but
      // ghost race is Sprint-only so the top-right is free).
      const panelW = 180;
      const panelH = 74;
      const px = this.width - panelW - 12;
      const py = 12;

      const panel = new Graphics();
      panel.roundRect(px, py, panelW, panelH, 6);
      panel.fill({ color: 0x0a0a2a, alpha: 0.85 });
      panel.stroke({ color: 0x8844cc, width: 1, alpha: 0.9 });
      this.ghostHudContainer.addChild(panel);

      const title = new Text({
          text: `GHOST RACE — ${this.ghostRace.getGhostName()}`,
          style: new TextStyle({ fontFamily: 'monospace', fontSize: 10, fill: 0xbb88ff, fontWeight: 'bold' }),
      });
      title.position.set(px + 8, py + 6);
      this.ghostHudContainer.addChild(title);

      // Two progress bars (player = cyan, ghost = purple).
      const barX = px + 8;
      const barW = panelW - 16;
      const barH = 10;
      this.ghostHudContainer.addChild(this.makeHudBar(barX, py + 22, barW, barH, playerPct, 0x44ddff, `YOU ${playerLines}/${targetLines}`));
      this.ghostHudContainer.addChild(this.makeHudBar(barX, py + 44, barW, barH, ghostPct, 0xaa66ff, `GHOST ${ghostLines}/${targetLines}`));

      // Live ahead/behind indicator.
      const delta = playerLines - ghostLines;
      const leadText = new Text({
          text: delta >= 0 ? `▲ AHEAD +${delta}` : `▼ BEHIND ${delta}`,
          style: new TextStyle({ fontFamily: 'monospace', fontSize: 10, fill: delta >= 0 ? 0x44ff88 : 0xff6644, fontWeight: 'bold' }),
      });
      leadText.anchor.set(1, 0);
      leadText.position.set(px + panelW - 8, py + 6);
      this.ghostHudContainer.addChild(leadText);
  }

  /** Build a labeled progress bar Graphics for the ghost HUD. */
  private makeHudBar(x: number, y: number, w: number, h: number, pct: number, color: number, label: string): Graphics {
      const g = new Graphics();
      g.roundRect(x, y, w, h, 4);
      g.fill({ color: 0x222244, alpha: 1 });
      const fillW = Math.max(0, w * pct);
      if (fillW > 0) {
          g.roundRect(x, y, fillW, h, 4);
          g.fill({ color, alpha: 0.9 });
      }
      const t = new Text({
          text: label,
          style: new TextStyle({ fontFamily: 'monospace', fontSize: 8, fill: 0xffffff }),
      });
      t.position.set(x + 4, y + h + 1);
      g.addChild(t);
      return g;
  }

  /** Show a win/lose banner when the ghost race concludes (IDEAS.md #9). */
  private showGhostResultBanner(playerWon: boolean): void {
      if (this.ghostResultBanner || !this.ghostHudContainer) return;
      const style = new TextStyle({
          fontFamily: 'monospace',
          fontSize: 28,
          fill: playerWon ? 0x44ff88 : 0xff5544,
          fontWeight: 'bold',
          dropShadow: true,
      });
      this.ghostResultBanner = new Text({
          text: playerWon ? 'YOU BEAT THE GHOST!' : 'GHOST WINS!',
          style,
      });
      this.ghostResultBanner.anchor.set(0.5);
      this.ghostResultBanner.position.set(this.width / 2, this.height / 2 - 60);
      this.ghostHudContainer.addChild(this.ghostResultBanner);
  }

  public onResize(width: number, height: number): void {
    this.centerRenderer();
    this.pauseOverlay?.resize(width, height);
    this.touchControls?.resize(width, height);
    if (this.spectatorBanner) {
        this.spectatorBanner.position.set(width / 2, 50);
    }
    if (this.p1NameText) this.p1NameText.position.set(200, 100);
    if (this.p2NameText) this.p2NameText.position.set(width - 400, 100);
  }

  private processInput(): void {
    if (InputManager.isKeyPressed(this.bindings.pause as Key)) {
      if (this.game.state === GameState.PLAYING) {
        this.game.pause();
        this.pauseOverlay?.show();
      } else if (this.game.state === GameState.PAUSED) {
        this.resumeGame();
      }
      return;
    }

    if (InputManager.isKeyPressed(Key.F1)) {
        this.toggleHelpOverlay();
    }

    if (InputManager.isKeyPressed(Key.T) && this.config.multiplayer) {
        this.toggleChat();
        return;
    }

    if (this.chatInputActive) return;

    if (InputManager.isKeyPressed(this.bindings.restart as Key)) {
      this.restart();
      return;
    }

    if (this.game.state !== GameState.PLAYING) return;
    if (this.config.isSpectator) return;

    if (this.isReplayMode && this.replayPlayer && this.game.player) {
        // Inject recorded inputs
        const mask = this.replayPlayer.getInputMaskForTick(this.game.totalTicksPassed);
        this.game.player.setInputMask(mask);
        return;
    }

    if (this.game.player) {
        this.game.player.LEFT_HELD = InputManager.isKeyHeld(this.bindings.left as Key);
        this.game.player.RIGHT_HELD = InputManager.isKeyHeld(this.bindings.right as Key);
        this.game.player.DOWN_HELD = InputManager.isKeyHeld(this.bindings.down as Key);
        this.game.player.UP_HELD = InputManager.isKeyHeld(Key.Up);
        this.game.player.ROTATECW_HELD = InputManager.isKeyHeld(this.bindings.rotateCW as Key);
        this.game.player.ROTATECCW_HELD = InputManager.isKeyHeld(this.bindings.rotateCCW as Key);
        this.game.player.SLAM_HELD = InputManager.isKeyHeld(this.bindings.hardDrop as Key);
        this.game.player.HOLDRAISE_HELD = InputManager.isKeyHeld(this.bindings.hold as Key);

        this.replayRecorder.recordFrame(this.game.totalTicksPassed, this.game.player.getInputMask());
    }
  }

  restart(): void {
    this.gameTime = 0;
    this.game.initGame();
    this.game.start();
  }

  getGame(): PuzzleGame {
    return this.game;
  }

  getRenderer(): PuzzleRenderer {
    return this.renderer;
  }

  private createChatUI(): void {
    if (this.chatContainer) return;

    this.chatContainer = document.createElement('div');
    this.chatContainer.style.position = 'absolute';
    this.chatContainer.style.left = '10px';
    this.chatContainer.style.bottom = '10px';
    this.chatContainer.style.width = '300px';
    this.chatContainer.style.height = '200px';
    this.chatContainer.style.background = 'rgba(0,0,0,0.5)';
    this.chatContainer.style.color = 'white';
    this.chatContainer.style.display = 'flex';
    this.chatContainer.style.flexDirection = 'column';
    this.chatContainer.style.padding = '5px';
    this.chatContainer.style.borderRadius = '4px';
    this.chatContainer.style.pointerEvents = 'none';

    SafeHTML.set(this.chatContainer, `
        <div id="gameChatMessages" style="flex-grow: 1; overflow-y: auto; margin-bottom: 5px; font-family: monospace; font-size: 12px; text-shadow: 1px 1px 1px black;"></div>
        <input type="text" id="gameChatInput" placeholder="Press T to chat..." style="width: 100%; padding: 3px; background: rgba(0,0,0,0.7); color: white; border: 1px solid #444; pointer-events: auto; display: none;" />
    `);

    document.body.appendChild(this.chatContainer);

    networkManager.on('chatMessage', (data: any) => this.handleChatMessage(data));
  }

  private handleChatMessage(data: { message: string, name: string, timestamp: number }): void {
    const messagesDiv = document.getElementById('gameChatMessages');
    if (messagesDiv) {
        const msgEl = document.createElement('div');
        // Escape user-controlled name and message to prevent XSS in chat
        const escName = String(data.name || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
        const escMsg = String(data.message || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
        SafeHTML.set(msgEl, `<span style="color: #3366ff; font-weight: bold;">${escName}:</span> ${escMsg}`);
        messagesDiv.appendChild(msgEl);
        messagesDiv.scrollTop = messagesDiv.scrollHeight;
    }
  }

  private toggleChat(): void {
    const input = document.getElementById('gameChatInput') as HTMLInputElement;
    if (!input) return;

    this.chatInputActive = !this.chatInputActive;
    if (this.chatInputActive) {
        input.style.display = 'block';
        input.focus();
        InputManager.setLocked(true);
        
        input.onkeydown = (e) => {
            if (e.key === 'Enter') {
                const msg = input.value.trim();
                if (msg) {
                    const name = getPlayerDisplayName();
                    networkManager.sendChat(msg, name);
                }
                input.value = '';
                this.toggleChat();
            } else if (e.key === 'Escape') {
                this.toggleChat();
            }
            e.stopPropagation();
        };
    } else {
        input.style.display = 'none';
        input.blur();
        InputManager.setLocked(false);
    }
  }

  protected async destroy(): Promise<void> {
    this.game.removeAllListeners();
    this.renderer.destroy();
    this.pauseOverlay?.destroy();
    if (this.chatContainer) {
        this.chatContainer.remove();
        this.chatContainer = null;
    }
    if (this.helpOverlay) {
        this.helpOverlay.remove();
        this.helpOverlay = null;
    }
    if (this.config.multiplayer) {
      networkManager.setGame(null);
      networkManager.off('chatMessage');
    }
  }
}
