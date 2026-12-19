# site/ — the public web pages around the game

bobsgame.com serves three things from one webroot:

| URL | Source | What it is |
|-----|--------|-----------|
| `/` | `site/index.html` | Landing page (Robert's Dec 15, 2026 homepage ruling: honest in-development status, Play button, screenshots, nav). |
| `/play/` | **generated** by `scripts/build-play-page.mjs` from the built game page at deploy time | The game itself, plus a "← bobsgame.com home · Music" link. |
| `/music/` | `site/music/index.html` | The psytrance miniplayer page (Ajja / Jumpstreet sets) — relocated here Dec 15, 2026, not deleted. |
| `/assets/…`, data dirs | the vite build + public data | Shared by the game at `/play/` (absolute paths, so it runs from any prefix). |

## Why /play/ is generated, never hand-edited

On Dec 16, 2026 a routine game deploy overwrote the webroot `index.html`
(the landing page) with the game build, and the hand-maintained static
`/play/index.html` kept pointing at the previous build's hashed bundle —
which the deploy had deleted — so `/play/` hung on a black screen for two
days. Both failures had the same root cause: pages that lived only in the
webroot, outside the repo and the deploy path.

The durable structure (Dec 18, 2026, FIX ALL item (f)):

- The landing and music pages live HERE, in the repo.
- `scripts/deploy-frontend-hetzner.sh` reinstalls them on **every** deploy
  and regenerates `/play/` from the just-built game index
  (`scripts/build-play-page.mjs`), so a bundle-rotating deploy can never
  orphan it again.
- `scripts/deploy-with-rollback.sh` backs up and restores all three page
  files (plus `assets/`), and `scripts/verify-production-stack.sh` checks
  the landing page, `/music/`, and the game at `/play/` after every deploy.
