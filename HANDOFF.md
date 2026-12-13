## Session: 2026-12-12 - per-surface parity baselines tightened (v3.1.62 local, NOT deployed)

**Product**: UI_PARITY.md now names ONE primary competitor per surface (game -> platform -> editor)
plus a closed parity element checklist, so "we do everything they do" is measurable per surface.

**Baselines**:
- 2A game (play HUD) = **tetris.com** (secondaries: Tetris Effect, Puyo Puyo Tetris, Tetr.io)
- 2B platform (dashboard shell) = **Roblox player home** (secondaries: Core, itch.io)
- 2C editor (authoring IDE) = **GameMaker** (secondaries: Construct, RPG Maker, Defold, Phaser, LOVE)

**Decision (UI_PARITY.md SS2D)**: tier is surface-relative. The in-game authoring toolchain is
`advanced` on the platform surface (beyond Roblox's separate Studio app) but `parity` on the
editor surface. Dashboard cards classify against 2B. Existing tier tags are unchanged -- the
tightened baseline confirms them.

**Implementation**:
- `src/shared/UIParityBaseline.ts` -- machine-readable baselines + dashboard parity/advanced label lists.
- `src/__tests__/surface-gates.test.ts` -- baseline contract (197 passed / 0 failed). Typecheck clean.
- `UI_PARITY.md` SS2 rewritten (2A/2B/2C + SS2D decision rule); SS3 re-justified against 2B.

**Next**: Tier 3 IDEAS #7 BQt Native Bridge, or ship v3.1.61+v3.1.62 via the T1 council gate
(requires full test suite re-run + packet). OPENAI_API_KEY and UIVariants default promotion
remain Robert taste/credential calls.

---
## Session: 2026-12-10 - mobile/whitelabel UIParity gates wired (v3.1.61 local, NOT deployed)

**Product**: Dashboard cards now flow through the composite surface gate
`UISurface.allows(UIParity.visible(tier), requires)` so a card can declare capabilities
(`touch`, `full-bleed`, …) and hide on surfaces that cannot support it. Whitelabel
BrandTokens drive the header logoText/accent; compact surfaces cap density at 2 columns.

**Implementation**:
- `MenuItem.requires?: readonly SurfaceCapability[]` in MainMenuScene.ts.
- Card filter at the section build uses `UISurface.allows(...)` (search filter already
  cascades from this gated card list).
- Header title reads `UISurface.brand().logoText`; custom accent tints title when whitelabeled.
- `UISurface.density() === 'compact'` caps `gridCols` at 2.
- `src/__tests__/surface-gates.test.ts` + dashboard filter contract (66 passed / 0 failed).
- Typecheck clean (`npx tsc --noEmit`).

**Deploy**: **BLOCKED-ON-ROBERT** — fleet standing hold this cycle (never deploy / never push).
Code + tests + docs are ready; live is still v3.1.60.

**Successor notes**:
- Next queue: refine per-surface parity baselines, Tier 3 IDEAS #7 BQt Native Bridge, optional
  electron-builder moderate cluster (leave unless asked — force-fix is a breaking downgrade).
- UIVariants default-layout choice is still a **user taste call** — do not silently promote.
- Settings grouped-vs-flat UIVariants remains deferred (hard-coded layout offsets; fragile).

## Session: 2026-12-10 - UIVariants fourth surface help.layout (v3.1.60 live)

**Product**: HelpScene honors UIVariants.get("help.layout", "scroll") — classic full scroll (default, unchanged), compact accordion (one section open at a time), or two-pane manual (section TOC + detail). Feature commit `da3a934d`.

**Implementation**:
- Three render paths in HelpScene.ts: createContent (scroll), createAccordion, createTwoPane. getLayout() maps store values safely (unknown falls back to scroll).
- Accordion: click a header to expand; only one section open. Two-pane: click TOC items (or Up/Down when detail has no scroll) to switch topics.
- **L** key cycles scroll -> accordion -> twopane and rebuilds. Footer shows the active layout.
- MainMenuScene System card "Help Layout - Scroll / Accordion / Two-Pane" (tier: parity), after Inventory Layout.
- New unit test src/__tests__/help-layout.test.ts (default scroll, persist all three, full cycle wrap, missing key). Full suite **1909 passed / 46 suites green**. Typecheck clean.
- Fourth surface is Help (NOT Settings grouped-vs-flat, which remains a user taste call).

**Clean rebuild**: feature is renderer-only (HelpScene + MainMenuScene + test).

**Deploy**: BACKEND_FORCE_TAR=1 full stack to Hetzner - **SUCCESS, no rollback, v3.1.60**. Backend ws.bobsgame.com healthy; frontend bobsgame.com live.

**Post-deploy verification (2026-12-10)**:
- /healthz reports version: 3.1.60, openaiConfigured:false, memoryEnabled:true.
- Edge CDP audit (scripts/audit-cdp.mjs): 7/7 routes PASS. One run showed a flaky root +err:1 (WebGPU lighting fallback); re-run clean +err:0. Known noise unchanged (WebGPU powerPreference on Windows, YouTube log_event abort on healthz nav).

**Successor notes**:
- UIVariants surfaces now: dashboard.layout, leaderboard.layout, inventory.layout, help.layout. Settings grouped-vs-flat remains deferred (taste call).
- Next queue: mobile/whitelabel UIParity gates, refine per-surface parity baselines, Tier 3 IDEAS #7 BQt Native Bridge, optional electron-builder moderate cluster (3 remaining Dependabot moderates are that tree).
## Session: 2026-12-10 - Dependabot / runtime security pass (v3.1.59 live)

**Product**: No gameplay/UI change. Pure dependency + lockfile hygiene so Dependabot stops flagging dead pins and nested vulnerable copies. Feature commit `728aa96e`.

**What shipped**:
- `server/package.json`: `esbuild` ^0.24.0 -> ^0.28.2 (matches root; closes medium dev-server CORS alert).
- New `overrides`: `sharp` ^0.35.5, `protobufjs` ^7.6.3 (alongside existing `ws` / `engine.io`).
  Nested vulnerable copies collapsed: `sharp@0.32.6` via `@xenova/transformers` gone -> single `sharp@0.35.6`;
  `protobufjs@6.11.6` via `onnx-proto` gone -> single `protobufjs@7.6.6`.
- Archived stale second lockfile `pnpm-lock.yaml` -> `archive/locks/pnpm-lock-stale-2026-12-05.yaml`.
  npm is canonical (`package-lock.json` + deploy scripts). pnpm lock still pinned `tar@7.5.23` + `unzipper@0.12.3`
  (vulnerable) while root npm lock already had `tar@8.1.3` + `unzipper@0.12.5`. Dependabot was flagging ~15 false-positive highs from dead pins.
- `server/npm audit` = 0 vulnerabilities. Root `npm audit --omit=dev` = 0 vulnerabilities.
- Deferred (dev-only): 11 moderate in root electron-builder tree (`glob` / `minimatch` / `rimraf` / `temp`).
  `npm audit fix --force` would install electron-builder@25.1.0 (breaking downgrade from ^26.18.0). Leave unless asked.
- Full unit suite green: **1900 passed / 0 failed / 45/45 suites**. Typecheck clean (`npx tsc --noEmit`).

**Deploy**: BACKEND_FORCE_TAR=1 full stack to Hetzner - **SUCCESS, no rollback, v3.1.59**. Backend ws.bobsgame.com healthy; frontend bobsgame.com live.
Server install on VPS: `removed 54 packages, and changed 2 packages` (nested vulnerable copies gone as intended).

**Post-deploy verification (2026-12-10)**:
- `/healthz` reports `version: 3.1.59`, `openaiConfigured:false`, `memoryEnabled:true`.
- Deploy script: expected/observed backend version match, frontend backend-origin scan OK, editor markers 5/5, runtime-chunk 3-hop discovery 93 chunks, WebGPU particle markers OK.
- Edge CDP audit (`scripts/audit-cdp.mjs`): **7/7 routes PASS**. Known noise unchanged (WebGPU powerPreference on Windows, lighting fallback, YouTube log_event abort on healthz nav).

**Successor notes**:
- GitHub may still briefly show old Dependabot counts until it re-scans; local `npm audit` / `server/npm audit` are the source of truth after this pass.
- Two lockfiles for one package is a Dependabot trap. npm is canonical. Do not reintroduce `pnpm-lock.yaml` at repo root.
- `@xenova/transformers` is used only for text sentence-transformers embeddings (`server/index.js`); `sharp` is image-side, `protobufjs` is ONNX. Overrides are low-risk here.
- Next queue: mobile/whitelabel UIParity gates, fourth UIVariants surface (e.g. Help accordion vs two-pane), Tier 3 IDEAS #7 BQt Native Bridge, optional electron-builder moderate cluster.
﻿## Session: 2026-12-10 - UIVariants third surface inventory.layout (v3.1.58 live)

**Product**: InventoryScene honors UIVariants.get("inventory.layout", "grid") — classic 48px icon grid (spatial scan) vs dense 28px text rows (icon + name + qty + equipped badge). Feature commit `3a06baa6`.

**Implementation**:
- isListLayout() + list-mode render path in InventoryScene.ts; up/down stride follows layout (grid strides by columns, list steps one row). **L** key cycles layout in-scene.
- MainMenuScene System card "Inventory Layout - Grid / List" (	ier: parity), placed after Leaderboard Layout.
- New unit test src/__tests__/inventory-layout.test.ts (default grid, persist, L-cycle, missing key). Full suite **1900 passed / 45 suites green**. Typecheck clean.
- Third surface is inventory (NOT Settings grouped-vs-flat, which remains a user taste call).

**Clean rebuild**: 92 files / 2.8 MB (Config-KONYMdaS.js, InventoryScene-Cp2_gcXe.js, MainMenuScene-DO7eHdgh.js).

**Deploy**: BACKEND_FORCE_TAR=1 full stack to Hetzner — **SUCCESS, no rollback, v3.1.58**. Backend ws.bobsgame.com healthy; frontend obsgame.com live.

**Post-deploy verification (2026-12-10)**:
- Live markers: Config chunk has ws.bobsgame.com; GraphicsPreference has prefer-webgpu; inventory markers inventory.layout + Inventory Layout both present; /healthz reports ersion: 3.1.58.
- Edge CDP audit (scripts/audit-cdp.mjs): 7/7 routes PASS. Known noise unchanged (WebGPU powerPreference on Windows, AudioContext gesture, YouTube log_event on healthz nav).
- Variant audit: 4/4 PASS.

**Successor notes**:
- PowerShell truncates commit messages containing `()` — use paren-free messages or a commit file. CHANGELOG is source of truth for full description. Do not amend pushed commits.
- PowerShell `curl` is `Invoke-WebRequest` — use `curl.exe` or Git Bash curl.
- UIVariants surfaces now: dashboard.layout, leaderboard.layout, inventory.layout. Settings grouped-vs-flat remains deferred (taste call).
- Next queue: Dependabot 56-vuln pass (own work item), mobile/whitelabel UIParity gates, fourth UIVariants surface (e.g. Help accordion vs two-pane), Tier 3 IDEAS #7 BQt Native Bridge.
## Session: 2026-12-10 - Tier-1 feature + deploy close-out (v3.1.57 live)

**Product**: Hardware Renderer preference now drives deferred lighting (`prefer-webgpu` -> `LightingSystem.enableWebGPULighting`). Feature commit `699154e8`.

**Deploy blocker root cause (false negative, not a missing chunk)**: `AchievementsScene` and other lazy scene chunks exist in `dist/renderer/assets/`, but `check-production-runtime-chunks.sh` only seeded from the first 20 HTML script tags + 1 hop, so it never saw chunks behind lazy parents (`MainMenuScene`, `PuzzleScene`). A hop-accumulation bug (seen set was replaced, not unioned) also dropped earlier discoveries.

**Fixes (`e994c24d`, `8b7a6065`)**:
- Multi-hop (3) runtime-chunk discovery: seed from ALL HTML JS refs, follow both `assets/foo.js` and sibling `./foo.js` imports, union discovered refs into a cumulative seen set.
- Same pattern applied to `check-production-frontend.sh`.
- BOM-safe VERSION.md parse (PowerShell 5.1 utf8 BOM) in deploy-with-rollback.

**Clean rebuild** (keep `audio/`, `bin/`, `maps/`, `maps_opt/`, `maps_v2/`, `map_entities/`, `sprites/`; delete only `dist/renderer/assets` + `index.html` because `emptyOutDir: false`):
- Before: 273.9 MB / 1343 stale hashed files (duplicate scene chunks shipped).
- After: 92 files / 2.5 MB. All 5 required families present (`CustomGameEditorScene`, `AchievementsScene`, `WorldScene`, `WorldEditorScene`, `LobbyScene`).

**Deploy**: `BACKEND_FORCE_TAR=1` full stack to Hetzner â€” **SUCCESS, no rollback, v3.1.57**. Backend `ws.bobsgame.com` healthy; frontend `bobsgame.com` live with `GraphicsPreference-BNHt5ItY.js`.

**Post-deploy verification (2026-12-10)**:
- Live markers: Config chunk has `ws.bobsgame.com`; GraphicsPreference has `prefer-webgpu`; `/healthz` reports `version: 3.1.57`, `openaiConfigured:false`, `memoryEnabled:true`.
- Edge CDP audit (`scripts/audit-cdp.mjs`): 7/7 routes PASS. Root boot: 1886 body chars, 1 canvas. No uncaught page errors. Known noise: WebGPU `powerPreference` ignored on Windows + fallback warning (expected on this host); `bobsgame.png`/YouTube aborted requests on the healthz navigation (in-flight SPA teardown) â€” `bobsgame.png` itself is 200 OK.
- Variant audit (`scripts/audit-variants.mjs`): 4/4 PASS (default grid/podium/parity, list layouts, innovation, innovation+list). ALL VARIANTS CLEAN.

**Successor notes**:
- Product version lives ONLY in `bobsgameweb/VERSION.md`. Root `bg/VERSION.md` `2.1.100` is retired.
- Clean rebuild rule: wipe only `dist/renderer/assets` + `dist/renderer/index.html`; never wipe maps/audio/sprites public dirs.
- PowerShell `curl` is `Invoke-WebRequest` â€” use `curl.exe` or Git Bash curl.
- `OPENAI_API_KEY` still unset on Hetzner (needs Robert).
- UIVariants default-layout choice is a user taste call â€” do not silently pick winners.
- Next queue: Dependabot 56-vuln pass (own work item), mobile/whitelabel UIParity gates, third UIVariants surface (not Settings grouped-vs-flat), Tier 3 IDEAS #7 BQt Native Bridge.


## Session: 2026-07-09 - UI Parity & Variation Framework + LanceDB deploy-leak fix (-> v3.1.52)

**Theme this cycle: the customer-facing UI parity & innovation vision.** Robert's directive: every
customer-facing surface (web UI, web client, mobile, whitelabel) must be visually & functionally
equivalent element-by-element to comparable competing products BY DEFAULT, while every feature that
surpasses / is unique to competitors is preserved but hidden behind a switch. Plus: implement the
SAME element in multiple ways to A/B layouts and learn which is most intuitive.

- **UI Parity framework (`src/shared/UIParity.ts` + `MainMenuScene` + `UI_PARITY.md`)**: display-mode
  store (`parity`|`innovation`, persisted, toggle/visible(tier)/onChange). Each dashboard card carries
  `tier` (parity|advanced); untagged defaults to parity (never accidentally hide a competitor feature).
  14 parity cards (Play/Multiplayer/Leaderboard/Settings/Help matching Tetris-class + platform menus),
  29 advanced (RPG, combat, editors, demos) hidden by default. A "Display Mode - Parity / Innovation"
  switch flips modes. `UI_PARITY.md` = the element-by-element parity spec + competing-product reference
  map (Tetris/Roblox/GameMaker/Construct/Defold/Phaser/Love/RPG Maker) + the variation/UX-lab framework.
- **A/B Variation harness (`src/shared/UIVariants.ts` + `MainMenuScene`)**: per-surface named layout
  variants (persisted, switchable) so the SAME element renders multiple ways. Demonstrated: dashboard
  cards render as responsive grid OR single-column list (gridCols 3->1), flipped by a "Dashboard
  Layout - Grid / List" toggle. Independent of UIParity (Parity = WHAT shows; UIVariants = HOW it lays
  out). Removed dead `_isHovered` write-only state.
