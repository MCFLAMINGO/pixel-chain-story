#!/usr/bin/env bash
# Pixel — first open for holding a verified copy of the one crowned Earth.
# Fetches the public source, prepares the folder, opens the button setup.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
PIN="$ROOT/CROWNED.json"
WANT_PREFIX="f1d193f62d54e982"
ARCHIVE_URL="https://github.com/MCFLAMINGO/pixel-chain-story/archive/refs/heads/main.zip"
WORK="${PIXEL_HOLD_WORK:-$HOME/pixel-hold}"
SRC="${PIXEL_HOLD_SRC:-$WORK/pixel-chain-story}"
DATADIR="${PIXEL_HOLD_DATADIR:-$WORK/pixel-data}"

if [[ -f "$PIN" ]]; then
  WANT_PREFIX="$(sed -n 's/.*"genesisPrefix"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$PIN" | head -1)"
  ARCHIVE_URL="$(sed -n 's/.*"archive"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$PIN" | head -1)"
fi

echo "PIXEL — hold a verified copy"
echo "Genesis ${WANT_PREFIX}"
echo

if ! command -v bun >/dev/null 2>&1; then
  echo "Bun is required. Install from https://bun.sh then run this starter again."
  echo "  curl -fsSL https://bun.sh/install | bash"
  exit 1
fi

mkdir -p "$WORK"

if [[ -f "$SRC/package.json" ]] && grep -q '"hold"' "$SRC/package.json"; then
  echo "Using Pixel folder $SRC"
else
  echo "Downloading Pixel…"
  TMP="$(mktemp -d)"
  ZIP="$TMP/pixel.zip"
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL "$ARCHIVE_URL" -o "$ZIP"
  elif command -v wget >/dev/null 2>&1; then
    wget -qO "$ZIP" "$ARCHIVE_URL"
  else
    echo "Need curl or wget to download Pixel."
    exit 1
  fi
  if command -v unzip >/dev/null 2>&1; then
    unzip -q "$ZIP" -d "$TMP"
  else
    python3 - "$ZIP" "$TMP" <<'PY'
import sys, zipfile
zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])
PY
  fi
  EXTRACTED="$(find "$TMP" -mindepth 1 -maxdepth 1 -type d | head -1)"
  rm -rf "$SRC"
  mv "$EXTRACTED" "$SRC"
  rm -rf "$TMP"
fi

if ! grep -q '"hold"' "$SRC/package.json"; then
  echo "This Pixel folder does not include the hold setup yet."
  exit 1
fi

cd "$SRC"
echo "Preparing the folder…"
bun install

if [[ "${PIXEL_HOLD_PREPARE_ONLY:-}" == "1" ]]; then
  echo "Ready. Genesis ${WANT_PREFIX}"
  exit 0
fi

echo "Opening the buttons…"
exec bun run hold -- --datadir "$DATADIR"
