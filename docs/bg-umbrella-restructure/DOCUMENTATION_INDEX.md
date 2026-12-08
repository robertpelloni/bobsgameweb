# DOCUMENTATION INDEX — bob's game Omni-Workspace

> **This is the master orientation document for every human and AI agent entering the
> `bg` workspace.** Read this first. It tells you which documents are **canonical**
> (trust and follow them), which are **historical** (read for context, do not follow),
> and where the single source of truth lives for every fact that matters.
>
> **Last restructured:** 2026-12-08 · **Canonical product version:** `v3.1.11` (see below)

---

## 0. The One Thing to Know First

**`bobsgameweb` (TypeScript / PixiJS v8) is THE bob's game.** Decision recorded
2026-11-19 by Robert Pelloni. It is the only actively-developed engine and the only
thing deployed to production (`https://bobsgame.com`).

The **C++ (`okgame`) and Java (`bobsgameonlinejava`) engines are FROZEN port sources.**
They are mined for logic to port into the web build. **No parallel engine development
continues in them.** If you find yourself building a feature in C++ or Java, stop —
build it in `bobsgameweb` instead.

Everything else in this workspace (porting scripts, analysis docs, reference submodules)
exists to serve the single goal of making `bobsgameweb` the complete, definitive
bob's game.

---

## 1. Version Governance (Single Source of Truth)

There is **exactly one** authoritative version string. Do not invent version numbers.

| Fact | Source of truth | Current value |
|---|---|---|
| **Product version** | `bobsgameweb/VERSION.md` | **`v3.1.11`** |
| **Server version** | `bobsgameweb/server/VERSION.md` (mirrors root) | `v3.1.11` |
| **Deployed frontend** | `https://bobsgame.com` (healthz + bundle) | `v3.1.11` |
| **Deployed backend** | `https://ws.bobsgame.com/healthz` | `v3.1.10` |

**Rules (enforced by convention, follow them):**
1. `bobsgameweb/VERSION.md` is the **canonical** version file. It is read at build time
   by `vite.config.ts` (`__APP_VERSION__`), `src/main/index.ts`, and `server/index.js`.
2. Every version bump writes `bobsgameweb/VERSION.md` **first**, then syncs
   `bobsgameweb/server/VERSION.md`, then appears in the commit message (`vX.Y.Z: …`).
3. **`bg/VERSION.md` is NOT the product version.** The bg umbrella is an unversioned
   coordination workspace; its `VERSION.md` tracks the workspace bundle, not the game.
   The product version lives only in `bobsgameweb/`.
4. `okgame/VERSION.md` and `bobsgameonlinejava/VERSION.md` are frozen at their last
   port-source snapshots and are **not** the product version.

> ⚠️ **Known drift (correcting):** several bg-level docs (README, ROADMAP, TODO,
> PROJECT_MEMORY) historically referenced a `2.1.x` version line that predates the
> `v3.x` web-engine line. The `2.1.x` line is **retired**. Wherever you see it,
> read it as historical and defer to `bobsgameweb/VERSION.md`.

---

## 2. Canonical vs Historical Documents

Legend: **✅ CANONICAL** (follow it) · **📜 HISTORICAL** (context only) · **🗑️ OBSOLETE** (superseded — do not follow)

### 2.1 The Steering Set (read these to understand direction)

| Document | Status | What it's for |
|---|---|---|
| **`bobsgameweb/VISION.md`** | ✅ CANONICAL | **The product vision.** The definitive statement of what bob's game is and why. Start here for "what are we building." |
| **`bobsgameweb/ROADMAP.md`** | ✅ CANONICAL | Structural milestones + phase status for the web engine. |
| **`bobsgameweb/TODO.md`** | ✅ CANONICAL | Granular actionable tasks and completed-work log for the web engine. |
| **`bobsgameweb/IDEAS.md`** | ✅ CANONICAL | Feature-idea backlog (the "aggressive ideas" list). 9/10 shipped. |
| **`bobsgameweb/HANDOFF.md`** | ✅ CANONICAL | Session-to-session handoff. Read when resuming work. |
| **`bobsgameweb/MEMORY.md`** | ✅ CANONICAL | Web-engine codebase traits, API gotchas, conventions. |
| **`bg/VISION.md`** | ✅ CANONICAL (revised) | **Workspace-level** vision: the Omni-Engine ambition + the web-canonical strategy. Defers product detail to `bobsgameweb/VISION.md`. |
| **`bg/ROADMAP.md`** | 📜 HISTORICAL | Umbrella roadmap across all engines. Phases 1–2 are done; treat as the porting-effort record. |
| **`bg/TODO.md`** | 📜 HISTORICAL | Umbrella task log. Superseded day-to-day by `bobsgameweb/TODO.md`. |
| **`bg/MEMORY.md`** | ✅ CANONICAL | Workspace-wide patterns (deploy commands, PixiJS constraints, API shapes). Still accurate. |
| **`bg/PROJECT_MEMORY.md`** | 📜 HISTORICAL | Older narrative summary. Useful background; version refs are stale. |

