#!/usr/bin/env bash
# OpenCell-OS — build the ISO with Debian live-build.
#
#   sudo bash build/build-iso.sh                 # amd64, no RPCS3 download
#   sudo bash build/build-iso.sh --with-rpcs3    # bundle latest RPCS3
#   sudo ARCH=i386 bash build/build-iso.sh       # experimental 32-bit shell
#
# Requirements: Debian/Ubuntu host or the provided Dockerfile, root, ~15 GB disk.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LB="$ROOT/build/live-build"
DIST="$ROOT/dist"
VERSION="0.1.0"
ARCH="${ARCH:-amd64}"
WITH_RPCS3="${WITH_RPCS3:-0}"
CLEAN="${CLEAN:-1}"

usage() {
  cat <<'EOF'
usage: build-iso.sh [options]

  --with-rpcs3     download the latest RPCS3 AppImage and bundle it
  --arch ARCH      amd64 (default) or i386
  --no-clean       do not run "lb clean --purge" first
  --clean          force a clean build (default)
  -h, --help       this help

environment: ARCH, WITH_RPCS3=1, CLEAN=0
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --with-rpcs3) WITH_RPCS3=1 ;;
    --arch) shift; ARCH="${1:?--arch needs a value}" ;;
    --no-clean) CLEAN=0 ;;
    --clean) CLEAN=1 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "unknown option: $1" >&2; usage; exit 2 ;;
  esac
  shift
done

[ "$(id -u)" = 0 ] || { echo "build-iso.sh must run as root (or inside Docker)" >&2; exit 1; }
command -v lb >/dev/null 2>&1 || { echo "live-build is not installed: apt install live-build" >&2; exit 1; }

case "$ARCH" in
  amd64) KERNEL=linux-image-amd64; BROWSER=chromium ;;
  i386)  KERNEL=linux-image-686-pae; BROWSER=epiphany-browser ;;
  *) echo "unsupported arch: $ARCH" >&2; exit 1 ;;
esac

echo "== OpenCell-OS $VERSION · $ARCH =="

if [ "$WITH_RPCS3" = 1 ]; then
  echo "== fetching RPCS3 =="
  bash "$ROOT/rpcs3/fetch-rpcs3.sh"
fi

echo "== staging shell =="
STAGE="$LB/config/includes.chroot/opt/opencell"
rm -rf "$STAGE"
mkdir -p "$STAGE"
cp -a "$ROOT/shell" "$STAGE/shell"
cp -a "$ROOT/host" "$STAGE/host"
cp -a "$ROOT/scripts" "$STAGE/scripts"
cp -a "$ROOT/themes" "$STAGE/themes"
cp -a "$ROOT/rpcs3" "$STAGE/rpcs3"
rm -f "$STAGE/rpcs3/rpcs3.env"
cp "$ROOT/LICENSE" "$STAGE/LICENSE"
printf '%s\n' "$VERSION" > "$STAGE/VERSION"

find "$STAGE/scripts" -maxdepth 1 -type f -exec chmod 755 {} \;
chmod 755 "$STAGE/rpcs3/fetch-rpcs3.sh" "$STAGE/rpcs3/rpcs3-compat" 2>/dev/null || true
chmod 755 "$STAGE/rpcs3/build-rpcs3-compat.sh" 2>/dev/null || true

echo "== generating package list =="
sed -e "s/@KERNEL@/$KERNEL/" -e "s/@BROWSER@/$BROWSER/" \
  "$LB/config/package-lists/opencell.list.chroot.in" \
  > "$LB/config/package-lists/opencell.list.chroot"

chmod +x "$LB/auto/config"
chmod +x "$LB/config/hooks/normal/"*.hook.chroot 2>/dev/null || true
chmod +x "$LB/config/includes.chroot/usr/local/bin/opencell-shell" 2>/dev/null || true
chmod 440 "$LB/config/includes.chroot/etc/sudoers.d/opencell" 2>/dev/null || true

cd "$LB"
if [ "$CLEAN" = 1 ]; then
  echo "== lb clean =="
  lb clean --purge || true
fi

echo "== lb config =="
./auto/config

echo "== lb build (this takes a while) =="
lb build 2>&1 | tee "$ROOT/build/build.log"

ISO=$(ls -1 live-image-*.hybrid.iso 2>/dev/null | head -n1 || true)
if [ -z "$ISO" ]; then
  echo "build finished but no ISO was produced — see build/build.log" >&2
  exit 1
fi

mkdir -p "$DIST"
OUT="$DIST/OpenCell-OS-$ARCH.iso"
mv "$ISO" "$OUT"
( cd "$DIST" && sha256sum "OpenCell-OS-$ARCH.iso" > "OpenCell-OS-$ARCH.iso.sha256" )

echo
echo "== done =="
echo "ISO:      $OUT"
echo "checksum: $OUT.sha256"
cat "$OUT.sha256"
