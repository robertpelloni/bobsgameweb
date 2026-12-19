#!/bin/bash
set -eu

# Upload the built bobsgameweb static frontend bundle (index.html + assets/)
# to the live Hetzner host (/srv/www/bobsgame.com) without re-uploading or
# deleting the multi-gigabyte static map/audio/lancedb directories on the VPS.
#
# Usage:
#   FRONTEND_HOST=5.161.250.43 FRONTEND_USER=root ./scripts/deploy-frontend-hetzner.sh
#
# Optional:
#   FRONTEND_REMOTE_PATH=/srv/www/bobsgame.com
#   FRONTEND_BUILD=1          # default 0, set to 1 to rebuild locally first
#   FRONTEND_FULL_SYNC=1      # default 0; set to 1 only to upload full dist/renderer/
#   BACKEND_URL=https://ws.bobsgame.com

FRONTEND_HOST="${FRONTEND_HOST:-5.161.250.43}"
FRONTEND_USER="${FRONTEND_USER:-root}"
FRONTEND_REMOTE_PATH="${FRONTEND_REMOTE_PATH:-/srv/www/bobsgame.com}"
FRONTEND_BUILD="${FRONTEND_BUILD:-0}"
FRONTEND_FULL_SYNC="${FRONTEND_FULL_SYNC:-0}"
BACKEND_URL="${BACKEND_URL:-https://ws.bobsgame.com}"
DEPLOY_PASSWORD_VALUE="${DEPLOY_PASSWORD:-}"
SSH_OPTS=(-o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null)

SSH_BASE=(ssh "${SSH_OPTS[@]}")
if [[ -n "$DEPLOY_PASSWORD_VALUE" ]] && command -v sshpass >/dev/null 2>&1; then
  SSH_BASE=(sshpass -p "$DEPLOY_PASSWORD_VALUE" ssh "${SSH_OPTS[@]}")
fi

# Local tar must be able to gzip. MSYS/Git-Bash tar execs gzip as a child and
# that child fails to start under some Windows launch contexts
# ("tar (child): gzip: Cannot exec"), which breaks the pipe and can leave the
# remote half-written. Windows' built-in bsdtar (C:\Windows\System32\tar.exe)
# has gzip compiled in and does not spawn a child, so prefer it when present.
if [[ -n "${WINTAR:-}" ]]; then
  TAR_CZ="$WINTAR"
elif [[ -x /c/Windows/System32/tar.exe ]]; then
  TAR_CZ=/c/Windows/System32/tar.exe
elif [[ -x /c/WINDOWS/System32/tar.exe ]]; then
  TAR_CZ=/c/WINDOWS/System32/tar.exe
else
  TAR_CZ=tar
fi
echo "tar_cz=$TAR_CZ"

if [[ "$FRONTEND_BUILD" == "1" ]]; then
  echo "=== Building frontend for Hetzner live backend: $BACKEND_URL ==="
  # npx vite build, NOT npm run build: the npm script chains tsc + the
  # Electron main-process build and its git-paging step errors on Windows.
  VITE_SERVER_URL="$BACKEND_URL" VITE_COPY_PUBLIC_DIR=false npx vite build
fi

if [[ ! -f "dist/renderer/index.html" ]]; then
  echo "[error] dist/renderer/index.html not found. Build first or set FRONTEND_BUILD=1."
  exit 1
fi

"${SSH_BASE[@]}" "$FRONTEND_USER@$FRONTEND_HOST" "mkdir -p '$FRONTEND_REMOTE_PATH/assets'"

if [[ "$FRONTEND_FULL_SYNC" == "1" ]]; then
  echo "=== Uploading FULL dist/renderer/ directory to Hetzner ==="
  # Never ship the server-side LanceDB vector memory (data/lancedb) to the public webroot — it is
  # AI/embeddings data the browser never fetches (the Node server reads it from data/lancedb).
  # The vite stripServerData() plugin also removes it post-build; this exclude is belt-and-braces.
  "$TAR_CZ" -C dist/renderer --exclude='lancedb' -czf - . | "${SSH_BASE[@]}" "$FRONTEND_USER@$FRONTEND_HOST" "tar xzf - -C '$FRONTEND_REMOTE_PATH'"