### 2.2 Deployment & Operations (the live-ops runbook)

**Single current authority:**

| Document | Status | What it's for |
|---|---|---|
| **`bobsgameweb/DEPLOY.md`** | ✅ CANONICAL | **The deployment policy** (Hetzner Live-Only, no local servers). Start here for anything deploy-related. |
| **`bg/DEPLOY.md`** | ✅ CANONICAL | Workspace-level deploy + environment setup (mirrors the same policy). |

**Operational runbooks (2026-06-23 era — partially historical):**

| Document | Status | What it's for |
|---|---|---|
| `bobsgameweb/BACKEND_RECOVERY.md` | ✅ CANONICAL | Backend rollback / unhealthy-service recovery. Still valid. |
| `bobsgameweb/BACKUP_RESTORE.md` | ✅ CANONICAL | Backend mutable-state backup/restore. Still valid. |
| `bobsgameweb/MAINTENANCE_WINDOW_RUNBOOK.md` | ✅ CANONICAL | Backend restart orchestration. Still valid. |
| `bobsgameweb/POST_DEPLOY_CHECKLIST.md` | ✅ CANONICAL | Post-deploy verification. Still valid. |
| `bobsgameweb/HARDENING_CHECKLIST.md` | 📜 HISTORICAL | VPS hardening (done). Keep as reference. |
| `bobsgameweb/OPS_CHEATSHEET.md` | 📜 HISTORICAL | Command reference; verify against `DEPLOY.md` before use. |
| `bobsgameweb/HETZNER_SETUP.md` | 📜 HISTORICAL | One-time Hetzner provisioning (already provisioned). |
| `bobsgameweb/HETZNER_FIRST_DEPLOY.md` | 📜 HISTORICAL | First-deploy sequence (already done). |
| `bobsgameweb/BACKEND_DEPLOY.md` | 📜 HISTORICAL | Provider-neutral notes; superseded by `DEPLOY.md`. |
| `bobsgameweb/HETZNER_UNIFIED_STACK_STATUS.md` | 📜 HISTORICAL | Point-in-time stack snapshot. |
| `bobsgameweb/MYSQL_MIGRATION.md`, `POSTGRES_SHARED_SERVICES.md`, `REDIS_SHARED_SERVICES.md` | 📜 HISTORICAL | Data-store setup notes (services provisioned). |
| `bobsgameweb/WS_BACKEND_SETUP.md` | 🗑️ OBSOLETE | **DreamHost** subdomain setup. The stack is on Hetzner — this does not apply. Kept for archaeology only. |

### 2.3 Structure & Submodules

| Document | Status | What it's for |
|---|---|---|
| **`bobsgameweb/STRUCTURAL_MAP.md`** | ✅ CANONICAL | Repo + submodule + live-cloud topology. (Version stamp inside is stale — the structure is accurate.) |
| `bg/SUBMODULE_DASHBOARD.md` | 📜 HISTORICAL | Submodule/reference-library map (2026-04-29). |
| `bg/SUBMODULE_INVENTORY.md` | 🗑️ OBSOLETE | Corrupt (single line). Superseded by `STRUCTURAL_MAP.md`. |
| `bobsgameweb/SUBMODULES_ANALYSIS.md` | 📜 HISTORICAL | Submodule analysis. |
| `okgame/SUBMODULES.md` | 📜 HISTORICAL | C++ engine submodule tree (frozen). |

### 2.4 Porting & Analysis (why the code looks the way it does)

