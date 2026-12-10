#!/usr/bin/env bash
# Optional: build RPCS3 from source with a baseline x86-64 target.
# This is slow (30–90 min) and needs a full build toolchain.
#
#   sudo ./build-rpcs3-compat.sh [tag]
set -euo pipefail

TAG="${1:-master}"
ROOT="$(cd "$(dirname "$0")" && pwd)"
WORK="${WORK:-$ROOT/build}"
SRC="$WORK/rpcs3-src"
OUT="$WORK/rpcs3-out"

[ "$(id -u)" = 0 ] || { echo "run as root (installs build deps)"; exit 1; }

apt-get update
apt-get install -y --no-install-recommends \
  build-essential cmake ninja-build git python3 pkg-config \
  libsdl2-dev libvulkan-dev vulkan-tools libavcodec-dev libavformat-dev \
  libavutil-dev libswscale-dev libswresample-dev libssl-dev zlib1g-dev \
  libpng-dev libpugixml-dev libusb-1.0-0-dev libhidapi-dev libudev-dev \
  qt6-base-dev qt6-base-dev-tools libqt6svg6-dev libxkbcommon-dev \
  libgl1-mesa-dev libegl1-mesa-dev libgles2-mesa-dev

mkdir -p "$WORK"
if [ ! -d "$SRC/.git" ]; then
  git clone --depth 1 --branch "$TAG" https://github.com/rpcs3/rpcs3.git "$SRC"
fi

cmake -S "$SRC" -B "$OUT" -G Ninja \
  -DCMAKE_BUILD_TYPE=Release \
  -DUSE_SYSTEM_LIBPNG=ON \
  -DUSE_SYSTEM_PUGIXML=ON \
  -DCMAKE_C_FLAGS="-march=x86-64 -mtune=generic -mno-avx -mno-avx2" \
  -DCMAKE_CXX_FLAGS="-march=x86-64 -mtune=generic -mno-avx -mno-avx2"

cmake --build "$OUT" -j"$(nproc)"

mkdir -p "$ROOT/app"
cp -a "$OUT/bin/rpcs3" "$ROOT/app/rpcs3" 2>/dev/null || cp -a "$OUT/rpcs3" "$ROOT/app/rpcs3"
printf 'built-from-source %s\n' "$TAG" > "$ROOT/app/VERSION"
echo "built: $ROOT/app/rpcs3"
echo "run with: $ROOT/rpcs3-compat"