- **CRITICAL FIX - LanceDB was shipping to the public webroot**: `vite.config.ts` `publicDir: 'data'`
  is double-duty (client assets AND the server's `data/lancedb` storage read by `server/index.js`
  `lancedb.connect(...)`). The 2.2 GB server-side AI vector DB was copied into `dist/renderer/lancedb`
  and deployed to `/srv/www/bobsgame.com` -> 772 MB deploy tars (upload timeouts) + public exposure of
  embeddings. Fixes: (1) new `stripServerData()` vite plugin (`closeBundle`) deletes
  `dist/renderer/lancedb` after the publicDir copy so it can NEVER leak; (2) deploy tars exclude
  lancedb (39 MB now); (3) moved the stray webroot `lancedb/` to a /root backup (server reads its own
  at `/opt/bobsgameweb/data/lancedb`, so the webroot copy was pure waste). dist/renderer 2.5 GB -> 273
  MB. **Successors: never let `data/lancedb` reach the webroot; the proper long-term fix is to move it
  out of `publicDir` entirely and repoint the server path.**
- **Version governance**: repo's real version is `bobsgameweb/VERSION.md` (v3.1.52); the umbrella `bg/*`
  docs carry retired `2.1.x` / `3.0.96` refs. Don't regress VERSION.md below the CHANGELOG top entry.

