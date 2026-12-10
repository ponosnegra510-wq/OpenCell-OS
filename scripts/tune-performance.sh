#!/bin/sh
# OpenCell-OS — performance tuning at boot / manually.
# Safe to run repeatedly. Requires root.
set -u

[ "$(id -u)" = 0 ] || { echo "run as root"; exit 1; }

echo "== CPU governor =="
for gov in /sys/devices/system/cpu/cpu*/cpufreq/scaling_governor; do
  [ -w "$gov" ] && echo performance > "$gov" 2>/dev/null
done
for pref in /sys/devices/system/cpu/cpu*/cpufreq/energy_performance_preference; do
  [ -w "$pref" ] && echo performance > "$pref" 2>/dev/null
done
[ -w /sys/devices/system/cpu/intel_pstate/no_turbo ] && echo 0 > /sys/devices/system/cpu/intel_pstate/no_turbo 2>/dev/null
[ -w /sys/devices/system/cpu/amd_pstate/status ] && echo active > /sys/devices/system/cpu/amd_pstate/status 2>/dev/null

echo "== GPU clocks =="
for lvl in /sys/class/drm/card*/device/power_dpm_force_performance_level; do
  [ -w "$lvl" ] && echo high > "$lvl" 2>/dev/null
done
[ -w /sys/class/drm/card0/device/power_dpm_state ] && echo performance > /sys/class/drm/card0/device/power_dpm_state 2>/dev/null

echo "== zram + swap =="
if [ ! -e /sys/block/zram0 ]; then
  modprobe zram num_devices=1 2>/dev/null || true
fi
if [ -e /sys/block/zram0/disksize ] && ! swapon --show=NAME 2>/dev/null | grep -q zram0; then
  mem_kb=$(awk '/MemTotal/{print $2}' /proc/meminfo)
  size=$(( mem_kb * 1024 / 2 ))
  zstd=$(awk '/zstd/{print $1}' /proc/crypto 2>/dev/null | head -n1)
  if [ -n "$zstd" ] && [ -w /sys/block/zram0/comp_algorithm ]; then
    echo zstd > /sys/block/zram0/comp_algorithm 2>/dev/null || true
  fi
  echo "$size" > /sys/block/zram0/disksize 2>/dev/null || true
  mkswap /dev/zram0 >/dev/null 2>&1 && swapon -p 100 /dev/zram0 2>/dev/null || true
fi

echo "== sysctl =="
sysctl -w vm.swappiness=100 >/dev/null 2>&1 || true
sysctl -w vm.vfs_cache_pressure=50 >/dev/null 2>&1 || true
sysctl -w kernel.sched_autogroup_enabled=1 >/dev/null 2>&1 || true

echo "== done =="
