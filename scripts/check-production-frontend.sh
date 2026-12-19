#!/bin/bash
set -eu

# Verify the production frontend after cutover.
#
# Usage:
#   FRONTEND_URL=https://bobsgame.com EXPECTED_BACKEND=https://ws.bobsgame.com ./scripts/check-production-frontend.sh

FRONTEND_URL="${FRONTEND_URL:-https://bobsgame.com}"
# Game HTML lives at /play/ since the Dec 18, 2026 site split (FIX ALL (f));
# assets still resolve from the webroot root via FRONTEND_URL.
GAME_URL="${GAME_URL:-${FRONTEND_URL%/}/play/}"
EXPECTED_BACKEND="${EXPECTED_BACKEND:-}"

TMP_HTML=$(mktemp)
TMP_SCAN=$(mktemp)
TMP_SEEN=$(mktemp)
TMP_FETCHED=$(mktemp)
TMP_NEXT=$(mktemp)
trap 'rm -f "$TMP_HTML" "$TMP_SCAN" "$TMP_SEEN" "$TMP_FETCHED" "$TMP_NEXT" "$TMP_NEXT.new" "$TMP_NEXT.discovered"' EXIT

echo "=== Checking frontend: $FRONTEND_URL ==="
curl -Lk --max-time 20 "$GAME_URL" -o "$TMP_HTML"

echo "[1/4] Frontend HTML fetched"
head -40 "$TMP_HTML" || true

echo
echo "[2/4] Asset references present"
# Seed from every HTML JS reference — MainMenuScene / Config are often past the
# 20th match and hold the backend origin. head -20 here caused false rollbacks.
grep -o 'assets/[^"]*\.js' "$TMP_HTML" | sort -u > "$TMP_SEEN" || true
if [[ ! -s "$TMP_SEEN" ]]; then
  echo "[error] no JS asset references found in HTML"
  exit 1
fi
cat "$TMP_SEEN"

echo
if [[ -n "$EXPECTED_BACKEND" ]]; then
  # Scan eager HTML assets AND lazily-referenced chunks (3 hops).
  # SERVER_URL lives in lazy Config-*.js / MainMenuScene-*.js, not the initial payload —
  # scanning only the first 20 HTML assets produced false rollbacks.
  echo "[3/4] Scanning eager + lazy chunks for expected backend: $EXPECTED_BACKEND"
  : > "$TMP_SCAN"
  : > "$TMP_FETCHED"
  for pass in 1 2 3; do
    comm -23 "$TMP_SEEN" "$TMP_FETCHED" > "$TMP_NEXT.new" || true
    if [[ ! -s "$TMP_NEXT.new" ]]; then
      rm -f "$TMP_NEXT.new"
      break
    fi
    while IFS= read -r asset; do
      [[ -z "$asset" ]] && continue
      asset_url="${FRONTEND_URL%/}/${asset}"
      curl -Lk --max-time 20 "$asset_url" >> "$TMP_SCAN" || true
      echo "$asset" >> "$TMP_FETCHED"
    done < "$TMP_NEXT.new"
    rm -f "$TMP_NEXT.new"
    sort -u "$TMP_FETCHED" -o "$TMP_FETCHED"
    # Discover nested dynamic-import asset names from what we already fetched.
    # Vite emits both `assets/foo.js` (dep maps) and `./foo.js` (sibling imports).
    {
      grep -o 'assets/[A-Za-z0-9_.-]*\.js' "$TMP_SCAN" || true
      grep -o '\./[A-Za-z0-9_.-]*\.js' "$TMP_SCAN" | sed 's|^\./|assets/|' || true
    } | sort -u > "$TMP_NEXT.discovered" || true
    before=$(wc -l < "$TMP_SEEN" | tr -d ' ')
    sort -u "$TMP_SEEN" "$TMP_NEXT.discovered" -o "$TMP_SEEN"
    after=$(wc -l < "$TMP_SEEN" | tr -d ' ')
    rm -f "$TMP_NEXT.discovered"
    if [[ "$((after - before))" -le 0 ]]; then
      break
    fi
  done

  if grep -Fq "$EXPECTED_BACKEND" "$TMP_SCAN"; then
    echo "[ok] Expected backend origin found in deployed assets"
  else
    echo "[error] Expected backend origin not found in deployed assets"
    exit 1
  fi
else
  echo "[3/4] No EXPECTED_BACKEND provided; skipping backend-origin scan"
fi

echo
echo "[4/4] Frontend check complete"