| Document | Status | What it's for |
|---|---|---|
| `bg/PLAN_PORTING_MODERNIZATION.md` | 📜 HISTORICAL | Original porting plan. |
| `bg/PLAN_REFACTORING.md` | 📜 HISTORICAL | Refactoring plan. |
| `bg/docs/analysis/*.md` | 📜 HISTORICAL | Editor-port, parity, GenAI, okgame-bobui strategies. |
| `bg/docs/ai/design/OMNI_ENGINE_SPEC.md` | 📜 HISTORICAL | Original Omni-Engine spec. |
| `bg/docs/ARCHITECTURE_MANIFESTO.md` | 📜 HISTORICAL | Architecture essay. |
| `bg/docs/LUA_API.md`, `SCRIPTS_INVENTORY.md` | 📜 HISTORICAL | Legacy C++ scripting/tools. |

### 2.5 Per-Agent Instruction Files

These follow `docs/UNIVERSAL_LLM_INSTRUCTIONS.md` (the workspace-wide agent charter).
Model-specific files hold **only** overrides and must defer to the universal file.

| Document | Status |
|---|---|
| `bg/docs/UNIVERSAL_LLM_INSTRUCTIONS.md` | ✅ CANONICAL (workspace agent charter) |
| `*/AGENTS.md`, `*/CLAUDE.md`, `*/GEMINI.md`, `*/GPT.md`, `*/copilot-instructions.md` | ✅ CANONICAL (per-model overrides; kept in every project) |

> ⚠️ The universal charter describes a **broader 100+ repo workspace** (aios, borg,
> itgmania, fwber, …). Within `bg`, scope it to the bob's game submodules. Its
> versioning rule says "VERSION file"; in `bg` we use **`VERSION.md`** (see §1).

---

## 3. The Memory Stack (which memory to trust)

There are several memory surfaces. They are layered, not competing:

| Layer | Location | Use |
|---|---|---|
| **Product codebase memory** | `bobsgameweb/MEMORY.md` | ✅ API gotchas, PixiJS constraints, conventions. **Read before touching web code.** |
| **Workspace memory** | `bg/MEMORY.md` | ✅ Deploy commands, cross-project patterns. |
| **Session handoff** | `bobsgameweb/HANDOFF.md` | ✅ What the last session did / next steps. |
| **Brain persistent memory** | `bobsgameweb/.memory/main.md` | 📜 Agent-memory tool output (stale at v3.0.36). Prefer the `.md` files above. |
| **Agent memory blocks** | `bobsgameweb/.pi/memory-blocks/` | 📜 Harness-internal. |
| **L2 vault (HyperNexus)** | via memory tools | ✅ Cross-session facts/decisions (query with `hypernexus_memory_search`). |

**Rule:** When a `.md` file is fresher than a memory-tool copy, **the file wins** — read it.

---

## 4. Suggested Reading Order

**A new human or agent joining the project:**
1. `bg/DOCUMENTATION_INDEX.md` (this file) — orientation
2. `bobsgameweb/VISION.md` — what we're building and why
3. `bg/VISION.md` — the web-canonical strategy and Omni-Engine ambition
4. `bobsgameweb/ROADMAP.md` + `bobsgameweb/TODO.md` — where things stand
5. `bobsgameweb/DEPLOY.md` — how it ships
6. `bobsgameweb/MEMORY.md` — codebase gotchas before writing code

**Resuming work after a break:**
1. `bobsgameweb/HANDOFF.md` — what just happened
2. `bobsgameweb/TODO.md` — current tasks
3. `bobsgameweb/VERSION.md` — confirm the version you're on

---

## 5. Maintenance Rules (keep this index true)

1. **When you add a doc**, classify it here (canonical / historical / obsolete).
2. **When a doc is superseded**, mark it `📜 HISTORICAL` or `🗑️ OBSOLETE` at the top
   with a pointer to its replacement — **do not delete** (archival value).
3. **When the version bumps**, update §1's table (canonical value + deployed values).
4. **Never** create a second source of truth for a fact already governed here — link to it.
5. Periodically reconcile: any doc dated **> 90 days** older than `bobsgameweb/VERSION.md`
   activity is a candidate for `📜 HISTORICAL`.
