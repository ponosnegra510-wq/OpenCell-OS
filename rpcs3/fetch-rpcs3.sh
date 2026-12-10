#!/usr/bin/env bash
# OpenCell-OS — fetch the latest RPCS3 Linux release and unpack it locally.
#
#   ./fetch-rpcs3.sh                 # download + extract into ./app
#   ./fetch-rpcs3.sh --install       # also copy into /opt/opencell/rpcs3
#   ./fetch-rpcs3.sh --version 0.0.35
#
# RPCS3 is GPL-2.0-or-later. This script only downloads the official build;
# it does not modify it. See NOTICE.md.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
APP="$ROOT/app"
REPO="rpcs3/rpcs3-binaries-linux"
TAG=""
INSTALL=0

while [ $# -gt 0 ]; do
  case "$1" in
    --install) INSTALL=1 ;;
    --version) shift; TAG="${1:-}" ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
  esac
  shift
done

need() { command -v "$1" >/dev/null 2>&1 || { echo "missing dependency: $1" >&2; exit 1; }; }
need curl
need python3

if [ -n "$TAG" ]; then
  API="https://api.github.com/repos/$REPO/releases/tags/$TAG"
else
  API="https://api.github.com/repos/$REPO/releases/latest"
fi

echo "→ querying $API"
META=$(curl -fsSL -H 'Accept: application/vnd.github+json' "$API")

read -r RELEASE URL SHA_URL <<EOF
$(printf '%s' "$META" | python3 -c '
import json, sys
r = json.load(sys.stdin)
url = ""
sha = ""
for a in r.get("assets", []):
    n = a.get("name", "")
    if n.endswith(".AppImage"):
        url = a["browser_download_url"]
    if n.endswith(".AppImage.sha256") or n.endswith(".sha256"):
        sha = a["browser_download_url"]
print(r.get("tag_name", "unknown"), url or "-", sha or "-")
')
EOF

if [ "$URL" = "-" ] || [ -z "$URL" ]; then
  echo "No AppImage asset found in the release." >&2
  exit 1
fi

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

APPIMAGE="$TMP/rpcs3.AppImage"
echo "→ downloading $URL"
curl -fL --retry 3 --progress-bar -o "$APPIMAGE" "$URL"

if [ "$SHA_URL" != "-" ]; then
  echo "→ verifying sha256"
  EXPECTED=$(curl -fsSL "$SHA_URL" | awk '{print $1}' | head -n1)
  ACTUAL=$(sha256sum "$APPIMAGE" | awk '{print $1}')
  if [ -n "$EXPECTED" ] && [ "$EXPECTED" != "$ACTUAL" ]; then
    echo "checksum mismatch: expected $EXPECTED, got $ACTUAL" >&2
    exit 1
  fi
  echo "  ok $ACTUAL"
else
  echo "  (no checksum asset published — skipping verification)"
fi

chmod +x "$APPIMAGE"
rm -rf "$APP"
mkdir -p "$APP"
echo "→ extracting AppImage (no FUSE required)"
( cd "$TMP" && "$APPIMAGE" --appimage-extract >/dev/null )
cp -a "$TMP/squashfs-root/." "$APP/"
printf '%s\n' "$RELEASE" > "$APP/VERSION"
chmod +x "$APP/AppRun" 2>/dev/null || true

cat > "$ROOT/rpcs3.env" <<EOF2
OPENCELL_RPCS3_DIR=$APP
OPENCELL_RPCS3_VERSION=$RELEASE
EOF2

echo "→ RPCS3 $RELEASE ready in $APP"

if [ "$INSTALL" = 1 ]; then
  [ "$(id -u)" = 0 ] || { echo "--install needs root" >&2; exit 1; }
  DEST=/opt/opencell/rpcs3
  echo "→ installing to $DEST"
  mkdir -p "$DEST"
  rm -rf "$DEST/app"
  cp -a "$APP" "$DEST/app"
  cp -a "$ROOT/rpcs3-compat" "$DEST/rpcs3-compat"
  chmod +x "$DEST/rpcs3-compat"
  echo "installed: $DEST/rpcs3-compat"
fi
