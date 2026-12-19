# UI Parity & Innovation Spec

> **Purpose.** Every customer-facing surface (web UI, web client, a wrapped or native mobile app,
> and whitelabeled branded pages) must be **visually and functionally equivalent, element by
> element, to comparable competing products** -- while every feature where we **surpass** or are
> **unique** to the competition is **kept but hidden behind a switch**. The default view proves
> *"we do everything they do"*; flipping the switch proves *"...and we also do much more."*

---

## 1. The two display modes

| Mode | What it shows | Why |
|------|---------------|-----|
| **Parity** (default) | Only the elements a comparable competing product shows, in the same layout/function. | Makes competitor-parity unmistakable; a clean, familiar, low-friction surface. |
| **Innovation** | Everything, including our beyond-competition and unique features. | Demonstrates superiority without cluttering the default; nothing is ever deleted. |

The switch lives in the dashboard's **System -> "Display Mode -- Parity <-> Innovation"** card and is
implemented in [`src/shared/UIParity.ts`](src/shared/UIParity.ts) (persisted per user). Every
customer-facing element carries a `tier`:

> **Simple/Advanced entry points (Dec 18, 2026 — Robert's Dec 15 ruling for this game, held as
> this surface's own case under the Dec 18 case-by-case mode rule):** the same switch is ALSO
> exposed as **Settings & Options -> "Interface Mode"** (SIMPLE ⇄ ADVANCED, in
> `SettingsScene.ts`), and the dashboard carries an always-visible **"Extras — Advanced
> Features"** card (System section) that flips the dashboard into Advanced and reveals every
> advanced-tier card. Three doors, one switch (`UIParity`), nothing removed in either mode.

- `parity` -- has a 1:1 counterpart on a competing product. Visible in **both** modes.
- `advanced` -- beyond the competition / unique to us. Visible in **Innovation** only.

> Design rule: an **untagged** element defaults to `parity`, so we never accidentally hide a
> competitor-matching feature. Only explicitly-`advanced` elements hide in parity mode.

---

## 2. Per-surface parity baselines (tightened)

Each customer-facing surface is measured against **one primary competitor** (the product whose
information architecture and interaction model we match element-for-element) plus named secondary
references. A surface's **parity baseline** is the closed element set that primary competitor
shows. Anything outside that set is `advanced` unless a secondary reference makes it a
1:1 counterpart.

Progression of surfaces: **game -> platform -> editor**. Later surfaces never weaken earlier
baselines; they add their own.

### 2A. Game surface -- falling-block puzzle play

| Field | Value |
|-------|-------|
| **Surface IDs** | play HUD (`PuzzleScene` / `GameScene`), pause overlay, game over, tutorial |
| **Primary baseline** | **tetris.com** (modern web Tetris) |
| **Secondary** | Tetris Effect (presentation polish), Puyo Puyo Tetris (mode variety) |
| **What "parity" means** | The modern web falling-block rule set and the standard play HUD a tetris.com player expects. |

**Parity element checklist (play HUD / menus):**

| Element | Primary counterpart |
|---------|---------------------|
| Marathon / Classic rules | tetris.com Marathon |
| Modern SRS stack (7-bag, hold, ghost, next >= 6) | tetris.com modern mode |
| Hard drop / soft drop / lock delay | standard |
| Score, level, lines, timer readouts | standard HUD |
| T-spin, B2B, combo recognition | tetris.com / Tetr.io |
| Sprint / Ultra-style timed modes | tetris.com Sprint/Ultra |
| Pause menu (resume, restart, settings, quit) | standard |
| Game over -> score entry / replay | standard |
| Controls settings (DAS/ARR, keybinds) | standard |
| Replay save + watch | Tetris Effect / Tetr.io |
| Multiplayer versus (rooms, matchmaking) | Tetr.io / tetris.com multiplayer |
| Interactive tutorial / how to play | "How to Play" |

**Advanced on this surface (beyond tetris.com):** custom-rule puzzle, arena / boss-rush / turn-based
battle hybrids, fishing, RPG inventory/economy, save slots, party manager, tournament brackets,
quest/journal/bestiary/world-map codex, in-game authoring toolchain, engine demos, infra telemetry.

### 2B. Platform surface -- game creation platform shell

| Field | Value |
|-------|-------|
| **Surface IDs** | `MainMenuScene` dashboard (43 cards), account/login, lobby, whitelabel branded pages |
| **Primary baseline** | **Roblox** (player-facing home: Play / Discover / account / social) |
| **Secondary** | Core (creator-first shell), itch.io (shareable game pages) |
| **What "parity" means** | A player-facing platform home: find something to play, manage an account, see rankings/social, get help. **Not** the separate creator Studio app. |

**Parity element checklist (dashboard shell):**

| Element | Primary counterpart |
|---------|---------------------|
| Play (core modes entry) | Roblox Play / tetris.com Play |
| Multiplayer + lobby | Roblox experiences / Tetr.io rooms |
| Online account & cloud sync | Roblox sign-in / cloud save |
| Global leaderboard + local high scores | Roblox leaderboards |
| ELO rankings & tiers | ranked ladders |
| Achievements & badges | Roblox badges |
| Settings & options | standard |
| Help & controls manual | standard |
| Display-mode + layout switches | (our parity framework controls) |
| Daily challenge | modern game dashboards |
| Branded (whitelabel) game pages | itch.io / white-label portals |

**Advanced on this surface (beyond Roblox's player home):**
- **In-game authoring toolchain** (Custom Game Rule Editor, World Database Editor, Pixel Sprite
  Editor, Event Sheet Editor, Game Sequence Editor). Roblox requires a **separate Studio app**;
  ours is in-game and always available -- that is the innovation, so it stays `advanced` on the
  *platform* surface. (On the *editor* surface in 2C these same tools are the parity baseline.)
- Persistent shared MMO world (TOWNYUU) -- a specific game world, not the platform shell.
- RPG story / combat / fishing / economy / codex -- game content beyond the platform home.
- Engine/tech showcases (WebGPU demo, FFT visualizer, stress benchmark, nD handheld).
- Hetzner cloud status -- infra telemetry, not a competing player-facing feature.

### 2C. Editor surface -- omni game engine / IDE

| Field | Value |
|-------|-------|
| **Surface IDs** | `CustomGameEditorScene`, `SpriteEditorScene`, `EventSheetEditorScene`, `GameSequenceEditorScene`, `WorldEditorScene` |
| **Primary baseline** | **GameMaker** (2D IDE: sprites, objects, rooms, events, code) |
| **Secondary** | Construct (event sheets), RPG Maker (maps/events/database), Defold (lightweight multi-platform), Phaser / LOVE (code-first) |
| **What "parity" means** | A 2D authoring IDE that a GameMaker/Construct user can pick up without missing a core tool. |

**Parity element checklist (editor):**

| Element | Primary counterpart |
|---------|---------------------|
| Pixel / sprite editor | GameMaker sprite editor |
| Object / piece editor with rotations | GameMaker objects |
| Rule editor (gravity, randomizer, scoring) | Construct/GameMaker behavior params |
| Event sheet editor | Construct event sheets |
| Game sequence editor | RPG Maker event sequences |
| Map / world editor | GameMaker rooms / RPG Maker maps |
| Template library + preset slots | GameMaker templates |
| Import / export / share | standard |
| Preview / playtest from editor | GameMaker run |

**Advanced on this surface (beyond GameMaker/Construct):** live custom-rule summaries, conversion
pair editing, rotation normalize/center/cleanup helpers, symmetry/duplicate hints, analytics hints,
recent action breadcrumbs, share-import history, block gameplay hooks with richer palettes --
the "we also do much more" layer on top of a complete IDE.

---

## 2D. How a tier is chosen (decision rule)

1. Pick the **surface** the element lives on (2A game, 2B platform, 2C editor).
2. Ask: does the **primary baseline** of that surface show a 1:1 counterpart?
   - Yes -> `tier: 'parity'`.
   - No, but a secondary reference does -> `parity` (still a competitor match).
   - No -> `tier: 'advanced'`.
3. Untagged = `parity` (safe default). Never hide a competitor match by omission.
4. An element can be `parity` on one surface and `advanced` on another (the authoring toolchain
   is the canonical example: `advanced` on 2B, `parity` on 2C). The dashboard card list uses the
   **platform** surface (2B) classification.

---

## 3. Parity element map -- main dashboard (MainMenuScene)

The dashboard's 43 cards, classified under the **2B platform baseline (Roblox player home)**.

### Parity (visible in both modes)

| Element | Purpose | Baseline counterpart |
|---------|---------|----------------------|
| Classic Puzzle | Core play mode | tetris.com Marathon |
| Modern SRS Puzzle | Core play mode (SRS) | modern Tetris |
| Interactive Tutorial | How to play | How to Play |
| Watch Last Replay | Replay playback | replay viewer |
| Play Multiplayer Puzzle | Online versus | multiplayer |
| Multiplayer Lobby | Matchmaking / rooms | lobby browser |
| Online Account & Sync | Account + cloud save | sign-in / cloud sync |
| Global Leaderboard | Worldwide rankings | leaderboards |
| Local High Scores | On-device high scores | high scores |
| ELO Rankings & Tiers | Competitive rating | ranked ladder |
| Achievements & Badges | Meta progression | badges |
| Settings & Options | Options control center | settings |
| Help & Controls Manual | Reference | help / controls |
| Daily Challenge | Rotating challenge | modern dashboards |
| Display Mode -- Parity <-> Innovation | The switch itself | (our parity framework control) |
| Extras -- Advanced Features | Entry point into the Advanced/Full layer (Dec 18, 2026) | (our parity framework control) |
| Dashboard / Leaderboard / Inventory / Help Layout switches | A/B layout harness | (our variation framework control) |
| Surface Profile switch | Surface capability probe | (our surface framework control) |

### Advanced (hidden in parity mode)

| Element | Why it is beyond the 2B baseline |
|---------|----------------------------------|
| MMO World (TOWNYUU) | Persistent shared MMO world (game content, not platform shell) |
| Play RPG Story Engine | Branching RPG narrative engine |
| Play Custom Rule Puzzle | Fully programmable custom game rules |
| Share Replay Link | Deep-link replay sharing |
| Arena Battle, Demo Turn-Based Battle, Boss Rush Gauntlet | Puzzle-combat hybrid battle systems |
| Fishing Mini-Game | Side mini-game |
| Inventory & Equipment, Merchant Shop & Trading, Skill Tree, Crafting & Synthesis | Full RPG economy/progression |
| Save / Load Slots | Multi-slot RPG save system |
| Co-op Party Manager, Tournament Brackets | Deep social/competitive tooling |
| Active Quest Log, Story & Lore Journal, World Map Overview, Creature Bestiary | RPG world codex |
| Custom Game Rule Editor, World Database Editor, Pixel Sprite Editor, Event Sheet Editor, Game Sequence Editor | In-game authoring (beyond Roblox's separate Studio app; see 2B/2C) |
| Hetzner Cloud Status | Live infra telemetry |
| WebGPU Compute Demo, Audio FFT Visualizer, Engine Stress Benchmark, nD Handheld & Spatial Demo | Engine/tech showcases |

---

## 4. How the switch is wired (implementation)

- **`src/shared/UIParity.ts`** -- the mode store (`parity`/`innovation`), persistence, `toggle()`,
  `visible(tier)`, and a change subscription. Dependency-free so any surface can gate from it.
- **`src/shared/UIParityBaseline.ts`** -- machine-readable per-surface baselines (2A/2B/2C) and the
  dashboard parity card list, so tests can fail if the element map drifts from this spec.
- **`MainMenuScene`** -- each `MenuItem` carries `tier` and optional `requires` (surface
  capabilities). The card build filters through the composite gate
  `UISurface.allows(UIParity.visible(tier ?? 'parity'), requires ?? [])`. Toggling rebuilds the
  layout (`buildLayout()`). Compact surfaces cap density at 2 columns; whitelabel
  BrandTokens swap the header `logoText` / accent.
- **`src/shared/UISurface.ts`** -- the surface/capability gate: resolves WHICH customer-facing
  surface we are on (web | wrapped mobile app | Electron shell | whitelabeled branded page) and
  WHAT it can do (`touch` HUD, `compact` density, `haptics`, `branding` tokens, `full-bleed`
  canvas). One source of truth for the Settings "Mobile Touch HUD Override" (`mobile-mode-override`),
  the explicit Surface Profile cycle (`bobsgame_surface_override`), and whitelabel BrandTokens
  (`bobsgame_brand`). Composite gate: `UISurface.allows(UIParity.visible(tier), requiredCaps)`.
- Extending to **mobile / whitelabel**: the same `UIParity.visible()` gate applies to any surface.
  Whitelabel branded pages additionally swap **theme tokens** (color/typography/logo) only -- the
  parity/innovation element set is identical across brands.

---

## 5. Variation & evolution (why this is also our UX lab)

Because every element exists in **both** a competitor-matching form and our enhanced form, parity
becomes the scaffolding for deliberate exploration:

1. Implement the *same* element our way and their way -> learn which layout is clearer.
2. A/B the two in Innovation mode; keep what wins.
3. Reorder/prioritize so the **most-used, highest-value** elements lead (repeatedly, per surface).
4. Only once an alternative clearly beats the competitor form does it become the new **parity**
   default.

The classification above is a **living map** -- adjust any card's `tier` as we refine what counts
as "the competitor baseline" per surface (2A -> 2B -> 2C), and extend the element map
surface-by-surface (puzzle play HUD -> platform dashboard -> editor -> mobile -> whitelabel).
When the map changes, update `UIParityBaseline.ts` and its tests in the same commit.
