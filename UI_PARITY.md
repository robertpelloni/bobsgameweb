# UI Parity & Innovation Spec

> **Purpose.** Every customer-facing surface (web UI, web client, a wrapped or native mobile app,
> and whitelabeled branded pages) must be **visually and functionally equivalent, element by
> element, to comparable competing products** — while every feature where we **surpass** or are
> **unique** to the competition is **kept but hidden behind a switch**. The default view proves
> *"we do everything they do"*; flipping the switch proves *"…and we also do much more."*

---

## 1. The two display modes

| Mode | What it shows | Why |
|------|---------------|-----|
| **Parity** (default) | Only the elements a comparable competing product shows, in the same layout/function. | Makes competitor-parity unmistakable; a clean, familiar, low-friction surface. |
| **Innovation** | Everything, including our beyond-competition and unique features. | Demonstrates superiority without cluttering the default; nothing is ever deleted. |

The switch lives in the dashboard's **System → "Display Mode — Parity ⇄ Innovation"** card and is
implemented in [`src/shared/UIParity.ts`](../src/shared/UIParity.ts) (persisted per user). Every
customer-facing element carries a `tier`:

- `parity` — has a 1:1 counterpart on a competing product. Visible in **both** modes.
- `advanced` — beyond the competition / unique to us. Visible in **Innovation** only.

> Design rule: an **untagged** element defaults to `parity`, so we never accidentally hide a
> competitor-matching feature. Only explicitly-`advanced` elements hide in parity mode.

---

## 2. Competing-product reference (customer-facing surfaces)

bob's game spans three comparable product shapes. Each customer-facing element below is matched
against the **leading product(s)** for that shape:

| Surface shape | Reference competing products | What "parity" means there |
|---------------|------------------------------|---------------------------|
| **Falling-block puzzle game** | Tetris (tetris.com), Tetris Effect, Puyo Puyo Tetris | Standard game menu: Play (modes), Multiplayer, Leaderboard, Achievements, Settings, Help, Replay. |
| **Game creation platform** | Roblox, Core, GameMaker | Dashboard with Play / Create (editors) / community / account, plus branded (whitelabel) game pages. |
| **Omni game engine** | GameMaker, Construct, Defold, Phaser, LÖVE, RPG Maker | Editor/IDE feature parity (the engine itself already targets 100%+ feature parity with these six). |

> **Note on fidelity:** "visually identical in layout and function" = the **same elements, in the
> same arrangement, with the same behavior** — not necessarily a pixel clone of a trademarked
> design. We match the *information architecture and interaction model*, and (for whitelabel) the
> *branded theme tokens*, not a competitor's protected trade dress.

---

## 3. Parity element map — main dashboard (MainMenuScene)

The dashboard's 43 cards, classified. **Parity** cards are the competitor-matching baseline;
**Advanced** cards are hidden in parity mode.

### Parity (visible in both modes — matches competing game/platform menus)

| Element | Purpose | Competing equivalent |
|---------|---------|----------------------|
| Classic Puzzle | Core play mode | Tetris "Marathon" |
| Modern SRS Puzzle | Core play mode (SRS) | Modern Tetris / Puyo |
| Interactive Tutorial | How to play | "How to Play" / Tutorial |
| Watch Last Replay | Replay playback | Replay viewer (Tetris Effect, etc.) |
| Play Multiplayer Puzzle | Online versus | "Multiplayer" / "Tetr.io rooms" |
| Multiplayer Lobby | Matchmaking / rooms | Lobby browser |
| Online Account & Sync | Account + cloud save | Sign-in / cloud sync |
| Global Leaderboard | Worldwide rankings | Leaderboards |
| Local High Scores | On-device high scores | High scores |
| ELO Rankings & Tiers | Competitive rating | Ranked / ELO ladder |
| Achievements & Badges | Meta progression | Achievements / trophies |
| Settings & Options | Options control center | Settings |
| Help & Controls Manual | Reference | Help / Controls |
| **Display Mode — Parity ⇄ Innovation** | The switch itself | (our parity framework control) |

### Advanced (hidden in parity mode — beyond competition / unique to us)

| Element | Why it's beyond / unique |
|---------|--------------------------|
| MMO World (TOWNYUU) | Persistent shared MMO world |
| Play RPG Story Engine | Branching RPG narrative engine |
| Play Custom Rule Puzzle | Fully programmable custom game rules |
| Share Replay Link | Deep-link replay sharing |
| Arena Battle, Demo Turn-Based Battle, Boss Rush Gauntlet | Puzzle-combat hybrid battle systems |
| Fishing Mini-Game | Side mini-game |
| Inventory & Equipment, Merchant Shop & Trading, Skill Tree, Crafting & Synthesis | Full RPG economy/progression |
| Save / Load Slots | Multi-slot RPG save system |
| Co-op Party Manager, Tournament Brackets | Deep social/competitive tooling |
| Active Quest Log, Story & Lore Journal, World Map Overview, Creature Bestiary | RPG world codex |
| Custom Game Rule Editor, World Database Editor, Pixel Sprite Editor, Event Sheet Editor, Game Sequence Editor | In-game authoring toolchain (platform-grade) |
| Hetzner Cloud Status | Live infra telemetry |
| WebGPU Compute Demo, Audio FFT Visualizer, Engine Stress Benchmark, nD Handheld & Spatial Demo | Engine/tech showcases |

---

## 4. How the switch is wired (implementation)

- **`src/shared/UIParity.ts`** — the mode store (`parity`/`innovation`), persistence, `toggle()`,
  `visible(tier)`, and a change subscription. Dependency-free so any surface can gate from it.
- **`MainMenuScene`** — each `MenuItem` carries `tier` and optional `requires` (surface
  capabilities). The card build filters through the composite gate
  `UISurface.allows(UIParity.visible(tier ?? 'parity'), requires ?? [])`. Toggling rebuilds
  the layout (`buildLayout()`). Compact surfaces cap density at 2 columns; whitelabel
  BrandTokens swap the header `logoText` / accent.
- **`src/shared/UISurface.ts`** — the surface/capability gate: resolves WHICH customer-facing
  surface we are on (web | wrapped mobile app | Electron shell | whitelabeled branded page) and
  WHAT it can do (`touch` HUD, `compact` density, `haptics`, `branding` tokens, `full-bleed`
  canvas). One source of truth for the Settings "Mobile Touch HUD Override" (`mobile-mode-override`),
  the explicit Surface Profile cycle (`bobsgame_surface_override`), and whitelabel BrandTokens
  (`bobsgame_brand`). Composite gate: `UISurface.allows(UIParity.visible(tier), requiredCaps)`.
- Extending to **mobile / whitelabel**: the same `UIParity.visible()` gate applies to any surface.
  Whitelabel branded pages additionally swap **theme tokens** (color/typography/logo) only — the
  parity/innovation element set is identical across brands.

---

## 5. Variation & evolution (why this is also our UX lab)

Because every element exists in **both** a competitor-matching form and our enhanced form, parity
becomes the scaffolding for deliberate exploration:

1. Implement the *same* element our way and their way → learn which layout is clearer.
2. A/B the two in Innovation mode; keep what wins.
3. Reorder/prioritize so the **most-used, highest-value** elements lead (repeatedly, per surface).
4. Only once an alternative clearly beats the competitor form does it become the new **parity**
   default.

The classification above is a **living map** — adjust any card's `tier` as we refine what counts
as "the competitor baseline" per surface, and extend the element map surface-by-surface (puzzle
game → platform → editor → mobile → whitelabel).
