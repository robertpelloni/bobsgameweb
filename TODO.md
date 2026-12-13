 TODO: `okgame` (`bobsgameweb`) Granular Tasks

## Completed (`v3.0.34` â€“ `v3.0.36`)
- [x] Synchronize `submodules/bobui` (`bqt`) to `v1.2.60` (`92bb40654b`) and verify nested `juce` (`9.0.5`) and `ultimatepp` (`master`) cleanliness.
- [x] Wire single-source `VERSION.md` dynamic version ingestion across `vite.config.ts`, `src/shared/Config.ts`, `src/main/index.ts`, and `server/index.js`.
- [x] Redesign `MainMenuScene.ts` into a **single consolidated scrollable dashboard page** surfacing all 37 capabilities with visible inline descriptions, `â“˜` tooltips, quick-jump section anchors (`1â€“5` / `QÂ·E`), inline `[MARATHON] [SPRINT] [ULTRA]` mode pills, and live `Hetzner Cloud (ws.bobsgame.com)` health telemetry.
- [x] Consolidate `OptionsScene.ts` into `SettingsScene.ts` so Audio, Haptics, WebGPU, HQ2X HD Sprites, Ghost Piece, Pixel-Perfect scaling, Touch HUD, Auto-Login, and Player Name live on one page with tooltips.
- [x] Fix `Game.ts` + `WorldScene.ts` scene stack so default/deep-link `WorldScene` boots over `MainMenuScene`, add a 1-click `â˜° Omni-Dashboard (Esc)` HUD button in `WorldScene`, and eliminate double `MainMenuScene.create()` invocation.
- [x] **Eliminate all local servers (`v3.0.36`)**: Remove `localhost:6065` / `127.0.0.1:6066` / `localhost:3001` fallbacks across `Config.ts`, `GenerativeAIManager.ts`, `DemoWorld.ts`, `BobNet.ts`, `MainMenuScene.ts`, `HelpScene.ts`, `src/main/index.ts`, `src/main/preload.ts`, `package.json`, and `start.bat`; archive `ai_proxy.legacy.js` and `local-ops.legacy.ps1`.
- [x] **Unify Generative AI endpoints into `server/index.js` (`v3.0.36`)**: Serve `/api/generate/sprite`, `/api/generate/tileset`, `/api/generate/dialogue`, and `/api/chat` directly from `https://ws.bobsgame.com`.
- [x] **Deploy `v3.0.36` live to Hetzner (`5.161.250.43`)**: Upgrade `deploy-with-rollback.sh`, `deploy-frontend-hetzner.sh`, `deploy-backend-vps.sh`, and `check-backend-host.sh` to preserve live player profiles and big-data assets while deploying and verifying `https://bobsgame.com` and `https://ws.bobsgame.com`.

## Completed (`v3.0.37` â€“ `v3.0.41`)
- [x] **Live type-ahead dashboard filter bar (`v3.0.37`)**: Press `/` to activate real-time keyword search across all 37 dashboard cards. Filters label/description/tooltip, relays matching cards in a compact grid, live match count, `Backspace`/`Enter`/`Escape` controls.
- [x] **`#cartridge=` deep-link sharing (`v3.0.38`)**: `Game.ts` auto-detects GameType vs GameSequence payloads and launches puzzle scene. `Share Cartridge` button in `CustomGameEditor` copies URL. Replay share crash guard added.
- [x] **Map entity collision flags (`v3.0.39`)**: Wired `nonWalkable`, `ignoreHitPlayer`, `ignoreHitEntities`, `hitLayerDisabled` into entity colliders. Player collision respects `ignoreHitPlayer`. New `isEntityCollision()` / `isPlayerEntityCollision()` helpers.
- [x] **LanceDB vector memory (`v3.0.40`)**: Connected `@lancedb/lancedb` (7,785-row `memories` table + fresh `memories_v2` fallback). NPC dialogue and chat endpoints inject relevant memories into prompts. New `GET/POST /api/memory` REST endpoints. `/healthz` reports `memoryEnabled`. Corruption recovery via auto-recreate.
- [x] **Procedural door sprite generator (`v3.0.41`)**: `DoorSpriteGenerator.ts` draws all 10 legacy door variants as 32x48 pixel-art canvas textures with Closed/Open frames and full animation sequences. Registered into `SpriteAtlas` after load. SAFETY comments on all `as unknown as` casts.