else
  echo "=== Uploading code bundle (index.html + assets/) to Hetzner ==="
  # Extract to a staging dir first, then swap the live files into place. A failed
  # pipe must never leave the live assets/ removed (see the 2026-06 webroot wipe).
  "$TAR_CZ" -C dist/renderer -czf - index.html assets | "${SSH_BASE[@]}" "$FRONTEND_USER@$FRONTEND_HOST" "set -e; rm -rf /tmp/fe-upload-$$; mkdir -p /tmp/fe-upload-$$; tar xzf - -C /tmp/fe-upload-$$; test -f /tmp/fe-upload-$$/index.html; test -d /tmp/fe-upload-$$/assets; cd '$FRONTEND_REMOTE_PATH'; rm -rf assets.prev index.html.prev; if [ -d assets ]; then mv assets assets.prev; fi; if [ -f index.html ]; then mv index.html index.html.prev; fi; mv /tmp/fe-upload-$$/assets assets; mv /tmp/fe-upload-$$/index.html index.html; rm -rf /tmp/fe-upload-$$; chmod 644 index.html; find assets -type f -exec chmod 644 {} +; find assets -type d -exec chmod 755 {} +"
  # The chmod pass above is load-bearing: tar preserves the build machine's
  # file modes, and a 660-mode bundle is unreadable by nginx/www-data (the
  # Dec 19, 2026 FIX ALL deploy shipped 660s and every asset 404'd until
  # chmod'd by hand).
fi

# === Site pages + durable /play/ (Dec 18, 2026, FIX ALL item (f)) ===
# The webroot root is a LANDING PAGE (site/index.html, in this repo) and the
# game lives at /play/. Every deploy must therefore, after uploading the game
# bundle + assets:
#   1. regenerate play/index.html from the JUST-BUILT game index
#      (scripts/build-play-page.mjs) — never a hand-maintained static copy;
#      the Dec 16, 2026 deploy rotated hashed bundle names and orphaned the
#      old static /play/ page on a 404'd bundle (two days of black screen);
#   2. (re)install the landing page at / and the music page at /music/ from
#      site/ in this repo — the Dec 16 deploy overwrote the landing page at
#      the root with the game index because it lived only in the webroot.
# Each replaced file keeps a .prev sibling, matching the assets/index swap.
echo "=== Installing site pages (/, /music/) + regenerated /play/ ==="
node ./scripts/build-play-page.mjs dist/renderer/index.html dist/play-page/index.html
rm -rf dist/site-stage
mkdir -p dist/site-stage/music dist/site-stage/play
cp site/index.html dist/site-stage/index.html
cp site/music/index.html dist/site-stage/music/index.html
cp dist/play-page/index.html dist/site-stage/play/index.html
"$TAR_CZ" -C dist/site-stage -czf - index.html music/index.html play/index.html | "${SSH_BASE[@]}" "$FRONTEND_USER@$FRONTEND_HOST" "set -e; rm -rf /tmp/fe-site-$$; mkdir -p /tmp/fe-site-$$; tar xzf - -C /tmp/fe-site-$$; cd '$FRONTEND_REMOTE_PATH'; mkdir -p play music; for f in index.html music/index.html play/index.html; do [ -f $f ] && cp -f $f $f.prev || true; cp -f /tmp/fe-site-$$/$f $f; done; chmod 644 index.html music/index.html play/index.html; rm -rf /tmp/fe-site-$$"

echo "=== Frontend upload complete ==="
echo "Remote path: $FRONTEND_USER@$FRONTEND_HOST:$FRONTEND_REMOTE_PATH"
