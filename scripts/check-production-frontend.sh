#!/bin/bash
set -eu

# Verify the production frontend after cutover.
#
# Usage:
#   FRONTEND_URL=https://bobsgame.com EXPECTED_BACKEND=https://ws.bobsgame.com ./scripts/check-production-frontend.sh

FRONTEND_URL="${FRONTEND_URL:-https://bobsgame.com}"
EXPECTED_BACKEND="${EXPECTED_BACKEND:-}"

TMP_HTML=$(mktemp)
TMP_SCAN=$(mktemp)
TMP_SEEN=$(mktemp)
TMP_NEXT=$(mktemp)
trap 'rm -f "$TMP_HTML" "$TMP_SCAN" "$TMP_SEEN" "$TMP_NEXT"' EXIT

echo "=== Checking frontend: $FRONTEND_URL ==="
curl -Lk --max-time 20 "$FRONTEND_URL" -o "$TMP_HTML"

echo "[1/4] Frontend HTML fetched"
head -40 "$TMP_HTML" || true

echo
echo "[2/4] Asset references present"
ASSET_PATHS=$(grep -o 'assets/[^"]*\.js' "$TMP_HTML" | head -20 || true)
if [[ -z "$ASSET_PATHS" ]]; then
  echo "[error] no JS asset references found in HTML"
  exit 1
fi
printf '%s\n' "$ASSET_PATHS"

echo
if [[ -n "$EXPECTED_BACKEND" ]]; then
  # Scan eager HTML assets AND lazily-referenced chunks (2 hops).
  # SERVER_URL lives in lazy Config-*.js / MainMenuScene-*.js, not the initial payload —
  # scanning only the first 20 HTML assets produced false rollbacks.
  echo "[3/4] Scanning eager + lazy chunks for expected backend: $EXPECTED_BACKEND"
  : > "$TMP_SCAN"
  printf '%s\n' "$ASSET_PATHS" | sort -u > "$TMP_SEEN"
  for pass in 1 2 3; do
    while IFS= read -r asset; do
      [[ -z "$asset" ]] && continue
      asset_url="${FRONTEND_URL%/}/${asset}"
      curl -Lk --max-time 20 "$asset_url" >> "$TMP_SCAN" || true
    done < "$TMP_SEEN"
    # Discover nested dynamic-import asset names from what we already fetched.
    grep -o 'assets/[A-Za-z0-9_.-]*\.js' "$TMP_SCAN" | sort -u > "$TMP_NEXT" || true
    # Keep only names we have not fetched yet.
    comm -13 "$TMP_SEEN" "$TMP_NEXT" > "$TMP_NEXT.new" || true
    if [[ ! -s "$TMP_NEXT.new" ]]; then
      break
    fi
    mv "$TMP_NEXT.new" "$TMP_SEEN"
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