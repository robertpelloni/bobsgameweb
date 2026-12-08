# TODO List — bob's game Omni-Engine

> **Umbrella task log (historical).** The active TODO is **`bobsgameweb/TODO.md`**.
> Product version is canonical at **`bobsgameweb/VERSION.md`** (`v3.1.11`) — the `2.1.x`
> line referenced below is the **retired** workspace-bundle numbering. See
> `DOCUMENTATION_INDEX.md`.

**Last Updated**: 2026-11-13 | **Version**: 2.1.100

---

## 🔴 Open — found 2026-11-13 (dashboard / tray / runtime audit)

- [x] **BattleScene dashboard entry**: added "Demo Battle" (Play category) with fabricated player/enemy CombatComponents in the same field shape WorldScene passes for NPC battles — every scene is now reachable from the single dashboard page. Deployed to Hetzner prod 2026-11-13 (verified in the served bundle).
- [ ] **Local WS server cannot start**: `bobsgameweb/server/node_modules` was never installed; `npm install` fails here with `ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION` from registry.npmjs.org. Run `cd bobsgameweb/server; npm install` on an unrestricted network, then `node server/index.js` (port 6065). (Gradle/Maven downloads work fine in this environment — the block is npm-specific.)
- [x] **Java build + tests** (2026-11-14): bobsgameonlinejava fast-forwarded 12 commits to origin/main (61629d3, incl. the v2.0.33 test-harness/parity-test merge); `./gradlew compileJava` passes (4 deprecation warnings) and `./gradlew test` passes (BUILD SUCCESSFUL). Nested `libs/*` pointers remain locally modified (same direction as upstream re-pins); `bobcoin` left as found.
- [ ] **Electron tray not yet run locally**: the Electron binary download hits the same npm TLS block. After a successful root `npm install`, run `npm run dev:electron` and verify the tray menu (Show/Hide, AI proxy 8080, Game Server 6065, Restart All, Quit Servers & Exit).
- [ ] **Test suite cannot run**: 34 files in `bobsgameweb/src/__tests__/` but no runner installed and no `test` script in `package.json`. Add vitest + a `test` script and wire it into the build.
- [x] **Production behind local**: ~~`ws.bobsgame.com/healthz` reported 3.0.10 vs local 3.0.34~~ — deployed to Hetzner 2026-11-13 (frontend + backend, remote backups `*_backup_20261113` kept on the VPS); `/healthz` now reports 3.0.34 and the served bundle contains the new dashboard entries.
- [x] **okgame (C++) cloned + CMake configure fixed** (2026-11-14): it had a `.gitmodules` entry but no gitlink in the root tree — cloned, registered, and pushed (`okgame` origin/main `5b7f751e`). After initializing the build submodules (SDL3 family + nested deps, Poco, Boost (all 155 libs), GWEN, Snippets, stb/miniz/md5-c/lz4), `cmake` configure + generate now succeed with MSVC (VS 18 Insiders), and every dependency library builds (SDL3, SDL3_image/mixer/ttf/net, Poco Foundation/JSON/Net/Util, GWEN_static). Fixes pushed: GWEN `wglew.h` include path, `Boost::uuid` link, and a full SDL3 port of `gwen_input_sdl2.cpp` to this fork's canvas API. Two alias guards (`ZLIB::ZLIB`/`PNG::PNG`) are a **local uncommitted patch** inside the pinned `lib/poco` checkout (upstream pocoproject/poco) — reapply if that checkout is reset.
- [x] **okgame networking ported SDL2_net → SDL3_net** (2026-11-14, pushed as okgame `7b4102a2`): `BobNet`, `OKNet`, `UDPPeerConnection`, `TCPServerConnection`, and `main` init/quit now use the NET_ datagram/stream APIs with a `NetAddress` value type (bounded synchronous resolution over NET's async resolver; socket sets → `NET_WaitUntilInputAvailable`; channels → per-datagram destinations; blocking TCP open → `NET_CreateClient` + bounded `NET_WaitUntilConnected`). All networking headers compile — zero net errors in the build. **Compile-verified only**: runtime protocol behavior (STUN handshake, reliable-UDP ACK/resend, load-balancer redirect) is untested without a running client/server pair.
- [ ] **okgame game target still does not compile at tip**: ~2,146 error lines remain, all from the repo's own half-finished shared_ptr refactor (raw↔shared_ptr signature mismatches, `ArrayList` API changes, renamed/undeclared identifiers) spread across Ramio, Event, Sprite, Character, OKGame/BobsGame network+menu code — every TU caps at 100 errors (C1003), so the true count is higher. This is the upstream author's in-progress refactor (see COMPILING.md's broken-tip warning), not build plumbing; finishing it is a dedicated refactor effort with the game design as reference.
- [ ] **okgame `bd12292e` (documented buildable commit) also not buildable here** (verified 2026-11-14 in a detached worktree, since removed): its CMake needs per-satellite SDL2 env wiring (core/image/ttf found; mixer/net use different hints) and, decisively, a legacy Boost 1.64 install — the tip's Boost 1.91 superproject headers are not readable in its expected layout (`boost/version.hpp`), and Boost 1.64 will not build under VS 18. Treat the VS2017-era path as archival only; the live path is the BobNet SDL3_net port above.
- [x] **Duplicate settings surfaces**: consolidated 2026-11-14 — the dashboard now has a single "Settings & Options" entry (SettingsScene: audio + profile); the overlapping OptionsScene graphics/haptics controls are reached via its "Graphics & Haptics →" button, and Back returns. Verified live (System tab shows one settings entry; Settings page renders both sections + the link button).
- [x] **Shop crashed from every entry point** (found in live verification 2026-11-13): `ShopScene.shopConfig` was never assigned; fixed in the constructor + regression test `src/__tests__/shop-config.test.ts` (needs `tsx` to execute). Verified live: General Store renders from the dashboard.
- [x] **Player DEFEND missing in battle**: added (halves next hit, uses the previously dead `playerDefending` flag), verified live ("Blocked! Enemy deals only 1 damage!").
- [x] **Demo-battle defeat unreachable**: enemy retuned 2026-11-14 (HP 90, ATK 17 → ~11/hit unblocked, 5 blocked). Verified live: defend-spam run reached HP 0/100 and auto-exited to the dashboard; winning now needs magic, heals, or crits.
- [x] **World pause menu keyboard + Quit to Menu** (fixed and live-verified 2026-11-13): pause menu now has arrow+Enter navigation shared with the mouse handler; Enter is read before the consuming input pass; `Scene.onExit` removes the container before `destroy()`; `Camera.updateContainer` skips destroyed containers (the actual black-screen root cause). Verified on prod: Esc → ▼▼▼ → Enter → dashboard, zero page errors. Note: CDP-synthesized mouse clicks still never fired Pixi handlers in headless testing — real-mouse behavior of the pause buttons is inferred from the shared `activatePauseOption` handler, not independently confirmed.

<!-- Duplicate "Last Updated" header below removed — retained text is the
     older 2.1.96 phase record; superseded by the 2.1.100 header above. -->
~~**Last Updated**: 2026-07-08 | **Version**: 2.1.96~~


---

## 🔴 Critical — Completed Subsystem & Dashboard Integration
- [x] Wire missing scenes into Omni-Engine Dashboard (`MainMenuScene.ts`):
  - [x] ShopScene (`Item Shop & Merchant`)
  - [x] InventoryScene (`Equipment & Inventory`)
  - [x] QuestLogScene (`Quest Log & Trackers`)
  - [x] SkillTreeScene (`Skill Tree & Abilities`)
- [x] Resolve Vite static asset import warning for `doors.json`
- [x] Create consolidated scripts `scripts/run-servers.sh` and `scripts/build-all.sh`
- [x] Nondestructively archive redundant/one-off utility scripts into `archive/`
- [x] Expand test suite automation with Python test runner (`/home/jules/self_created_tools/test_runner.py` - 35/35 passing)

## 🔴 Critical — Game Loop Integration

### Wire ClientGameEngine into the main game loop
- [x] `Game.ts` should create a `ClientGameEngine` instance
- [x] Main game loop should call `clientEngine.update(dt)` each frame
- [x] Main game loop should call `clientEngine.render()` and add result to stage
- [x] Keyboard events should be forwarded to ControlsManager
- [x] Network events should be forwarded to NetworkManager

### Wire BobsGame menu flow
- [x] Title screen should use `BobsGame` menu system (not custom MainMenuScene)
- [x] "Play Single Player" → difficulty select → controller select → start game
- [x] "Play Online" → network lobby → room select → start game
- [x] Game over → results screen → back to title

### Wire ND into gameplay
- [x] Pressing Enter in the RPG world should open the nD console
- [x] nD should zoom in with parabolic bounce easing
- [x] nD should contain the puzzle game (BobsGame)
- [x] Closing nD should zoom out and return to RPG world

## 🟡 High Priority — System Wiring

### Map rendering
- [x] `MapManager` should load actual map data from JSON
- [x] `GameMap` should render tile layers using PixiJS sprites
- [x] `Cameraman` should follow the player with smooth scrolling
- [x] Entity rendering on top of map

### Event system
- [x] `EventManager` should process event scripts when entering maps
- [x] Event triggers (step on tile, interact with NPC, use item)
- [x] Dialogue boxes should appear when NPCs talk
- [x] Flags/skills should persist across map changes

### Audio
- [x] Background music should play during gameplay
- [x] SFX should play on actions (step, interact, puzzle move, line clear)
- [x] Volume should respect GlobalSettings

### Networking
- [x] Login flow (username/password → auth token → session)
- [x] Room creation/joining in the lobby
- [x] Real-time game state sync via Socket.io
- [x] P2P connections via WebRTC for low-latency gameplay

## 🟢 Medium Priority — Polish & Features

### UI Polish
- [x] Animated transitions between screens (fade, slide)
- [x] Responsive layout for different screen sizes
- [x] Gamepad navigation in all menus
- [x] Tooltip system for menu items
- [x] Notification system for online events

### Puzzle Features
- [x] All 9 game types implemented (not just Marathon)
- [x] Ghost piece rendering
- [x] Hold piece functionality
- [x] Combo counter display
- [x] T-spin detection
- [x] Back-to-back bonus

### RPG Features
- [x] Inventory management (use/equip items)
- [x] Turn-based battle system
- [x] Skill leveling system
- [x] Quest log
- [x] Mini-map

### Editor Features
- [x] Map editor with tile painting
- [x] Sprite editor with pixel canvas
- [x] Event sheet editor (visual scripting)
- [x] Custom game type editor
- [x] Game sequence editor

## 🔵 Low Priority — Infrastructure

### Testing
- [ ] Unit tests for puzzle logic (Grid, GameLogic, Piece rotations)
- [ ] Unit tests for event system (EventScript parsing)
- [ ] Integration tests for networking
- [ ] E2E tests for game flow

### Performance
- [ ] Lazy-load heavy subsystems
- [ ] Object pooling for frequently created/destroyed objects
- [ ] Tile map batching for rendering
- [ ] WebSocket message batching

### DevOps
- [ ] CI/CD pipeline (GitHub Actions)
- [ ] Automated deployment on push to master
- [ ] Preview deployments for PRs
- [ ] Monitoring and alerting

## 🐛 Known Bugs

1. ~~**NDDemoScene TypeScript errors** (2 errors) — NDPuzzleGame and LibretroGame don't properly extend MiniGameEngine. Pre-existing, not blocking build.~~ (Fixed in v2.1.86/v2.1.89 via TournamentDemoWrapper abstract sync)
2. **okgame C++ build failures** — Compile/link errors need resolution, vcpkg modernization
3. ~~**Version in root VERSION.md is out of sync** (shows 2.1.15, actual is 2.1.73) — Need to sync~~ (Fixed in v2.1.75+ version patch scripts)
4. ~~**Pre-existing LibretroGame/NDPuzzleGame** — These files exist but don't properly integrate with the new ND class~~ (No longer blocking; replaced by proper TS structure in v2.1.86+)

## 📝 Code Quality

- [x] Add JSDoc comments to all public methods
- [x] Remove unused imports across all files
- [x] Ensure consistent error handling (try/catch with Logger)
- [x] Review all `TODO` comments in code and resolve or create issues
- [x] Audit barrel exports for completeness
- [x] Add input validation to public APIs