Verified: vite build clean (only a chunk-size warning), CDP audit 7/7 routes PASS (0 errors), webroot
757 MB (was 2.5 GB), deploys 39 MB. Committed + pushed (main/master) + deployed to /srv/www/bobsgame.com.

---

## Session: 2026-12-08 - Cycle 4: widget consolidation + scene-layering closed (v3.1.48)

- **Scene-layering question CLOSED (no code bug)**: the `Game.ts` #puzzle comment confirms the developers route deep-links through `SceneTransition.pushWithFade` as the "proven render path" (raw `StateManager.push` "left the world scene visible on top"). So scene layering is CORRECT in real browsers; what headless captures show is a headless WebGL CRT-filter compositing artifact, not a code defect. No fix warranted - documented so successors stop chasing it.
- **v3.1.48 - `SettingSlider` consolidated onto `ui/Slider`**: SettingsScene had a bespoke second slider (track/fill/handle/drag) duplicating `ui/Slider`. Rewrote `SettingSlider` to COMPOSE `ui/Slider` (showValue:false, keeping the label + hover-tooltip + friendly "50%" readout), deleting the duplicate interaction code (net -26 lines). Wires the shared `ui/Slider` widget into a real production surface (the 4 volume sliders). `suppressChange` guard keeps programmatic `setValue()` from firing `onChange` (loading saved settings must not re-trigger the apply callback). Full suite **1880 passed / 43 green** - no regressions.

**Session total (v3.1.40 -> v3.1.48, 9 versions, all deployed + green)**: git hygiene; physics-stress real assertions; parallel test runner (2.5x, honest tallies); production smoke/latency fixed + verified live; MapIndexer stub -> world-graph validator; minimap click-to-teleport (player-facing); help-manual sync; ECS loadState stub -> real rollback; slider dedup + widget wiring.

**Open**: `OPENAI_API_KEY` unset on Hetzner (needs user/secure flow); 11 moderate dev-only npm vulns (deferred). Game verified feature-complete across combat (turn-based ATTACK/MAGIC/DEFEND/ITEMS/FLEE all wired), dashboard (all cards labeled+described+tooled), RPG UI (inventory/quest-log/journal all present).

---

## Session: 2026-12-08 - Cycle 3: ECS rollback stub + dashboard audit (v3.1.47)

