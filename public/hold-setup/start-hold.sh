#!/usr/bin/env bash
# Pixel — first open for holding a verified copy of the one crowned Earth.
# Fetches the public source, fetches a helper if this laptop needs it,
# prepares the folder, opens the button setup.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
PIN="$ROOT/CROWNED.json"
WANT_PREFIX="f1d193f62d54e982"
ARCHIVE_URL="https://github.com/MCFLAMINGO/pixel-chain-story/archive/refs/heads/main.zip"
WORK="${PIXEL_HOLD_WORK:-$HOME/pixel-hold}"
SRC="${PIXEL_HOLD_SRC:-$WORK/pixel-chain-story}"
DATADIR="${PIXEL_HOLD_DATADIR:-$WORK/pixel-data}"
BUN_HOME="${PIXEL_HOLD_BUN_HOME:-${BUN_INSTALL:-$HOME/.bun}}"
BUN_BIN=""

if [[ -f "$PIN" ]]; then
  WANT_PREFIX="$(sed -n 's/.*"genesisPrefix"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$PIN" | head -1)"
  ARCHIVE_URL="$(sed -n 's/.*"archive"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$PIN" | head -1)"
fi

echo "PIXEL — hold a verified copy"
echo "Genesis ${WANT_PREFIX}"
echo

download_to() {
  local url="$1"
  local dest="$2"
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL "$url" -o "$dest"
  elif command -v wget >/dev/null 2>&1; then
    wget -qO "$dest" "$url"
  else
    echo "Need curl or wget to download."
    return 1
  fi
}

extract_zip() {
  local zip="$1"
  local dest="$2"
  mkdir -p "$dest"
  if command -v unzip >/dev/null 2>&1; then
    unzip -q "$zip" -d "$dest"
  else
    python3 - "$zip" "$dest" <<'PY'
import sys, zipfile
zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])
PY
  fi
}

find_bun() {
  if command -v bun >/dev/null 2>&1; then
    BUN_BIN="$(command -v bun)"
    return 0
  fi
  if [[ -x "$BUN_HOME/bin/bun" ]]; then
    BUN_BIN="$BUN_HOME/bin/bun"
    return 0
  fi
  return 1
}

bun_release_asset() {
  local os arch musl=""
  os="$(uname -s)"
  arch="$(uname -m)"
  if [[ "$os" == "Linux" ]]; then
    if { command -v ldd >/dev/null 2>&1 && ldd --version 2>&1 | grep -qi musl; } || [[ -f /etc/alpine-release ]]; then
      musl="-musl"
    fi
  fi
  case "$os-$arch" in
    Linux-x86_64|Linux-amd64) echo "bun-linux-x64${musl}.zip" ;;
    Linux-aarch64|Linux-arm64) echo "bun-linux-aarch64${musl}.zip" ;;
    Darwin-x86_64) echo "bun-darwin-x64.zip" ;;
    Darwin-arm64) echo "bun-darwin-aarch64.zip" ;;
    *)
      echo "This computer cannot fetch the helper automatically."
      return 1
      ;;
  esac
}

fetch_bun() {
  local asset url tmp zip bun_found
  echo "Fetching a helper this laptop needs…"
  asset="$(bun_release_asset)"
  url="${PIXEL_HOLD_BUN_URL:-https://github.com/oven-sh/bun/releases/latest/download/${asset}}"
  tmp="$(mktemp -d)"
  zip="$tmp/bun.zip"
  if ! download_to "$url" "$zip"; then
    rm -rf "$tmp"
    echo "Could not fetch the helper this laptop needs. Check the internet and press the starter again."
    return 1
  fi
  extract_zip "$zip" "$tmp/extract"
  bun_found="$(find "$tmp/extract" -type f -name bun | head -1)"
  if [[ -z "$bun_found" ]]; then
    rm -rf "$tmp"
    echo "Could not fetch the helper this laptop needs. Check the internet and press the starter again."
    return 1
  fi
  mkdir -p "$BUN_HOME/bin"
  cp "$bun_found" "$BUN_HOME/bin/bun"
  chmod +x "$BUN_HOME/bin/bun"
  rm -rf "$tmp"
}

if ! find_bun; then
  fetch_bun
  if ! find_bun; then
    echo "Could not fetch the helper this laptop needs. Check the internet and press the starter again."
    exit 1
  fi
fi

mkdir -p "$WORK"

if [[ -f "$SRC/package.json" ]] && grep -q '"hold"' "$SRC/package.json"; then
  echo "Using Pixel folder $SRC"
else
  echo "Downloading Pixel…"
  TMP="$(mktemp -d)"
  ZIP="$TMP/pixel.zip"
  download_to "$ARCHIVE_URL" "$ZIP"
  extract_zip "$ZIP" "$TMP"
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
"$BUN_BIN" install

if [[ "${PIXEL_HOLD_PREPARE_ONLY:-}" == "1" ]]; then
  echo "Ready. Genesis ${WANT_PREFIX}"
  exit 0
fi

echo "Opening the buttons…"
exec "$BUN_BIN" run hold -- --datadir "$DATADIR"