## Completed (`v3.0.42` â€“ `v3.0.43`)
- [x] **Security hardening (`v3.0.42`)**: Forced `ws@>=8.23.1` (GHSA-37g9-w4hg-h9qr pong DoS) and `engine.io@>=6.6.12` (GHSA-v775-f652-7rv6 upgrade DoS) via npm overrides. Root + server `npm audit --omit=dev` now report 0 vulnerabilities.
- [x] **XSS escaping in CustomGameEditor (`v3.0.42`)**: Applied `escapeHistoryText()` to 10 user-controlled template interpolations in `summaryPanel` and `blockConversionList`. All remaining `innerHTML` sites verified safe.
- [x] **GameSequence `#cartridge=` serialization (`v3.0.43`)**: Added `toJSON()`/`fromJSON()` to `GameSequence`, upgraded `GameSequenceEditorScene.shareSequence()` from dead `#sequence=` URL to working `#cartridge=` deep link.
- [x] **8-directional player walk animations**: Verified already fully implemented â€” `DIR_NAMES` mapping, `has8Dir` detection, walk/run/idle/turn states, smooth interpolation for 8-dir sprites, footstep audio sync.

### Completed (`v3.0.44`)
- [x] **DOM-safe rendering (`v3.0.44`)**: Created `SafeHTML` utility (`DOMParser` + `replaceChildren`, zero `innerHTML`). Eliminated all 25 `innerHTML` XSS vectors in `CustomGameEditor.ts` via `SafeHTML.set()`. Also converted 14 `forEach` â†’ `for...of` and added missing `parseInt` radix parameters.

### Completed (`v3.0.56`)
- [x] **Semantic vector search (`v3.0.56`)**: `@xenova/transformers` + `Xenova/all-MiniLM-L6-v2` (384-dim ONNX) deployed on server. `searchMemories()` uses cosine similarity (70% semantic + 20% heat + 10% recency) with keyword fallback. `storeMemory()` generates real embeddings.

## Upcoming / Actionable Backlog
- [ ] Set `OPENAI_API_KEY` in `/etc/bobsgameweb-server.env` on Hetzner to activate live GPT-4o-mini NPC dialogue (currently deterministic fallback).
- [x] **Test-suite performance (`v3.1.42`)**: was >500s wall-clock (25+ tsx cold-starts run sequentially). Added `scripts/run-tests.mjs` â€” a portable parallel runner (default concurrency 4, `CONCURRENCY=N` to override, `--filter` to subset) that runs suites concurrently, uses exit codes as the pass/fail source of truth, and parses counts format-agnostically (the old `run-tests.sh` grepped only `Results:`, so tests printing `N passed` were tallied "0 passed"). Full gate now **1865 passed / 41 suites green in ~3m22s** (~2.5Ã— faster). `nice` throttles on POSIX; Windows runs at normal priority.
- [x] **Two placeholder test files gave "0 passed, 0 failed" (false confidence)** â€” resolved `v3.1.41`: `physics-stress.test.ts` was a pure timing benchmark that could never fail; rewrote it with 9 hard physical-invariant assertions (no NaN, no Infinity, no body escaping a sanity bound, `bodyCount` stable, a dropped body settles on a floor without tunneling) + the `passed`/`failed` harness + `process.exit(1)` on failure. `shop-config.test.ts` was already an honest 3-assertion regression gate (the "0 passed" note was stale). Both now fail the build on a real regression.
- [x] ~~Refactor `MainMenuScene.ts` and `WorldScene.ts` template-literal HTML rendering paths~~ â€” verified: both use Pixi.js rendering, no DOM `innerHTML` present. Item satisfied.
- [ ] Address remaining 11 moderate npm vulnerabilities (transitive deps, no non-breaking fix). Reduced from 62 â†’ 13 â†’ 11 over the session (0 critical, 0 high). `tar` override + `electron-builder@26.18.0` + `esbuild@0.28.2` + `@typescript-eslint@8.74.0` upgrades applied.


## Completed (`v3.1.07` â€“ `v3.1.10`)
- [x] **Audio volume controls (`v3.1.07`)**: Settings overlay in pause menu â€” Master/Music/SFX volume bars (Left/Right adjust), Mute All toggle, full keyboard nav. Uses `AudioManager` clamped setters.
- [x] **Play Multiplayer Puzzle menu entry (`v3.1.08`)**: Section 4 quick-play item launching PuzzleScene in multiplayer mode with auto-matchmaking.
- [x] **Shared grid ring opponent board rendering (`v3.1.09`)**: `renderGridRingBoards()` draws real opponent mini-boards from the ring (was stats-only stub). Cached Graphics/slot, 2-column top-right thumbnails, name labels. Completes IDEAS.md #6 writeâ†’readâ†’render pipeline.
- [x] **Ghost race HUD (`v3.1.10`)**: Sprint ghost race was console-only â€” now renders progress bars (YOU vs GHOST), AHEAD/BEHIND indicator, win/lose banner. Completes IDEAS.md #9 visualization.

