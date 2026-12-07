# PROJECT MEMORY (`bobsgameweb` / `okgame` — v3.0.96)

## Overview

`bobsgameweb` (`okgame`) is a high-performance TypeScript, PixiJS v8 (WebGPU/WebGL2), WebAssembly, and Electron reimplementation and expansion of the **"bob's game"** omni-engine. It unifies the 244-map / 726-door open-world RPG, customizable falling-block puzzle engine, 30-player real-time multiplayer & ELO tournament server, in-engine Creation Studio, and Generative AI synthesis into a **Hetzner Live-Only Cloud architecture** (`https://bobsgame.com` frontend + `https://ws.bobsgame.com` unified backend).

---

## Engine Porting Status (v3.0.60 → v3.0.76)

### C++ → TypeScript Port: COMPLETE
- **201 C++ header files** with classes, **275 TS engine files** across 16 subsystems.
- **All subsystems ported**: ecs, rpg, map, puzzle, entity, nd, text, network, cinematics, state, shared, audio, stadium, input, debug, eventsheet.
- **Only unported**: `UDPPeerConnection` (forward declaration in `EnginePart.h` — no implementation exists).
- **Key utility classes ported**: `BobMath` (distance/collision/random), `BobString` (starts/idx/substr parity), `StringConverterHelper` (type↔string conversion), `BobsGameStadium`, `ServerObject`, `FriendData`.

### IDEAS.md Feature Completion (v3.0.77 → v3.0.96): 9/10 Complete
- **#1 LanceDB NPC Memory**: pre-wired in server/index.js (searchMemories/storeMemory with semantic + heat/recency blending).
- **#2 Arcade Cabinets** (v3.0.77-81): WorldScene interaction → PuzzleScene launch → Hetzner /arcade/highscores API with regional plaques.
- **#3 Overdrive Battles** (v3.0.82-85): PuzzleScene/BattleScene/BossRushScene integration with T-Spin/Tetris garbage, combo scaling, spell charges, boss stagger.
- **#4 Tournament Spectator** (v3.0.86): real-time leaderboards with live match tracking.
- **#5 WebGPU Lighting** (v3.0.94): WGSL deferred point-light shader with normal maps, soft shadows, torch flicker. Graceful fallback to LightingSystem.
- **#6 SharedArrayBuffer Ring** (v3.0.95-96): zero-copy worker ring for 100-player rooms. Wired into PuzzleScene multiplayer.
- **#8 Cartridge Sharing** (v3.0.87, 91): 1-click URL sharing with security hardening (512KB encoded cap, 2MB decompression bomb guard).
- **#9 Replay Scrubber & Ghost Race** (v3.0.93, 96): frame-accurate scrubbing, takeover mode, Sprint ghost racing. Wired into PuzzleScene.
- **#10 Dashboard Search**: pre-existing in MainMenuScene.
- **#7 BQt Native Bridge**: C++ side effort (last remaining).

### Robustness Hardening (v3.0.88-v3.0.92)
- **FP bug fix**: OverdriveBattle spell charge accumulated to 0.999... never reaching 1.0. Fixed with epsilon threshold (>= 0.999).
- **148+ new tests** (OverdriveBattle 53, TournamentSpectator 53, CartridgeShare 42, SharedRing 42, ReplayScrubber 48). Batch runner: `scripts/run-tests.sh`.
- **try/catch guards** in all OverdriveBattle integration bridges (PuzzleScene, BattleScene).
- **Input validation**: TournamentSpectator (duplicate IDs, empty names, invalid winners), OverdriveBattle (NaN clamping, config safety ranges).
- **Security**: CartridgeShare size limits (512KB encoded, 2MB raw JSON decompression bomb guard).
- **Backend heartbeat**: stale connection cleanup (90s timeout, 30s sweep, socket.use() middleware).

### Test Infrastructure
- Tests run via `npx tsx` (NOT vitest) — custom assert helpers in `src/__tests__/*.test.ts`.
- Batch runner: `bash scripts/run-tests.sh` — runs all suites, reports per-suite and total counts.
- Full suite: 1,800+ tests, 0 failures across 38+ suites.

