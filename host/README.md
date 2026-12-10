# opencelld

Host daemon for OpenCell-OS. Standard library only — no pip packages required.

```bash
# development (serves the shell at http://127.0.0.1:8642/)
python3 host/opencelld.py --shell shell

# production (installed by the ISO)
python3 /opt/opencell/host/opencelld.py
```

## Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/status` | system, RPCS3, DS4, network, storage |
| `GET` | `/api/games` | scanned game library |
| `POST` | `/api/launch` | `{"id": "BLUS30443"}` or `"rpcs3"` |
| `POST` | `/api/install-pkg` | `{"path": "/media/usb/game.pkg"}` |
| `GET/POST` | `/api/settings` | read / merge settings |
| `GET` | `/api/themes` | installed themes |
| `POST` | `/api/themes/install` | `{"path": "/media/usb/theme.p3t"}` |
| `POST` | `/api/themes/apply` | `{"name": "Midnight"}` |
| `POST` | `/api/pad/led` | `{"rgb": [255,0,0], "player": 2}` |
| `POST` | `/api/pad/rumble` | `{"strength": 0.7}` |
| `POST` | `/api/power` | `{"action": "shutdown" \| "reboot" \| "sleep"}` |
| `POST` | `/api/browser` | `{"url": "https://..."}` |

The daemon binds to `127.0.0.1` only.

## DualShock 4

* Detection reads `/sys/class/input/*/device/name`.
* Battery comes from `/sys/class/power_supply/*/capacity`.
* Light bar is written through `multi_intensity` (kernel 5.14+), with a
  per-channel fallback.
* Rumble uses `python-evdev` when present; otherwise the API reports it as
  unavailable instead of failing.