## Completed (`v3.0.88` â€“ `v3.0.96`)
- [x] **FP spell-charge bug fix (`v3.0.88`)**: OverdriveBattle spell charge accumulated to 0.999... never reaching 1.0 threshold. Fixed with epsilon comparison (>= 0.999) in `processLineClear()` and `castSpell()`.
- [x] **148+ new unit tests (`v3.0.88`)**: OverdriveBattle (53), TournamentSpectator (53), CartridgeShare (42), SharedArrayBufferRing (42), ReplayScrubber (48). Batch runner: `scripts/run-tests.sh`.
- [x] **Error handling (`v3.0.89`)**: try/catch guards in PuzzleScene/BattleScene OverdriveBattle bridges. TournamentSpectator input validation (duplicate IDs, empty names, invalid winners).
- [x] **Config safety (`v3.0.90`)**: OverdriveBattle clamps `linesCleared` to non-negative integers. Config validation prevents division by zero, negative HP.
- [x] **Security hardening (`v3.0.91`)**: CartridgeShare size limits (512KB encoded cap, 2MB raw JSON decompression bomb guard).
- [x] **Backend heartbeat (`v3.0.92`)**: Stale connection cleanup (90s timeout, 30s sweep, socket.use() middleware).
- [x] **ReplayScrubber & GhostRacePlayer (`v3.0.93`)**: Frame-accurate scrubbing, `takeoverFromPlayhead()` practice mode, Sprint ghost racing.
- [x] **WebGPULighting (`v3.0.94`)**: WGSL deferred point-light shader with normal maps, soft shadows, torch flicker.
- [x] **SharedArrayBufferRing (`v3.0.95`)**: Zero-copy worker ring for 100-player rooms.
- [x] **PuzzleScene integration (`v3.0.96`)**: Ghost race Sprint mode + shared grid ring multiplayer.

## Completed (`v3.1.50` â€“ `v3.1.52`) â€” UI Parity & Variation Framework
- [x] **UI Parity framework (`v3.1.50`)**: `src/shared/UIParity.ts` display-mode store (`parity`|`innovation`, persisted) + `MainMenuScene` card `tier` gating + "Display Mode â€“ Parity â‡„ Innovation" switch. 14 parity cards (competitor-matching: Play/Multiplayer/Leaderboard/Settings/Help), 29 advanced hidden by default. `UI_PARITY.md` = element-by-element parity spec + competing-product reference map + variation/UX-lab framework.
- [x] **A/B Variation harness (`v3.1.51`)**: `src/shared/UIVariants.ts` per-surface named layout variants (persisted, switchable) + dashboard gridâ‡„list layout (gridCols 3â†’1) + "Dashboard Layout â€“ Grid / List" toggle. Independent of UIParity (Parity = WHAT shows; UIVariants = HOW it lays out).
- [x] **LanceDB deploy-leak fix (`v3.1.51`â€“`v3.1.52`)**: `data/lancedb` (2.2 GB server-side AI vector DB) was shipping to the public webroot via `publicDir: 'data'` copy â†’ 772 MB deploy tars (upload timeouts) + public exposure of embeddings. New `stripServerData()` vite plugin strips it from the client bundle (dist 2.5 GBâ†’273 MB, deploy tars 39 MB). Removed stray webroot `lancedb/` (server reads its own at `/opt/bobsgameweb/data/lancedb`).

## Remaining Tasks
- [ ] **Extend UI variation harness** â€” more layout variants per element (sidebar vs tabs, compact vs detailed), A/B across more surfaces to learn the clearest layouts.
- [ ] **Parity on mobile + whitelabel** â€” apply `UIParity`/`UIVariants` gates to the wrapped/native app + branded pages (theme tokens swap per brand; element set identical).
- [x] **Relocate `data/lancedb` out of `publicDir`** â€” done v3.1.52-53 (`server-data/lancedb` + `stripServerData()` + deploy-tar exclude + `scripts/setup-lancedb.mjs` reconcile + `scripts/audit.mjs` gate).
- [x] **Refine per-surface parity baselines** â€” tighten which competitors each surface matches (game â†’ platform â†’ editor).
- [ ] **IDEAS.md #7: BQt Native Bridge** (slices 1-4 done v3.1.63-66: protocol+codec+session+Qt adapter + LIVE room smoke PASS (two clients create/join/exchange frame+garbage). native-binary join smoke PASS v3.1.67 (SChannel + raw RFC 6455 clients, 3/3). Remaining: Qt UI embed (needs Qt build)) â€” C++ side effort (TS WebSocket layer ready).
- [x] **WebGPULighting runtime integration** â€” WGSL path wired into `LightingSystem` with radial-alpha fallback (v3.0.94 + v3.1.57 preference wiring via `src/shared/GraphicsPreference.ts`). Settings "Hardware Renderer" now drives `enableWebGPULighting` and shows the live backend.
- [x] **SharedArrayBufferRing opponent rendering** â€” done v3.1.09 (`PuzzleScene.renderGridRingBoards()` + `GridRingReader`).
- [ ] Set `OPENAI_API_KEY` on Hetzner for live GPT-4o-mini NPC dialogue.
- [x] **Fix root repo git corruption** â€” false alarm (2026-12-10). Missing nested commit object in `okgame/lib/SDL_image/external/jpeg`; restored via fetch. `bg` `git status` healthy; no re-clone.

