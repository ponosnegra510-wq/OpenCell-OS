# Changelog

All notable releases of **OpenCell-OS** are documented here.

## [v0.1.0] — First public scaffold

- Initial **CrossWave** console shell (XMB-style): animated wave, boot splash,
  first-run setup, categories, item bar, clock, profile, quick menu.
- Native **DualShock 4** support:
  - USB and Bluetooth (BlueZ) connection.
  - Player 1–4 light-bar colors (blue / red / green / pink).
  - Battery level, rumble, touchpad click, gyro passthrough.
  - `ds4ctl` helper and udev rules.
  - Controller widget and test screen in the shell.
- **RPCS3** integration: `rpcs3-compat` wrapper with Vulkan → OpenGL fallback,
  per-game profiles and optimized defaults.
- **OpenHEN** homebrew manager scaffolding: `.pkg`, `.iso`, `PS3_GAME` folders.
- **opencelld** host daemon: hardware, storage, games, themes, power, DS4.
- Debian 12 `live-build` ISO pipeline (BIOS + UEFI), auto-login console session,
  GL/DRM kiosk shell, performance tuning, zram/swap.
- Theming: `.p3t` / `.zip` / `theme.xml` extraction.
- Docs: architecture, build, games, themes, controls, troubleshooting.
