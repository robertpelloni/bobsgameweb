# TODO: `okgame` (`bobsgameweb`) Granular Tasks

## Completed (`v3.0.34` – `v3.0.36`)
- [x] Synchronize `submodules/bobui` (`bqt`) to `v1.2.60` (`92bb40654b`) and verify nested `juce` (`9.0.5`) and `ultimatepp` (`master`) cleanliness.
- [x] Wire single-source `VERSION.md` dynamic version ingestion across `vite.config.ts`, `src/shared/Config.ts`, `src/main/index.ts`, and `server/index.js`.
- [x] Redesign `MainMenuScene.ts` into a **single consolidated scrollable dashboard page** surfacing all 37 capabilities with visible inline descriptions, `ⓘ` tooltips, quick-jump section anchors (`1–5` / `Q·E`), inline `[MARATHON] [SPRINT] [ULTRA]` mode pills, and live `Hetzner Cloud (ws.bobsgame.com)` health telemetry.
- [x] Consolidate `OptionsScene.ts` into `SettingsScene.ts` so Audio, Haptics, WebGPU, HQ2X HD Sprites, Ghost Piece, Pixel-Perfect scaling, Touch HUD, Auto-Login, and Player Name live on one page with tooltips.
- [x] Fix `Game.ts` + `WorldScene.ts` scene stack so default/deep-link `WorldScene` boots over `MainMenuScene`, add a 1-click `☰ Omni-Dashboard (Esc)` HUD button in `WorldScene`, and eliminate double `MainMenuScene.create()` invocation.
- [x] **Eliminate all local servers (`v3.0.36`)**: Remove `localhost:6065` / `127.0.0.1:6066` / `localhost:3001` fallbacks across `Config.ts`, `GenerativeAIManager.ts`, `DemoWorld.ts`, `BobNet.ts`, `MainMenuScene.ts`, `HelpScene.ts`, `src/main/index.ts`, `src/main/preload.ts`, `package.json`, and `start.bat`; archive `ai_proxy.legacy.js` and `local-ops.legacy.ps1`.
- [x] **Unify Generative AI endpoints into `server/index.js` (`v3.0.36`)**: Serve `/api/generate/sprite`, `/api/generate/tileset`, `/api/generate/dialogue`, and `/api/chat` directly from `https://ws.bobsgame.com`.
- [x] **Deploy `v3.0.36` live to Hetzner (`5.161.250.43`)**: Upgrade `deploy-with-rollback.sh`, `deploy-frontend-hetzner.sh`, `deploy-backend-vps.sh`, and `check-backend-host.sh` to preserve live player profiles and big-data assets while deploying and verifying `https://bobsgame.com` and `https://ws.bobsgame.com`.

## Completed (`v3.0.37` – `v3.0.41`)
- [x] **Live type-ahead dashboard filter bar (`v3.0.37`)**: Press `/` to activate real-time keyword search across all 37 dashboard cards. Filters label/description/tooltip, relays matching cards in a compact grid, live match count, `Backspace`/`Enter`/`Escape` controls.
- [x] **`#cartridge=` deep-link sharing (`v3.0.38`)**: `Game.ts` auto-detects GameType vs GameSequence payloads and launches puzzle scene. `Share Cartridge` button in `CustomGameEditor` copies URL. Replay share crash guard added.
- [x] **Map entity collision flags (`v3.0.39`)**: Wired `nonWalkable`, `ignoreHitPlayer`, `ignoreHitEntities`, `hitLayerDisabled` into entity colliders. Player collision respects `ignoreHitPlayer`. New `isEntityCollision()` / `isPlayerEntityCollision()` helpers.
- [x] **LanceDB vector memory (`v3.0.40`)**: Connected `@lancedb/lancedb` (7,785-row `memories` table + fresh `memories_v2` fallback). NPC dialogue and chat endpoints inject relevant memories into prompts. New `GET/POST /api/memory` REST endpoints. `/healthz` reports `memoryEnabled`. Corruption recovery via auto-recreate.
- [x] **Procedural door sprite generator (`v3.0.41`)**: `DoorSpriteGenerator.ts` draws all 10 legacy door variants as 32x48 pixel-art canvas textures with Closed/Open frames and full animation sequences. Registered into `SpriteAtlas` after load. SAFETY comments on all `as unknown as` casts.

## Upcoming / Actionable Backlog
- [ ] Embed a real 384-dim sentence-transformer model on the server so LanceDB memory search uses semantic vector similarity instead of keyword overlap.
- [ ] Add live player-avatar rendering with 8-directional walk animations using the registered door sprite pattern for all 568 atlas sprites.
- [ ] Add `#cartridge=` import/export UI in `CustomGameEditor` for full GameSequence multi-game cartridges (currently single GameType).