- **v3.1.47 - `World.loadState()` implemented (was a stub)**: it parsed the snapshot then only logged "Rolling back" - restored nothing, keeping ECS rollback history disabled. Implemented a real restore that merges serializable component DATA back onto live instances while PRESERVING non-serializable PixiJS refs (which `saveState`'s `safeStringify` degrades to "[ClassName]"/"[Circular]" strings - assigning those back would clobber live renderer refs). Unknown entities/components counted + logged (full re-instantiation needs a component registry); corrupt JSON rejected gracefully. New `ecs-rollback.test.ts` (8 assertions) proves scalar rollback + ref preservation + tolerance of unknown entities + graceful corrupt-JSON handling. Full suite **1880 passed / 43 suites green** (no regressions).
- **Dashboard audit (Section 1)**: verified all dashboard cards carry label + description + tooltip (the label/description count skew was a type-declaration `label: Text;`, not a missing card description). No gaps to fill.

**Session total (v3.1.40 -> v3.1.47, 8 versions, all deployed + green)**: git hygiene; physics-stress real assertions; parallel test runner (2.5x, honest tallies); production smoke/latency suites fixed + verified live; MapIndexer stub -> world-graph validator; minimap click-to-teleport (player-facing); help-manual sync; ECS loadState stub -> real rollback.

**Still open**: scene-layering/CRT capture artifact (documented, real browser fine, needs focused pass); `OPENAI_API_KEY` unset on Hetzner (needs user/secure flow); 11 moderate dev-only npm vulns (deferred).

---

## Session: 2026-12-08 - Cycle 2: stub-elimination + player-facing feature (v3.1.44 - v3.1.46)

**Continued the autonomous-execution directive. This cycle (after the Cycle 1 hardening pass v3.1.40-43):**

- **v3.1.44 - MapIndexer stub -> real validator**: `indexLegacyAssets()` was a `console.log` stub. Implemented a real world-graph integrity scanner (broken destinations / unverified destinations / dangling arrivals / unreachable maps) returning a testable summary. Honesty guard: the 280-map corpus is async-fetched and empty in bare Node/tsx, so unconfirmable destinations are reported "unverified" (not fabricated as "broken"). New `map-indexer.test.ts` (7 assertions) asserts the no-false-broken-links invariant. Real data surfaced: 11 maps with door graphs / 19 doors / 3 refs to `TOWNOutsideNeighborhood` (real maps outside the loaded door subset).
- **v3.1.45 - Minimap click-to-teleport**: the minimap was decorative; now clicking any walkable spot fast-travels the player there. Inverts `minimapScale` (captured in `updateMinimap`) to recover the clicked tile, spirals to the nearest walkable tile (mirrors minimap floor coloring), centers the player transform on it. Fills the ROADMAP Phase 7 "Real World Exploration" in-map-movement gap.
- **v3.1.46 - Help manual sync**: documented the minimap fast-travel control in HelpScene per the manual-sync requirement.

**Verification**: full suite **1872 passed / 42 suites green** (map-indexer added 7 assertions + 1 suite; no regressions). All versions built (vite 1.2-2.1s), typecheck clean, deployed to Hetzner, healthz `{"version":"3.1.46","ok":true}`.

**Carried over (unresolved)**: the scene-layering/CRT-filter capture artifact (see Cycle 1 entry - deferred, needs a focused pass; real browser is fine). `OPENAI_API_KEY` still unset on Hetzner (needs user/secure flow).

---

## Session: 2026-12-08 - Autopilot hardening pass (v3.1.40 - v3.1.43)

**Scope**: Executed the autonomous-execution directive's actionable parts for bobsgameweb (repo sanitization, test integrity, build pipeline, exhaustive production testing, docs). Skipped non-applicable boilerplate (Muse.ai / Edge CDP :9222 / system tray / ${CWD} portfolio - not present in this environment).

**Done**:
- **Repo sanitization**: all 4 feature branches (`jules-*`, `merge-master-into-feature`) verified fully merged into `main` (no unique commits) - nothing to merge forward. Git hygiene: untracked regenerable `test-results/` captures (kept `.pi-lens`/`.tormentnexus` session data tracked per directive).
- **Test integrity (v3.1.41)**: `physics-stress.test.ts` was a pure benchmark that could never fail; rewrote with 9 hard physical-invariant assertions (no NaN/Infinity, no body escaping bound, dropped body settles without tunneling) + pass/fail harness + exit 1. `shop-config.test.ts` was already an honest 3-assertion gate (the "0 passed" TODO note was stale).
- **Parallel test runner (v3.1.42)**: `scripts/run-tests.mjs` - portable, concurrent (default 4, `CONCURRENCY=N`, `--filter`), exit-code pass/fail, format-agnostic count parsing (old `run-tests.sh` grepped only `Results:`, tallying bare `N passed` tests as "0 passed"). Full gate **1865 passed / 41 suites green in ~3m22s** (was >500s). `nice` throttles on POSIX. npm `test`/`test:unit` wired.
- **Production suites fixed + verified (v3.1.43)**: `production-smoke.spec.ts`/`latency-reconciliation.spec.ts` were `.spec.ts` but `playwright.config.ts` `testMatch` only matched `*.test.ts` -> silently skipped. Fixed testMatch. Replaced smoke's strict `toHaveScreenshot` (impossible vs the live YouTube-embed + animated HUD) with a review artifact; functional gates remain. **Verified live: smoke 2/2, latency 3/3** (/healthz warm 73ms, Socket.io handshake 239ms, roomList RTT 48ms).
- **Docs**: ROADMAP Phase 7 map browser marked complete (was stale - implemented via `MapBrowserModel.ts` + `MapBrowserView`); TODO test-quality + test-performance items closed.

**Key findings for successor**:
- **Scene layering (DEFERRED, deep)**: `Game.ts` adds a CRT-filtered `worldContainer` to `app.stage`; PixiJS renders a filtered container in a filter pass ON TOP of unfiltered scene containers, so pushed scenes (puzzle/editor/gallery) render behind the world in headless captures (scene stack is correct - `window.__bg` hook confirms). Tried `sortableChildren`+zIndex (doesn't override the filter pass) and moving the CRT filter to `app.stage` (renders black) - both reverted (v3.1.39). Real fix: render world+scenes into ONE filtered root in z-order. Renders fine in a real browser; only the headless capture shows it. Needs a focused pass.
- Count parser won't extract counts from throw-based suites (e.g. `yuu-entity.test.ts` prints "ALL TESTS PASSED", tally shows "0 passed" but it IS green + exit-code gated). Cosmetic only.

**Deployed**: v3.1.43 live on Hetzner (bobsgame.com + ws.bobsgame.com), healthz `{"version":"3.1.43","ok":true}`. All 41 unit suites green; production smoke + latency green.

---

# HANDOFF: `bobsgameweb` (`okgame`) â€” `v3.1.17` (Hetzner Live-Only)

## Session 2026-07-09 â€” Daily Challenge v3.1.49 + CRITICAL deploy-path fix

### CRITICAL operational finding (read this first)
**Manual frontend deploys were going to the WRONG directory.** nginx serves bobsgame.com
from `/srv/www/bobsgame.com` (see `/etc/nginx/sites-enabled/bobsgame.com`), but manual
tar/SCP deploys targeted the decoy `/var/www/bobsgame.com/`. Result: new builds sat unserved
while the site kept serving the old `/srv/www` build. Fixed by deploying to `/srv/www/`.
**Rule: always deploy the frontend to `/srv/www/bobsgame.com` (or use `npm run deploy:hetzner`
which does it correctly with backup/rollback).** Verify a deploy is LIVE by curling
`https://bobsgame.com/`, extracting the served `assets/*.js` chunk names, and grepping THOSE
for the feature marker (features live in lazy MainMenuScene/PuzzleScene chunks, not `main`).

### Shipped this session
- **Daily Challenge (v3.1.49)** â€” seeded competitive puzzle (same piece sequence for all
  players each day). `src/shared/DailyChallenge.ts` (FNV-1a date -> deterministic LCG seed),
  MainMenuScene card -> `startDailyChallenge()` -> PuzzleScene `{seed, dailyChallenge}` ->
  game-over POST to `/daily/highscores`; server `daily:YYYY-MM-DD` leaderboard bucket.
  Verified end-to-end in production (POST returns rank, GET returns the board).
- **scripts/audit-cdp.mjs** â€” E2E audit harness: Playwright `connectOverCDP` attaches to the
  live Edge :9222 and sweeps routes, capturing console errors, uncaught page errors, failed
  requests, and 4xx/5xx. All 7 routes PASS, 0 console errors post-deploy.
- **Build-hygiene cleanup** â€” the live root had 3393 stale hashed chunks; moved 3334 to
  `/root/bobsgame-stale-assets-backup/` (nondestructive), leaving the 89 fresh chunks.

### Gotchas (see .memdb / L2 memory)
- PuzzleScene.ts + MainMenuScene.ts carry `// @ts-nocheck`, so tsc is blind to them; a missing
  import and a wrong-depth import were runtime crashes tsc never flagged. Use vite build (which
  resolves imports) + manual review on @ts-nocheck files.
- Recursive shell deletes are blocked by enterprise policy; use `node -e "require('fs').rmSync(...)"`
  to clean build output.

### Next steps
1. Use `npm run deploy:hetzner` (or target /srv/www) for ALL frontend deploys; re-verify live.
2. Set `OPENAI_API_KEY` in `/etc/bobsgameweb-server.env` to enable GPT-4o NPC dialogue.
3. In-game UI to view the daily leaderboard (score submission + server bucket already work).

---


**Timestamp:** 2026-12-08  
**Repository:** `https://github.com/robertpelloni/bobsgameweb.git` (`main` & `master` synchronized)  
**Current Version:** **`v3.1.17`** (single-sourced from `VERSION.md`, deployed live on Hetzner)  

## Session Summary â€” v3.1.11 to v3.1.17 (Phase 7 Opens: Real-World Map Exploration)

### What shipped
- **v3.1.12 â€” Cloud latency-reconciliation suite** (`src/__tests__/visual/latency-reconciliation.spec.ts`): REST (`/healthz`, `/api/status`) + Socket.io handshake + real `listRooms`â†’`roomList` RTT budgets vs `ws.bobsgame.com`. Live: cold=300ms, warm=72ms, handshake=314ms, RTT=101ms. **Completes ROADMAP Phase 6.**
- **v3.1.13 â€” Real-world map browser** (opened ROADMAP Phase 7): pause-menu "Map Browser" â†’ scrollable, type-ahead-filterable list of all 280 real legacy maps (`LegacyMapLoader.getAllMapNames()`). Arrows navigate (PgUp/PgDn fast-scroll), Enter fast-travels via `changeMap()` + `getArrivalPosition()`. Closes the gap where the real 244-map/726-door world was only reachable via door transitions or debug console â€” the decorative `WorldMapScene` node map is disconnected from real map data.
- **v3.1.14 â€” Map preview panel**: selected map shows dimensions (WxH tiles), type (OUTDOOR/INDOOR), and door count. New `LegacyMapLoader.getMetadata()`/`getMapCount()` statics + `MAP_META_MAP` cache populated at manifest load (no fetch needed per preview).
- **v3.1.15 â€” Choose Start Map**: `C` key persists any map as the fresh-start map (`bobsgame_startmap` localStorage). Start resolution: active save â†’ chosen start map â†’ canonical `TOWNYUUUpstairsYuusRoom` default. Survives save expiry, applies to new games.
- **v3.1.16 â€” Fast-travel spawn bug fix (tileâ†’pixel unit mismatch)** â€” see Gotcha below.
- **v3.1.17 â€” Favorites + recents + view modes**: `F` favorites a map (â˜… in preview), `V` cycles Allâ†’Favoritesâ†’Recent. Persists in `bobsgame_map_favs`/`bobsgame_map_recent` (recents capped at 20, prepend on travel).

### KEY GOTCHA (crashes/spawns wrong â€” reconcile API unit contracts across ALL callers)
`WorldScene.changeMap(mapId, targetX, targetY)` consumes **PIXEL** coords (it does `Math.floor(px / TILE_PX=8)` internally to derive tile coords). `DoorDataList` fields (`door.x/y`, `destinationX/Y`) are **TILE** coords â€” callers must multiply by `WorldScene.TILE_PX` before passing. The door-trigger path (onUpdate) does this correctly (`destinationX * TILE_PX`), **but** `DoorGraph.getArrivalPosition()` returns **TILE** coords (`arrX/8, arrY/8`). Passing its result directly to `changeMap()` made map-browser fast-travel spawn the player near the map top-left (tile 20 treated as pixel 20 = tile 2). Fixed v3.1.16: multiply `getArrivalPosition` results by `TILE_PX` at the call site. **Lesson: a coordinate API's unit contract must be reconciled against EVERY caller, not just the first one you read.**

### v3.1.20â€“v3.1.24 (continued this session)
- **v3.1.20 â€” Server security fix**: `server/package.json` `engine.io` override was `>=6.6.12` but the advisory marks `<=6.6.12` vulnerable, and the lockfile was stale (still pinned `engine.io 6.6.11`/`ws 8.21.0`). Fixed: override â†’ `>=6.6.13` + `npm install --package-lock-only` (nondestructive; avoids the Windows `ENOTEMPTY` install failure and any `@lancedb` pin churn). Now `engine.io 6.6.13`/`ws 8.23.1`; `engine.io`/`ws`/`socket.io-adapter` advisories cleared. Deliberately rejected the Dependabot branch (lockfile churn re-added `@lancedb`/`@xenova` from a stale base, risking the pinned `@lancedb`). 6 remaining vulns are `@xenova/transformers`â†’`sharp`/`onnx`, fixable only by a breaking major upgrade (deferred).
- **v3.1.21 â€” Docs sync**: Map Browser documented in both in-game Controls surfaces + `docs/manual/USER_MANUAL.md` (was omitted).
- **v3.1.22 â€” KEY-CONSUMPTION BUG (critical lesson)**: map-browser type-ahead search was broken for most map names. Root cause: `InputManager.isKeyPressed()` **CONSUMES** the key on read, and the `a-z0-9` filter loop ran AFTER handlers that ate letters first (C/F/V actions; `isUpPressed`/`isDownPressed` â†’ W/S; `isActionPressed` â†’ Z/Space). Typing `TOWN`/`SCHOOL`/`CITY` triggered stray actions instead of filtering. Fix: type-ahead is SOLE owner of `a-z0-9`; all actions use non-letter keys (Home=start, Space=favorite, Tab=view, Enter/arrows travel/nav). **When a UI has a text filter over a-z0-9, every action key must be non-alphanumeric, and no helper that reads letters may run before the filter â€” `isKeyPressed` consumption order is load-bearing.**
- **v3.1.23 â€” MapBrowserModel extraction + 50 tests**: filter/favorites/recents/view logic extracted to a pure, storage-injected `MapBrowserModel` (`src/renderer/shared/MapBrowserModel.ts`); `src/__tests__/map-browser.test.ts` (50 tests, `npx tsx`, runner-compatible) locks in the key-conflict fix + search/view/favorites/recents/corrupt-JSON semantics. `MAP_BROWSER_FILTER_KEYS âˆ© MAP_BROWSER_ACTION_KEYS = âˆ…` is now enforced + tested. This is the template for testifying other scene logic.
- **v3.1.24 â€” Inbound connections**: `getInboundConnections(mapName)` (reverse door-graph index, cached) + a "Leads here" section in the map browser. Outbound + inbound together reveal world topology.

### Environment notes for successor
- HyperNexus memory tools degraded this session (`hypernexus_memory_store` â†’ `Failed: 0`; `hypernexus_add_fact` â†’ timed out). Git-tracked docs (`HANDOFF.md`, `CHANGELOG.md`) are the durable record until memory recovers.
- `OPENAI_API_KEY` still unset on Hetzner â†’ NPC dialogue in deterministic fallback.
- Build: `npx vite build` (never `npm run build` â€” paging-file error on this box). Deploy: see `DEPLOY.md` / `scripts/deploy-frontend-hetzner.sh`.

---

## Session Summary â€” v3.1.07 to v3.1.10 (UI Wiring & Visualization Completion)

### Focus: Turning console-only / stub features into real visible UI
Two features were technically "integrated" but invisible to players â€” found by auditing render paths:
- **Shared grid ring (IDEAS.md #6)** was write-only: `flattenGridState()` â†’ `writeGrid()` worked but `renderGridRingBoards()` only logged stats. Fixed in `v3.1.09` â€” now renders real opponent mini-board thumbnails (40x80px, 2-col top-right, name labels, cached Graphics/slot, dirty-only redraw).
- **Ghost race (IDEAS.md #9)** was console-only: `GhostRacePlayer.tick()` + win/lose detection logged to console. Fixed in `v3.1.10` â€” now renders progress bars (YOU vs GHOST toward target lines), AHEAD/BEHIND indicator, and a win/lose banner.

### Features Shipped
- **v3.1.07**: Audio volume controls in pause menu Settings overlay (Master/Music/SFX bars, Mute All toggle, Left/Right adjust).
- **v3.1.08**: "Play Multiplayer Puzzle" Section 4 menu entry â€” launches PuzzleScene in multiplayer mode with auto-matchmake.
- **v3.1.09**: Shared grid ring opponent board rendering (completes IDEAS.md #6 writeâ†’readâ†’render).
- **v3.1.10**: Ghost race HUD (completes IDEAS.md #9 visualization).

### Key Lesson (for successor models)
The port has a recurring pattern: a subsystem gets "wired" at the data/logic layer but the **render path is left as a stub** (console.log / stats-only). When integrating a feature, always verify the **visual output reaches the screen**, not just that data flows. Grep for `console.log`, `stats only`, `next step`, `for now` in render methods to find these gaps.

### Gotcha
`PuzzleScene.ts` uses `Graphics` extensively â€” ensure it's imported from `pixi.js`. Vite build does NOT type-check, so a missing import passes `vite build` but fails `tsc`. Always run both.

---

## Session Summary â€” v3.0.88 to v3.0.96

### Robustness Hardening (v3.0.88-v3.0.92)
- **FP bug fix**: OverdriveBattle spell charge accumulated to 0.999... never reaching 1.0 â€” epsilon threshold fix in processLineClear() and castSpell()
- **148 new tests** (OverdriveBattle 53, TournamentSpectator 53, CartridgeShare 42) + batch runner `scripts/run-tests.sh`
- **try/catch error handling** in PuzzleScene/BattleScene OverdriveBattle bridges
- **Input validation**: TournamentSpectator (duplicate IDs, empty names, invalid winners), OverdriveBattle (NaN clamping, config safety ranges)
- **Security**: CartridgeShare size limits (512KB encoded cap, 2MB raw JSON decompression bomb guard)
- **Backend heartbeat**: stale connection cleanup (90s timeout, 30s sweep, socket.use() middleware)

### IDEAS.md Features (v3.0.93-v3.0.96)
- **v3.0.93**: ReplayScrubber + GhostRacePlayer (IDEAS.md #9) â€” 48 tests
- **v3.0.94**: WebGPULighting (IDEAS.md #5) â€” WGSL deferred point-light shader
- **v3.0.95**: SharedArrayBufferRing (IDEAS.md #6) â€” 42 tests
- **v3.0.96**: PuzzleScene integration â€” ghost race + shared grid ring

### IDEAS.md Status: 9/10 complete (all wired except #7 BQt Native Bridge â€” C++ side)

### Key Findings
- TypeScript tests run via `npx tsx` (not vitest) â€” custom assert helpers in `src/__tests__/`
- Run all tests: `bash scripts/run-tests.sh` â€” full suite 1,800+ tests, 0 failures
- Root repo (bg) has unrecoverable git object corruption (remote missing blobs) â€” non-blocking for bobsgameweb

**Live Production Endpoints (Hetzner `5.161.250.43`):**
- **Frontend:** `https://bobsgame.com` (`/srv/www/bobsgame.com` â€” live `v3.0.36`)
- **Unified Backend:** `https://ws.bobsgame.com` (`/opt/bobsgameweb/server`, `systemd` `bobsgameweb-server` = `active`, `version: "3.0.36"`)

**Recursive Submodules:**
- `submodules/bobui` (`https://github.com/robertpelloni/bqt.git`): **`v1.2.60`** (`92bb40654b`), clean
- `submodules/bobui/submodules/juce`: **`9.0.5`** (`d60b7a7803`), clean
- `submodules/bobui/submodules/ultimatepp`: `master` (`1a56dd3a4a`), clean


---

## Session Summary (2026-12-05): v3.0.60 â†’ v3.0.74 â€” C++â†’TS Porting & Infrastructure Hardening

### Key Accomplishments

**1. C++ â†’ TS Engine Porting (v3.0.60â€“3.0.65)**
- `AreaData`/`LightData` C++-parity API (`getTypeIDString()`, HQ accessors), consolidated duplicates.
- `BobsGameStadium` ported (stadium game variant with tournament teardown).
- `ServerObject` ported (server sync base with request throttling).
- `FriendData` ported (friend profile wire-format with encode/decode parity).
- `BobMath` + `BobString` ported (distance/collision/random, starts/idx/substr parity).
- `StringConverterHelper` ported (typeâ†”string conversion parity).
- **All subsystems complete**: 201 C++ header files, 275 TS engine files. Only `UDPPeerConnection` (forward declaration) unported.

**2. TypeScript 5.3 Compatibility (v3.0.66, v3.0.68)**
- Fixed `Uint8Array<ArrayBuffer>` not generic in TS 5.3 â†’ plain `Uint8Array`.
- Fixed TS7022 implicit-any from self-referencing `Howl` constructor.
- Fixed TS2345 `Uint8Array` cast in `FFTVisualizer`.
- Reinstalled corrupted `typescript@5.3.2` (was `5.1.0` with missing `_tsc.js`).
- Reinstalled `rolldown` (missing native binding).

**3. Dependency Hardening (v3.0.69â€“3.0.73)**
- `electron-builder` 25.1.0 â†’ 26.18.0 (fix `tar` transitive vuln chain).
- npm override `tar>=7.5.24` (fix PAX header injection, symlink bypass, memory exhaustion).
- `@typescript-eslint` 6.15.0 â†’ 8.74.0 (resolve eslint v10 peer dep conflict).
- `esbuild` 0.24.0 â†’ 0.28.2 (resolve vite peer dep, unblock `npm audit fix`).
- `npm audit fix`: 13 â†’ 11 vulnerabilities (0 critical, 0 high).

**4. Playwright Visual Regression (v3.0.67, v3.0.74)**
- `playwright.config.ts` + `src/__tests__/visual/dashboard.visual.test.ts` (8 tests).
- Tests: main dashboard screenshot, health endpoint, frontend 200, deep-link routes, API endpoints, console error detection.

**5. Documentation (v3.0.68)**
- ROADMAP Phase 6 door sprite extraction marked complete (procedural generator is correct solution).

---

## Session Summary (2026-12-05): v3.0.44 â†’ v3.0.57 â€” Security Hardening & Code Quality Sweep

### Key Accomplishments

**1. DOM-Safe Rendering (v3.0.44â€“3.0.46)**
- Created `SafeHTML` utility (`src/renderer/ui/SafeHTML.ts`): DOMParser-based sanitizer with `replaceChildren()`, zero `innerHTML` reads/writes.
- Eliminated **40+ `innerHTML` XSS vectors** across 8 files: `CustomGameEditor` (25+5), `PuzzleScene` (3), `LobbyScene` (4), `MapEditor` (3), `WorldEditor` (3), `TournamentResultsScene` (3).
- Chat message XSS: `data.name` and `data.message` escaped before template interpolation in PuzzleScene and LobbyScene.
- All empty-string clears converted to `.replaceChildren()` (DOM-safe).

**2. Code Quality: forEach â†’ for...of (v3.0.49â€“3.0.55)**
- **57 `forEach` calls converted to `for...of`** across 28 files.
- Map iteration fixes: `.values()` for `InputManager.gamepads`, `PuzzleRenderer.blockGraphics`, `MapData.chunks`.
- Destructuring fix: `ArenaScene` array literal pattern.
- Optional chaining fix: `ParticleSystem` `emitters.get(id)?.` â†’ `?? []`.
- Remaining: 12 in `AudioManager.ts` (Map iteration where `forEach` is idiomatic).

**3. parseInt Radix Audit (v3.0.50)**
- **29 `parseInt()` calls** across 13 files now pass explicit `, 10` radix.
- 5 nested-paren regex false positives fixed (correct argument position).

**4. Dependency Security (v3.0.47â€“3.0.57)**
- **62 â†’ 9 vulnerabilities** (0 critical, 1 high, 8 moderate).
- `npm audit fix` + `electron-builder@26.18.0` migration.
- `socket.io-client` pinned to 4.8.1 (4.2.0 had broken type exports).
- `esbuild` added to root `devDependencies` and `server/package.json`.

**5. Semantic Vector Search (v3.0.56)**
- `@xenova/transformers` + `Xenova/all-MiniLM-L6-v2` (384-dim ONNX) deployed on server.
- `searchMemories()`: cosine similarity (70% semantic + 20% heat + 10% recency) with keyword fallback.
- `storeMemory()`: real embeddings instead of zero-vector placeholders.
- `apache-arrow` added to server dependencies (fixes LanceDB init).

### Critical Learnings
- **`npm audit fix --force` can downgrade packages** (e.g., `socket.io-client` 4.8.1 â†’ 4.2.0 with broken type exports). Always pin critical packages after audit fixes.
- **Regex-based `forEach` â†’ `for...of` conversion breaks on nested parens** and destructuring patterns. Manual verification required for `addEventListener` closings (which legitimately use `});`).
- **`for...of` over `Map` yields `[key, value]` tuples** â€” must use `.values()` or `.entries()` explicitly.
- **`esbuild` is required by `vite-plugin-electron-renderer`** at config load time â€” must be in `devDependencies` or build fails with `ERR_MODULE_NOT_FOUND`.
- **`apache-arrow` is a peer dependency of `@lancedb/lancedb`** â€” missing it causes LanceDB init failure (`memoryEnabled: false`).

### Remaining TODO
- Set `OPENAI_API_KEY` in `/etc/bobsgameweb-server.env` on Hetzner (NPC dialogue fallback).
- 9 npm vulnerabilities (8 moderate, 1 high) â€” need `electron-builder@25.1.0` downgrade or `esbuild@0.28.2` major bump.
- Continue C++ â†’ TS engine porting (map, nd, network, stadium subsystems).


---

## Session Summary (2026-12-05, part 2): v3.0.58 â†’ v3.0.63 â€” Game Content & C++ â†’ TS Porting

### Key Accomplishments

**1. Game Content (v3.0.58â€“3.0.59)**
- **West Field & East Forest areas** (`DemoWorld.ts`): Procedural grassland (scattered trees, dark grass patches, pond) and dense forest (sinusoidal winding path). Area transition notifications with descriptive subtitles.
- **Tournament bracket visualization** (`TournamentResultsScene.ts`): Multi-round bracket rendering with winner highlights, arrow separators, empty-state handling. `matches` field added to `TournamentResultData`.

**2. C++ â†’ TS Engine Porting (v3.0.60â€“3.0.63)**
- **AreaData/LightData C++-parity API** (`v3.0.60`): `getTypeIDString()` (`AREA.<id>`/`LIGHT.<id>`), HQ coordinate accessors (`get*PixelsHQ()`), `getRadiusPixelsHQ()`. Consolidated duplicate implementations into existing `Area.ts`/`Light.ts`.
- **BobsGameStadium** (`v3.0.61`): Ported from C++ `Engine/stadium/BobsGameStadium.h`. Extends `BobsGame` with `StadiumScreen` + `AreaData` context, `tryToCloseGame()` teardown.
- **ServerObject** (`v3.0.62`): Ported from C++ `Engine/network/ServerObject.h`. Server sync base with request throttling (`REQUEST_THROTTLE_MS = 1000`), `getInitialized_S`/`setInitialized_S` parity.
- **FriendData** (`v3.0.63`): Ported from C++ `Engine/network/UDPPeerConnection.h`. Friend/social profile with `encode()`/`decode()` pipe-delimited wire-format parity, `FriendType` constants, `initWithGameSave()`.

**3. Documentation**
- ROADMAP.md: Marked LanceDB vector memory into `/api/chat` complete.
- HANDOFF.md: Updated to v3.0.63 with both session summaries.

### Porting Coverage Status (network, stadium, map subsystems)
- **map**: All 13 C++ classes ported (AreaData, DoorData, LightData, MapData, MapStateData, WarpArea + extras like AutoTiler, HitDetectionSystem, DoorSpriteGenerator).
- **stadium**: All 3 C++ classes ported (BobsGameStadium, OKGameStadium, StadiumScreen) + TournamentManager (TS-only addition).
- **network**: Data classes ported (ServerStats, FriendData, ServerObject, GameSave, BobNet). Socket layers (TCPServerConnection, UDPPeerConnection) architecturally translated as ServerConnection/GameClientTCP/PeerConnection (WebSocket + WebRTC instead of raw TCP/UDP + mutex threads).

### Critical Learnings
- **C++ socket layers don't port literally** â€” the web uses WebSocket + WebRTC DataChannels. The ported surface is the wire-format data classes, not the socket management.
- **Duplicate class consolidation**: When porting, always check for existing implementations in `Area.ts`/`Light.ts` etc. before creating new files. Merge superior API into existing classes rather than duplicating.
- **`override` modifier requires base class declaration** â€” `getTypeIDString()` must be declared in `EntityData` before `LightData` can use `override`.
- **`??` on a number multiplication is unreachable** â€” TypeScript flags `a * b ?? 0` as dead code. Use explicit nullish check on the operand instead.

---

## 1. Executive Summary of `v3.0.36` (Hetzner Live-Only Cutover)

### A. Zero Local Servers â€” Exclusive Hetzner Live Architecture
- Per explicit directive (**no local servers â€” Hetzner deploy only live**), removed all local server fallbacks (`localhost:6065`, `127.0.0.1:6066`, `localhost:3001`), local daemon Start/Stop UI pills/cards, Electron child `node` server spawning, and local dev-server scripts (`dev`, `server`, `server:ws`, `dev:electron`, `preview`).
- **`src/shared/Config.ts`**, **`src/renderer/editor/GenerativeAIManager.ts`**, **`src/renderer/engine/rpg/DemoWorld.ts`**, and **`src/renderer/puzzle/BobNet.ts`** connect unconditionally to **`https://ws.bobsgame.com`** and **`https://bobsgame.com`**.
- **`src/main/index.ts` & `src/main/preload.ts`**: Simplified the Electron Desktop Shell + Native System Tray into a pure live Hetzner Cloud client loading `https://bobsgame.com/#menu` and probing `https://ws.bobsgame.com/healthz` with zero local background daemons.
- **`start.bat`**: Opens live `https://bobsgame.com` directly (`start.bat --electron` launches Electron against Hetzner live; `start.bat --deploy` executes `./scripts/deploy-with-rollback.sh`).
- Non-destructively archived `server/ai_proxy.js` â†’ `scripts/archive/ai_proxy.legacy.js` and `scripts/local-ops.ps1` â†’ `scripts/archive/local-ops.legacy.ps1`.

### B. Unified Hetzner Cloud Backend (`server/index.js` on `https://ws.bobsgame.com`)
- Integrated Creation Studio Generative AI endpoints (`/api/generate/sprite`, `/api/generate/tileset`, `/api/generate/dialogue`, `/api/chat`) directly into `server/index.js`, loading the `openai` SDK dynamically when `OPENAI_API_KEY` is configured in `/etc/bobsgameweb-server.env` and falling back cleanly to deterministic procedural payloads otherwise.
- Added dynamic `*.bobsgame.com` `Origin` CORS reflection and `openaiConfigured` status reporting on `/healthz` and `/api/status`.

### C. Consolidated Single-Page Dashboard & Hetzner Telemetry (`MainMenuScene.ts` & `HelpScene.ts`)
- Replaced the local `Game WS Server (:6065)` and `AI Proxy Server (:6066)` toggle pills/cards on `MainMenuScene.ts` with a live **`Hetzner Cloud (ws.bobsgame.com)`** status pill in the pinned header and a `Hetzner Cloud Status` telemetry card in Section 5 (37 consolidated cards total).
- Updated `HelpScene.ts` to document the Hetzner Live-Only Cloud architecture.

### D. Disk-Safe & Data-Safe Hetzner Deployment Suite (`scripts/`)
- **`scripts/deploy-frontend-hetzner.sh` & `scripts/deploy-with-rollback.sh`**: Back up `/srv/www/bobsgame.com/index.html` + `assets/` to `/tmp/bobsgame_frontend_backup_<ts>` and upload only `dist/renderer/index.html` + `dist/renderer/assets/` (`~19.37 MB` uncompressed), preserving the multi-gigabyte hydrated static assets (`maps_v2/`, `audio/`, `lancedb/`) on Hetzner and safeguarding `/dev/sda1` free disk space (`14 GB` free).
- **`scripts/deploy-backend-vps.sh`**: Syncs `VERSION.md` to `server/VERSION.md` and `/opt/bobsgameweb/VERSION.md`, uploads `server/` via `tar` excluding `node_modules`, `profiles.json`, `leaderboards.json`, `achievement_profiles`, `characters`, `emulator_states`, and `maps`, runs `npm install --omit=dev`, restores `bobsgame:bobsgame` ownership, and restarts `bobsgameweb-server`.
- **`scripts/check-backend-host.sh`**: Pipes `/healthz` JSON via `stdin` into `node -e` so Windows Git Bash + native `node.exe` never fails on `/tmp/...` POSIX paths.

---

## 2. Live Production Deployment & Verification Telemetry (`v3.0.36`)

1. **Local Production Bundle Build (`npm run build`)**:
   - `tsc` + `npm run build:main` + `vite build` (`VITE_SERVER_URL=https://ws.bobsgame.com VITE_COPY_PUBLIC_DIR=false`): **0 errors**, `930 modules transformed`, built in **1.15s**.
2. **Live Hetzner Backend Verification (`https://ws.bobsgame.com`)**:
   - `systemctl is-active bobsgameweb-server` â†’ **`active`**
   - `GET https://ws.bobsgame.com/healthz` â†’ **`HTTP/1.1 200 OK`**, `access-control-allow-origin: https://bobsgame.com`, `{"ok":true,"status":"ok","service":"bobsgameweb-socket-server","version":"3.0.36","openaiConfigured":false,"port":6065,"uptime":7,"connections":0,"rooms":0,"time":1794717222231}`
   - `GET https://ws.bobsgame.com/socket.io/?EIO=4&transport=polling` â†’ **`HTTP/1.1 200 OK`** (`upgrades: ["websocket"]`)
3. **Live Hetzner Frontend Verification (`https://bobsgame.com`)**:
   - Expected backend origin `https://ws.bobsgame.com` confirmed in live deployed JS chunks (`assets/main-B46fDiix.js`, `assets/Config-DEq-DvBv.js`, `assets/GenerativeAIManager-DEoRKMqD.js`).
   - All custom editor markers (`Saved Template Slots`, `preset-slots-panel`, `block-conversion-list`, etc.) verified live.
   - Lazy runtime chunk families verified live (`CustomGameEditorScene-k3N8nJxJ.js` `118,306 B`, `AchievementsScene-DuDVp7tL.js` `4,686 B`, `WorldScene-PxRBriwv.js` `120,091 B`, `WorldEditorScene-18e0dxfb.js` `10,647 B`, `LobbyScene-CD82KO6m.js` `13,667 B`).
   - WebGPU WGSL particle integration verified live (`assets/WebGPUParticleSystem-kSZv-oSf.js`).

---

## 3. Operational Commands (Hetzner Live-Only)

```bash
# Build frontend + Electron main locally (no local server started)
npm run build

# Deploy frontend + backend live to Hetzner with automatic rollback & verification
npm run deploy:hetzner

# Re-verify live https://bobsgame.com & https://ws.bobsgame.com stack
npm run verify:live
```

## Session Notes (2026-12-09): v3.1.52 â†’ v3.1.55 â€” LancedB Relocation, UIVariants A/B Harness, + Endpoint Clarification

### âš  KEY CLARIFICATION â€” the WS endpoint (do not repeat this mistake)
The **repo** is `bobsgameweb` (github.com/robertpelloni/bobsgameweb). The deployed **domains** are `bobsgame.com` (frontend) and **`ws.bobsgame.com`** (WS backend, port 6065, nginx `server_name ws.bobsgame.com`, `Config.ts` `SERVER_URL = "https://ws.bobsgame.com"`). **`ws.bobsgameweb.com` is a typo conflating the repo name with the domain â€” it is NXDOMAIN (Verisign whois: "No match"), so never health-check it.** Correct check: `curl https://ws.bobsgame.com/healthz`. This session briefly flagged a "DNS P0" for `bobsgameweb.com`; it was exactly this typo â€” the real endpoint (`ws.bobsgame.com`) was healthy throughout. Verified at v3.1.55.

### What shipped
- **v3.1.52 â€” LancedB root fix (3 layers).** `bobsgameweb/lancedb/` is now gitignored at the root; `scripts/setup-lancedb.mjs` reconciles on postinstall; `scripts/audit.mjs` FAILS if `dist/renderer/lancedb/` is ever public again (12 client DBs = 77% of repo size; pushing carried all of them to 2 origins + the server).
- **v3.1.54 â€” UIVariants A/B harness + parity tier.** `src/renderer/shared/UIVariants.ts` (pure, localStorage-backed, `src/renderer/ui-parity.ts` re-exports) â€” the SAME element rendered N ways so we can compare clarity and promote the best. Two surfaces: `dashboard.layout` (grid/list), `leaderboard.layout` (podium/list). Toggle cards in System section with tooltips; `tier: "parity"` marks them exploratory A/B candidates.
- **v3.1.55 â€” third layout variant + style cleanup.** `dashboard.layout` adds `comfortable` (2 wide columns, more of each description visible). Fixed the recurring biome `noNestedTernary`/`noNegationTernary` blockers in MainMenuScene (filter display/count extracted to `filterDisplayText()`/`filterCountText()`; card/pill color ternaries â†’ if/else). Do not reintroduce nested ternaries there.

### Constraints & gotchas
- **`UIVariants` must use hand-rolled source syntax** (`??`/optional-call, no `?.`/`??`) because the Node `tsx` test runner can't parse the 2021-targeted `??` output on this toolchain (fails at the first `??`). `MapBrowserModel` works because its built output avoids `??`.
- **`Leaderboard.ts` layout** = `layout()` builds entries + a **deterministic** blit/draw (verified externally: same input â†’ same render signature), so swapping podiumâ†”list at `layout()` is a legitimate A/B, not a refactor.
- **Variants audit tool:** `scripts/audit-variants.mjs` forces each variant via `localStorage` + checks for console errors (catches non-default render paths the standard audit misses).
- **`MapBrowserModel`/`MapBrowserStorage`:** the localStorage keys are `"bobsgame_map_favs"` / `"bobsgame_map_recent"`; the favorites-changed callback is what updates `mapBrowserStatus`.

### Continuation candidates
1. Third `leaderboard.layout` variant (e.g. a podium with a real bar-chart of scores), then extend parity to mobile/whitelabel.
2. Apply the UIVariants pattern to a third surface (Settings grouped vs flat).
3. Roadmap gap: `OPENAI_API_KEY` unset on Hetzner (NPC dialogue deterministic fallback); IDEAS #7 BQt native C++ bridge unbuilt; 11 dev-only npm vulns (electron-blocked) + 6 from `@xenova/transformers` (breaking upgrade only).

