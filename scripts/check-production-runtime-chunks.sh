#!/bin/bash
set -eu

# Verify that critical lazy-loaded runtime chunks are discoverable from the live site.
#
# Usage:
#   FRONTEND_URL=https://bobsgame.com ./scripts/check-production-runtime-chunks.sh
#
# Optional:
#   REQUIRED_RUNTIME_CHUNKS='CustomGameEditorScene|AchievementsScene|WorldScene|WorldEditorScene|LobbyScene'
#   DISCOVERY_HOPS=3
#
# WHY multi-hop + sibling refs:
#   Vite emits dynamic imports as `./AchievementsScene-<hash>.js` (sibling path)
#   and dep maps as `assets/AchievementsScene-<hash>.js`. Critical scenes are
#   reachable only through lazy parents (MainMenuScene / PuzzleScene), so a
#   1-hop scan of the first 20 HTML scripts never sees them and false-rolls
#   back a good deploy. Discover across hops and both reference forms.

FRONTEND_URL="${FRONTEND_URL:-https://bobsgame.com}"
# Game HTML lives at /play/ since the Dec 18, 2026 site split (FIX ALL (f));
# assets still resolve from the webroot root via FRONTEND_URL.
GAME_URL="${GAME_URL:-${FRONTEND_URL%/}/play/}"
REQUIRED_RUNTIME_CHUNKS="${REQUIRED_RUNTIME_CHUNKS:-CustomGameEditorScene|AchievementsScene|WorldScene|WorldEditorScene|LobbyScene}"
DISCOVERY_HOPS="${DISCOVERY_HOPS:-3}"

TMP_HTML=$(mktemp)
TMP_SCAN=$(mktemp)
TMP_SEEN=$(mktemp)
TMP_NEXT=$(mktemp)
trap 'rm -f "$TMP_HTML" "$TMP_SCAN" "$TMP_SEEN" "$TMP_NEXT" "$TMP_NEXT.new" "$TMP_NEXT.discovered"' EXIT

echo "=== Checking production runtime chunks: $FRONTEND_URL ==="
curl -Lk --max-time 60 "$GAME_URL" -o "$TMP_HTML"

# Seed from every HTML JS reference (do not head -20: MainMenuScene is often
# past the 20th match and is the parent of required lazy scenes).
grep -o 'assets/[^"]*\.js' "$TMP_HTML" | sort -u > "$TMP_SEEN" || true
if [[ ! -s "$TMP_SEEN" ]]; then
  echo "[error] no JS asset references found in HTML"
  exit 1
fi

echo "[1/4] Initial JS assets from HTML ($(wc -l < "$TMP_SEEN" | tr -d ' ') refs)"
head -20 "$TMP_SEEN" || true

echo
echo "[2/4] Discovering lazy chunks across ${DISCOVERY_HOPS} hops"
: > "$TMP_SCAN"
: > "$TMP_NEXT"   # cumulative fetched set
for hop in $(seq 1 "$DISCOVERY_HOPS"); do
  # Fetch only refs we have not downloaded yet; TMP_SEEN is cumulative.
  comm -23 "$TMP_SEEN" "$TMP_NEXT" > "$TMP_NEXT.new" || true
  if [[ ! -s "$TMP_NEXT.new" ]]; then
    rm -f "$TMP_NEXT.new"
    echo "  hop ${hop}: nothing new to fetch"
    break
  fi
  fetch_count=$(wc -l < "$TMP_NEXT.new" | tr -d ' ')
  while IFS= read -r asset; do
    [[ -z "$asset" ]] && continue
    curl -Lk --max-time 60 "${FRONTEND_URL%/}/${asset}" >> "$TMP_SCAN" || true
    echo "$asset" >> "$TMP_NEXT"
  done < "$TMP_NEXT.new"
  rm -f "$TMP_NEXT.new"
  sort -u "$TMP_NEXT" -o "$TMP_NEXT"

  # Both reference forms Vite emits: dep-map `assets/foo.js` and sibling `./foo.js`.
  {
    grep -o 'assets/[A-Za-z0-9_.-]*\.js' "$TMP_SCAN" || true
    grep -o '\./[A-Za-z0-9_.-]*\.js' "$TMP_SCAN" | sed 's|^\./|assets/|' || true
  } | sort -u > "$TMP_NEXT.discovered" || true

  before=$(wc -l < "$TMP_SEEN" | tr -d ' ')
  sort -u "$TMP_SEEN" "$TMP_NEXT.discovered" -o "$TMP_SEEN"
  after=$(wc -l < "$TMP_SEEN" | tr -d ' ')
  added=$((after - before))
  echo "  hop ${hop}: fetched ${fetch_count} refs, discovered ${added} new (total seen ${after})"
  rm -f "$TMP_NEXT.discovered"
  if [[ "$added" -le 0 ]]; then
    break
  fi
done

if [[ ! -s "$TMP_SEEN" ]]; then
  echo "[error] no lazy chunk references discovered"
  exit 1
fi

echo
echo "[3/4] Discovered lazy-loaded chunks ($(wc -l < "$TMP_SEEN" | tr -d ' ') total)"
head -40 "$TMP_SEEN" || true

echo
echo "[4/4] Verifying required runtime chunk families"
IFS='|' read -r -a required <<< "$REQUIRED_RUNTIME_CHUNKS"
for family in "${required[@]}"; do
  match=$(grep -m1 "assets/${family}-.*\.js" "$TMP_SEEN" || true)
  if [[ -z "$match" ]]; then
    echo "[error] missing runtime chunk family: $family"
    exit 1
  fi

  echo "[ok] found runtime chunk: $match"
  chunk_size=$(curl -Lk --max-time 60 --silent "${FRONTEND_URL%/}/${match}" | wc -c | tr -d ' ')
  if [[ "$chunk_size" -le 0 ]]; then
    echo "[error] runtime chunk fetched empty: $match"
    exit 1
  fi
  echo "     fetched bytes: $chunk_size"
done

echo
echo "=== Production runtime chunk check complete ==="