### Dependency Hardening (v3.0.69 → v3.0.73)
- `electron-builder` 25.1.0 → 26.18.0 (fix `tar` transitive vuln chain).
- npm override `tar>=7.5.24` (fix PAX header injection, symlink bypass, memory exhaustion).
- `@typescript-eslint` 6.15.0 → 8.74.0 (resolve eslint v10 peer dep conflict).
- `esbuild` 0.24.0 → 0.28.2 (resolve vite peer dep, unblock `npm audit fix`).
- `npm audit fix`: 13 → 11 vulnerabilities (0 critical, 0 high). Remaining 11 are dev-only transitive deps in `electron-builder`.

### TypeScript 5.3 Compatibility (v3.0.66, v3.0.68)
- `Uint8Array<ArrayBuffer>` not generic in TS 5.3 → plain `Uint8Array`.
- TS7022 implicit-any from self-referencing `Howl` constructor → `let howl: Howl`.
- TS2345 `Uint8Array` cast in `FFTVisualizer` → removed generic.
- Reinstalled corrupted `typescript@5.3.2` (was `5.1.0` with missing `_tsc.js`).
- Reinstalled `rolldown` (missing native binding).

### Playwright Visual Regression (v3.0.67, v3.0.74, v3.0.75)
- `playwright.config.ts` + `src/__tests__/visual/dashboard.visual.test.ts` (8 tests).
- Tests: main dashboard screenshot, health endpoint, frontend 200, deep-link routes, API endpoints, console error detection.
- Canvas tolerance: `maxDiffPixelRatio: 0.10` + `maxDiffPixels: 5000` for PixiJS dashboard (dynamic animations).
- **7/8 tests pass consistently**.

### Documentation (v3.0.68, v3.0.76)
- ROADMAP Phase 6 door sprite extraction marked complete (procedural generator is correct solution).
- HelpScene: new "⚙️ Engine Systems (C++→TypeScript Port)" section documenting all newly ported systems.

---

## Core Architectural Decisions & Patterns

### 1. Hetzner Live-Only Cloud Architecture (`v3.0.36`)
- **Zero Local Servers**:
  - Per explicit architectural policy, all local server fallbacks (`localhost:6065`, `127.0.0.1:6066`, `localhost:3001`), local daemon Start/Stop UI pills, Electron child `node` server spawning, and local dev-server scripts have been removed or archived (`scripts/archive/ai_proxy.legacy.js`, `scripts/archive/local-ops.legacy.ps1`).
  - `src/shared/Config.ts` (`SERVER_URL`), `src/renderer/editor/GenerativeAIManager.ts` (`AI_BASE_URL`), `src/renderer/engine/rpg/DemoWorld.ts`, `src/renderer/puzzle/BobNet.ts`, and `src/main/index.ts` point unconditionally to **`https://ws.bobsgame.com`** and **`https://bobsgame.com`**.
- **Unified Hetzner Cloud Backend (`server/index.js` on `https://ws.bobsgame.com`)**:
  - Deployed to `/opt/bobsgameweb/server` (`systemd` unit `bobsgameweb-server` behind nginx `ws.bobsgame.com`).
  - Serves Socket.io multiplayer rooms/matchmaking/tournaments (`pako` binary packet compression), persistent player profiles/leaderboards/maps REST APIs, AND the Creation Studio Generative AI endpoints (`/api/generate/sprite`, `/api/generate/tileset`, `/api/generate/dialogue`, `/api/chat` via dynamic `openai` SDK loading when `OPENAI_API_KEY` is configured or deterministic mock fallback otherwise) from one unified production service.
  - Emits dynamic `*.bobsgame.com` `Origin` CORS headers and `204` `OPTIONS` preflights across all HTTP endpoints (`/healthz`, `/api/status`, `/stats`, `/api/*`).
- **Safe Non-Destructive Hetzner Deployment (`scripts/deploy-with-rollback.sh`)**:
  - Uploads only `dist/renderer/index.html` + `dist/renderer/assets/` (`~19 MB`) to `/srv/www/bobsgame.com` (preserving the hydrated multi-gigabyte `maps_v2/`, `audio/`, and `lancedb/` assets on `/dev/sda1`) with automatic `/tmp/` code backup & rollback.
  - Uploads `server/` excluding `node_modules`, `profiles.json`, `leaderboards.json`, `achievement_profiles`, `characters`, `emulator_states`, and `maps`, preserving all live player progress on Hetzner.

