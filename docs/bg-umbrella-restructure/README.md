# bg Umbrella Restructure — Preserved Doc Work (2026-12-08)

These are the restructured `bg` super-repo root docs, preserved here because the
`bg` umbrella git repository has **unrecoverable object corruption** (487 missing/
invalid objects; a subtree under `steamworks_sdk_164/` is absent, so `git status`,
`git diff`, and tree-builds all fail). The files are intact on disk in `../..` but
cannot be committed to the `bg` repo until it is re-cloned.

**To restore into `bg` once it is healthy:** copy these files to `C:/Users/hyper/workspace/bg/`.

## What changed in this restructure
- **`DOCUMENTATION_INDEX.md`** (new) — master navigation: canonical vs historical map,
  version governance, memory stack, reading order, maintenance rules.
- **`VISION.md`** — fixed the strategic contradiction ("Three-Platform Deterministic Core"
  → web-canonical decision 2026-11-19); added READ-FIRST banner.
- **`README.md`** — fixed stale version (`2.1.100` retired) + "last commit 2026-11-08";
  pointed to bobsgameweb as canonical + DOCUMENTATION_INDEX.
- **`ROADMAP.md`** / **`TODO.md`** — removed duplicate conflicting version headers,
  marked umbrella logs historical, pointed to bobsgameweb/ as canonical.
- **`VERSION.md`** — clarified it is the retired workspace-bundle number, NOT the product
  version (canonical = `bobsgameweb/VERSION.md`).
- **`PROJECT_MEMORY.md`** / **`SUBMODULE_DASHBOARD.md`** — added HISTORICAL banners.
- **`SUBMODULE_INVENTORY.md`** — was corrupt (one line); rebuilt as a pointer to
  STRUCTURAL_MAP.md + quick submodule reference.
