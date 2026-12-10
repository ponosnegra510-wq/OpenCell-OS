# Troubleshooting

## The ISO does not boot

* Disable **Secure Boot** in BIOS/UEFI.
* Write the ISO in **DD mode** (Rufus) — ISO mode often fails.
* Try another USB port; USB 2.0 ports are more reliable for old firmware.
* For NVIDIA GPUs add `nomodeset` at the GRUB prompt to reach the shell first.

## Black screen after the splash

1. Switch to a TTY: `Ctrl+Alt+F2`, login `opencell` / `opencell`.
2. Check the session:

```bash
systemctl status lightdm
journalctl -b -u lightdm --no-pager | tail -n 50
```

3. Start the shell manually:

```bash
DISPLAY=:0 /usr/local/bin/opencell-shell
```

4. If Chromium crashes, check `~/.xsession-errors` and
   `journalctl -b -p 3`.

## The shell shows “демо-режим”

The daemon is not reachable.

```bash
systemctl status opencelld
curl http://127.0.0.1:8642/api/health
journalctl -b -u opencelld --no-pager | tail -n 50
```

Restart it with `sudo systemctl restart opencelld`. In a dev checkout run
`python3 host/opencelld.py --shell shell`.

## DualShock 4 is not detected

1. USB: try another cable — many micro-USB cables are charge-only.
2. Check the kernel saw it:

```bash
dmesg | grep -i -E 'sony|dualshock|dualsense|054c'
ls /sys/class/input/event*/device/name
```

3. Reload udev rules:

```bash
sudo udevadm control --reload-rules
sudo udevadm trigger
```

4. Run `ds4ctl status`. If it reports “не найден”, the kernel driver did not
   bind; `sudo modprobe hid-sony` (DS3/DS4) or `hid-playstation` (DS4/DualSense).

5. Bluetooth: remove the old pairing and pair again:
   `bluetoothctl remove <MAC>`, then `ds4ctl pair`.

6. The light bar does not change: kernel 5.14+ exposes `multi_intensity`;
   older kernels use per-channel LEDs. Ensure your user is in the `input`
   group and the udev rule is installed.

## No sound

```bash
systemctl --user status pipewire wireplumber
wpctl status
```

The kiosk session starts PipeWire through the user D-Bus session. If you
switched to a TTY, run `systemctl --user start pipewire wireplumber`.

For HDMI audio select the output in **Настройки → Аудио** or with `pavucontrol`.

## Wi-Fi or Bluetooth firmware missing

```bash
sudo opencell-drivers
```

This scans the hardware and offers to install the matching Debian firmware
packages. A reboot is recommended afterwards.

## NVIDIA driver

Secure Boot must be off. Install `nvidia-driver` via `opencell-drivers`, reboot,
then verify:

```bash
nvidia-smi
vulkaninfo --summary | grep deviceName
```

## RPCS3 does not start

```bash
ls /opt/opencell/rpcs3/app
cat ~/.local/state/opencell/rpcs3.log
```

* “RPCS3 not found” → `sudo opencell-fetch-rpcs3` or
  `rpcs3/fetch-rpcs3.sh --install`.
* `SIGILL` / illegal instruction → the CPU lacks AVX2. Build RPCS3 with
  `rpcs3/build-rpcs3-compat.sh` (slow) or use a newer CPU.
* Vulkan errors → `vulkaninfo`; install `mesa-vulkan-drivers` /
  `nvidia-driver`.
* Missing firmware → **Игры → RPCS3 → Установить прошивку PS3**.

## Games do not appear

* Check the folder layout: `PS3_GAME/PARAM.SFO` or `.iso`.
* USB must be FAT32/exFAT/NTFS and auto-mounted.
* Press **Игры → Обновить библиотеку**.
* The daemon rescans at most every 8 seconds; wait a moment.

## Games run slowly

* Enable performance mode in settings, close the browser overlay.
* Use Vulkan, not OpenGL.
* RPCS3 is CPU-bound; 4+ fast cores are recommended.
* Software Vulkan (lavapipe) is not usable for games.

## Report a bug

Run `opencell-sysinfo` and attach the output to a GitHub issue.