### 2. Consolidated Single-Page UI Architecture (`v3.0.35`–`v3.0.36`)
- **Single-Page Omni-Engine Dashboard (`src/renderer/scenes/MainMenuScene.ts`)**:
  - Displays all 37 gameplay modes, RPG loadout views, Creation Studio editors, online rankings, tech demos, and live Hetzner Cloud telemetry on **one singular, consolidated, smoothly scrollable multi-column dashboard**.
  - Features a **Pinned Telemetry & Control Header** with a live `Hetzner Cloud (ws.bobsgame.com)` `/healthz` status badge, inline `[MARATHON] [SPRINT] [ULTRA]` mode pills, and quick-jump section anchors (`1–5` / `Q·E`).
  - Every card renders its title, concise inline subtitle, category accent bar, and `ⓘ` tooltip indicator wired to `Tooltip.ts`.
- **Unified Settings & Options (`src/renderer/scenes/SettingsScene.ts` & `OptionsScene.ts`)**:
  - Merges Audio Mixer, Haptic Pulse, WebGPU/WebGL2 preference, HQ2X HD Sprites, Ghost Piece, Pixel-Perfect Scaling, Mobile Touch HUD override, Auto-Login, and Player Identity onto **one two-column settings page** (`OptionsScene` extends `SettingsScene`).
- **Scene Stack Integrity (`src/renderer/Game.ts` & `WorldScene.ts`)**:
  - Default `/` and `#world` boots push `MainMenuScene` at the base of `StateManager` underneath `WorldScene`, and `WorldScene` exposes a 1-click `☰ Omni-Dashboard (Esc)` HUD button so returning from the RPG world never empties the scene stack.

### 3. Electron Desktop Shell & System Tray (`src/main/`)
- **CommonJS Output Isolation (`tsconfig.main.json` + `dist/main/package.json`)**:
  - Compiles `src/main` with `"module": "CommonJS"` directly to `dist/main/index.js` & `dist/main/preload.js` with `{"type":"commonjs"}` in `dist/main/package.json`.
- **Live Cloud Desktop Client**:
  - Loads live `https://bobsgame.com/#menu` directly and polls `https://ws.bobsgame.com/healthz` from the native System Tray with zero local background servers spawned.

### 4. Single-Source Version Governance (`VERSION.md`)
- `VERSION.md` (`v3.0.36`) is the **single source of truth** across the entire stack:
  - `vite.config.ts` reads `VERSION.md` and injects `__APP_VERSION__` into `src/shared/Config.ts` (`APP_VERSION`).
  - `src/main/index.ts` and `server/index.js` (`server/VERSION.md`) dynamically read `VERSION.md` at startup.

### 5. Entity Component System (ECS), Collision & Doors
- **ECS Core (`src/renderer/engine/ecs/`)**: Decouples `Components` from `Systems` (`RenderSystem`, `BehaviorSystem`, `PathfindingSystem`, `WeatherSystem`).
- **Hybrid 1X (`8px`) Hit Detection**: `HitDetectionSystem.ts` mirrors the v8830 Java pixel-level collision checks alongside legacy `MAP_HIT_LAYER` (`!== 0` blocked, `WALL_IDS` checked prior to `FLOOR_IDS`) and `MAP_CAMERA_BOUNDS_LAYER` (`extra`).
- **ECS Door Rendering (`WorldScene.ts` + `src/shared/doors.json`)**: Door entities resolve canonical sprite names from `doors.json`, attach `SpriteComponent` via `SpriteAtlas` or palette-matched procedural door graphics anchored at `(0, 1)`, and bind debug trigger overlays to `F2` (`debugShowHitLayer`).

### 6. Build Optimization & Submodule Ecosystem
- **Smart `copyPublicDir` (`vite.config.ts`)**: Skips re-copying the ~2.5 GB `data/` folder during `vite build` when `VITE_COPY_PUBLIC_DIR=false` or `dist/renderer/maps_v2` is already hydrated (`emptyOutDir: false`), completing production builds in ~1.15s.
- **Recursive Submodules**: `submodules/bobui` tracks `robertpelloni/bqt` (`v1.2.60`, `92bb40654b`), with nested `submodules/juce` (`JUCE 9.0.5`, `d60b7a7803`) and `submodules/ultimatepp` (`1a56dd3a4a`).
