# RPCS3 integration

OpenCell-OS does **not** ship RPCS3 sources or binaries inside this Git
repository. The ISO build downloads the official Linux AppImage from
[`rpcs3/rpcs3-binaries-linux`](https://github.com/rpcs3/rpcs3-binaries-linux)
and unpacks it into `/opt/opencell/rpcs3/app`.

## License

RPCS3 is free software under the **GNU General Public License, version 2.0 or
later (`GPL-2.0-or-later`)**.

OpenCell-OS starts RPCS3 as a separate user-space process (mere aggregation).
The proprietary shell and daemon are not linked against RPCS3. When the ISO is
built with RPCS3 included, the full GPL text and the exact upstream version are
placed next to the binary:

```
/opt/opencell/rpcs3/app/VERSION
/opt/opencell/rpcs3/COPYING
```

You can also download them yourself from the upstream repository at any time.

## Files here

| File | Purpose |
|---|---|
| `fetch-rpcs3.sh` | download, verify and unpack the latest official AppImage |
| `rpcs3-compat` | console wrapper: defaults + Vulkan → OpenGL fallback |
| `build-rpcs3-compat.sh` | optional, build RPCS3 locally with generic `x86-64` |
| `NOTICE.md` | this license note |

## Why `rpcs3-compat`?

The wrapper is a **launcher**, not a patched emulator:

* runs games with `--no-gui` when a game path is given;
* enables SDL HIDAPI so DualShock 4 / DualSense are picked up directly;
* sets sane Qt/X11/Mesa environment variables for a kiosk session;
* if RPCS3 exits immediately with a Vulkan error, it flips `Renderer` in
  `~/.config/rpcs3/config.yml` to OpenGL and retries once;
* restores your original config afterwards;
* writes a log to `~/.local/state/opencell/rpcs3.log`.

On CPUs without AVX2 the official AppImage may still refuse to start. In that
case build RPCS3 from source with `build-rpcs3-compat.sh`, which forces a
baseline `-march=x86-64` build. Expect lower performance.

## Firmware and games

RPCS3 needs a PS3 firmware image (`PS3UPDAT.PUP`) for many titles. OpenCell-OS
never includes firmware or games. Install your own dump via
**Settings → RPCS3 → Install Firmware**.
