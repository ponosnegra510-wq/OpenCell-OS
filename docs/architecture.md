# Architecture

OpenCell-OS is a Debian 12 (`bookworm`) image that boots straight into a
PlayStation 3-style console shell. There is no desktop environment: Xorg runs
Openbox, Openbox starts a kiosk browser, and everything you see is the
CrossWave shell served by the local daemon.

```mermaid
flowchart LR
    Boot["GRUB2 / Plymouth\n(BIOS & UEFI)"] --> Session["OpenCell session\nXorg + Openbox + PipeWire + BlueZ"]
    Session --> Shell["CrossWave shell\nHTML/CSS/JS kiosk"]
    Shell <-->|HTTP 127.0.0.1:8642| Daemon["opencelld\nPython, stdlib only"]
    Daemon -->|process exec| RPCS3["RPCS3 / rpcs3-compat\nGPL-2.0-or-later"]
    RPCS3 --> Vulkan["Mesa ANV / RADV / NVIDIA"]
    Daemon -->|evdev + sysfs| DS4["DualShock 4 / DualSense\nUSB & Bluetooth"]
```

## Components

| Component | Path | Language | Role |
|---|---|---|---|
| CrossWave shell | `shell/` | HTML/CSS/JS | XMB-style UI, categories, dialogs, controller screen |
| `opencelld` | `host/opencelld.py` | Python 3 (stdlib) | games, RPCS3 launch, DS4, power, themes, settings |
| RPCS3 wrapper | `rpcs3/rpcs3-compat` | POSIX shell | console defaults + Vulkanв†’OpenGL fallback |
| DS4 helper | `scripts/ds4ctl` | POSIX shell | status, battery, LED, pairing, rumble |
| udev rules | `scripts/udev/` | udev | permissions and autosuspend fixes |
| ISO build | `build/` | live-build | packages, hooks, kiosk session, Plymouth |
| Themes | `themes/` | `.p3t` / `.zip` / `theme.xml` | wallpapers, icons, sounds, colors |

## Boot sequence

1. GRUB loads the kernel and initrd (BIOS or UEFI; Secure Boot off).
2. Plymouth shows the OpenCell splash.
3. `live-boot` mounts the squashfs (or the installed root).
4. `lightdm` auto-logins the `opencell` user into the `opencell` session.
5. Openbox runs `/etc/xdg/openbox/autostart`, which starts
   `/usr/local/bin/opencell-shell`.
6. The shell waits for `http://127.0.0.1:8642/api/health`, then Chromium opens
   in kiosk mode at `http://127.0.0.1:8642/`.
7. `opencelld` answers the shell's API calls; the shell renders games, status
   and the DualShock 4 widget.

## Launching a game

```
shell (click tile)
  в†’ POST /api/launch {"id":"BLUS30443"}
    в†’ opencelld resolves path from the scan cache
      в†’ spawns /opt/opencell/rpcs3/rpcs3-compat <path>
        в†’ rpcs3-compat runs RPCS3 with --no-gui
          в†’ RPCS3 opens a fullscreen Vulkan window
```

The emulator is a separate process: crashing it never takes down the shell.

## DualShock 4 pipeline

```
USB / Bluetooth (BlueZ)
  в†’ kernel hid-sony / hid-playstation
    в†’ /dev/input/event*          (buttons, sticks, touchpad, gyro)
    в†’ /sys/class/leds/*          (light bar)
    в†’ /sys/class/power_supply/*  (battery)
      в†’ opencelld: detect_controller(), set_led(), rumble()
        в†’ GET /api/status        в†’ shell widget + controller screen
        в†’ POST /api/pad/led      в†’ light bar color P1вЂ“P4
```

RPCS3 reads the same controller directly through SDL2/HIDAPI, so no extra
mapping layer is required. The shell's controller screen uses the browser
Gamepad API for live button/axis visualization.

## Local API

All endpoints are documented in [`host/README.md`](../host/README.md).
The server binds to `127.0.0.1:8642` and sets CORS headers so the shell also
works when opened from `file://` during development.

## Security model

* No telemetry, no analytics, no remote access.
* The daemon is loopback-only.
* `opencelld` can launch games only from configured game directories.
* Passwordless sudo is limited to `systemctl poweroff/reboot/suspend`.
* Game launching and power actions are local-session actions, not network
  services.

## File locations (installed system)

```
/opt/opencell/
в”њв”Ђв”Ђ shell/            # CrossWave UI
в”њв”Ђв”Ђ host/             # opencelld.py + systemd unit
в”њв”Ђв”Ђ scripts/          # ds4ctl, drivers, tuning, sysinfo
в”њв”Ђв”Ђ rpcs3/            # AppRun + rpcs3-compat (downloaded)
в”њв”Ђв”Ђ themes/           # bundled themes
в””в”Ђв”Ђ VERSION
~/.config/opencell/config.json
~/.local/share/opencell/themes/
~/.local/state/opencell/rpcs3.log
```
