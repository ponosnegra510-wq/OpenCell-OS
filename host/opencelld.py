#!/usr/bin/env python3
"""
opencelld — OpenCell-OS host daemon.

Responsibilities
  * scan PS3 game libraries (.iso, PS3_GAME folders, .pkg)
  * launch RPCS3 / rpcs3-compat as a separate process
  * DualShock 4 / DualSense: discovery, battery, light bar, rumble
  * power, browser, themes, settings, storage and network status

Runs on 127.0.0.1 only. Standard library only.
"""

import argparse
import glob
import json
import mimetypes
import os
import re
import shutil
import struct
import subprocess
import sys
import threading
import time
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

VERSION = "0.1.0"
BASE = Path(__file__).resolve().parent
HOME = Path.home()
CONFIG_DIR = HOME / ".config" / "opencell"
CONFIG_FILE = CONFIG_DIR / "config.json"
THEME_DIR = HOME / ".local" / "share" / "opencell" / "themes"
STATE_DIR = HOME / ".local" / "state" / "opencell"

DEFAULT_CONFIG = {
    "version": VERSION,
    "game_dirs": [
        str(HOME / "Games" / "PS3"),
        "/media",
        "/run/media",
        "/mnt",
    ],
    "theme": "default",
    "player": 1,
    "settings": {
        "resolution": "1920x1080",
        "audio": "pipewire",
        "performance": True,
        "rumble": True,
        "led_brightness": 80,
        "mapping": "ds4",
        "sound": True,
        "theme": "OpenCell Blue",
    },
    "rpcs3": "",
    "browser": "",
}

PAD_NAMES = ("Wireless Controller", "DualShock", "DualSense", "Sony Interactive")
PLAYER_RGB = [(47, 123, 255), (255, 59, 59), (52, 211, 110), (255, 105, 180)]

_lock = threading.Lock()
_games_cache = {"at": 0.0, "games": []}
_child = {"proc": None, "title": None}


# --------------------------------------------------------------------------- #
#  helpers
# --------------------------------------------------------------------------- #

def log(msg):
    sys.stderr.write("[opencelld] %s\n" % msg)
    sys.stderr.flush()


def read_text(path, default=""):
    try:
        return Path(path).read_text(encoding="utf-8", errors="ignore").strip()
    except OSError:
        return default


def write_text(path, value):
    try:
        Path(path).write_text(str(value), encoding="utf-8")
        return True
    except OSError:
        return False


def load_config():
    cfg = json.loads(json.dumps(DEFAULT_CONFIG))
    try:
        if CONFIG_FILE.exists():
            data = json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
            cfg.update({k: v for k, v in data.items() if k in cfg})
            if isinstance(data.get("settings"), dict):
                cfg["settings"].update(data["settings"])
    except (OSError, ValueError) as exc:
        log("config load failed: %s" % exc)
    return cfg


def save_config(cfg):
    try:
        CONFIG_DIR.mkdir(parents=True, exist_ok=True)
        CONFIG_FILE.write_text(json.dumps(cfg, indent=2), encoding="utf-8")
    except OSError as exc:
        log("config save failed: %s" % exc)


# --------------------------------------------------------------------------- #
#  PARAM.SFO
# --------------------------------------------------------------------------- #

def parse_sfo(path):
    """Minimal PSF/SFO parser. Returns dict of known string fields."""
    try:
        data = Path(path).read_bytes()
    except OSError:
        return {}
    if len(data) < 20 or data[:4] != b"\x00PSF":
        return {}
    try:
        _ver, key_start, data_start, count = struct.unpack_from("<IIII", data, 4)
        out = {}
        for i in range(count):
            off = 20 + i * 16
            if off + 16 > len(data):
                break
            key_off, fmt, length, _max_len, data_off = struct.unpack_from("<HHIII", data, off)
            k0 = key_start + key_off
            key = data[k0:data.find(b"\x00", k0)].decode("utf-8", "replace")
            raw = data[data_start + data_off:data_start + data_off + length]
            if fmt == 0x0404:  # UTF-8 string
                out[key] = raw.rstrip(b"\x00").decode("utf-8", "replace")
            elif fmt == 0x0402:  # integer
                out[key] = int.from_bytes(raw, "little")
        return out
    except (struct.error, ValueError):
        return {}


def game_id_from_name(name):
    m = re.search(r"\b([A-Z]{4}\d{5})\b", name)
    return m.group(1) if m else ""


# --------------------------------------------------------------------------- #
#  controllers (DualShock 4 / DualSense / DS3)
# --------------------------------------------------------------------------- #

def _input_name(event_name):
    return read_text("/sys/class/input/%s/device/name" % event_name)


def _controller_battery():
    values = []
    for cap in glob.glob("/sys/class/power_supply/*"):
        name = (read_text(os.path.join(cap, "name")) + " " + os.path.basename(cap)).lower()
        if any(k in name for k in ("sony", "controller", "dualshock", "dualsense", "wireless")):
            try:
                values.append(int(read_text(os.path.join(cap, "capacity"), "0")))
            except ValueError:
                pass
    return max(values) if values else None


def detect_controller():
    """Return the first connected Sony controller, or a disconnected record."""
    names = []
    for ev in sorted(glob.glob("/dev/input/event*")):
        nm = _input_name(os.path.basename(ev))
        if nm and any(k.lower() in nm.lower() for k in PAD_NAMES):
            names.append(nm)

    if not names:
        return {
            "connected": False,
            "name": "DualShock 4",
            "player": load_config().get("player", 1),
            "battery": None,
            "mode": "—",
            "led": list(PLAYER_RGB[load_config().get("player", 1) - 1]),
            "rumble": False,
            "touchpad": False,
            "gyro": False,
        }

    full = names[0]
    return {
        "connected": True,
        "name": "DualSense" if "dualsense" in full.lower() else ("DualShock 4" if "wireless" in full.lower() or "dualshock" in full.lower() else full),
        "player": load_config().get("player", 1),
        "battery": _controller_battery(),
        "mode": "USB" if _usb_connected() else "Bluetooth",
        "led": list(PLAYER_RGB[load_config().get("player", 1) - 1]),
        "rumble": True,
        "touchpad": "dualshock" in full.lower() or "wireless" in full.lower() or "dualsense" in full.lower(),
        "gyro": True,
    }


def _usb_connected():
    for dev in glob.glob("/sys/bus/usb/devices/*"):
        vid = read_text(os.path.join(dev, "idVendor"))
        if vid == "054c":
            return True
    return False


def _led_groups():
    """Return LED nodes that belong to a Sony controller."""
    groups = []
    for base in glob.glob("/sys/class/leds/*"):
        low = base.lower()
        if "054c" in low or "sony" in low or "dualshock" in low or "dualsense" in low:
            groups.append(base)
    return groups


def set_led(rgb, player=None):
    r, g, b = [max(0, min(255, int(x))) for x in (list(rgb) + [0, 0, 0])[:3]]
    ok = False
    for base in _led_groups():
        multi = os.path.join(base, "multi_intensity")
        if os.path.exists(multi):
            ok = write_text(multi, "%d %d %d" % (r, g, b)) or ok
            write_text(os.path.join(base, "brightness"), "255")
            continue
        for channel, val in (("red", r), ("green", g), ("blue", b)):
            node = os.path.join(base, channel)
            if os.path.exists(node):
                ok = write_text(node, str(val)) or ok
        bright = os.path.join(base, "brightness")
        if os.path.exists(bright):
            write_text(bright, "255")
    return {"ok": ok, "rgb": [r, g, b], "player": player, "reason": None if ok else "no Sony LED nodes found"}


def rumble(strength):
    """Best-effort rumble. Requires python-evdev in the image; otherwise no-op."""
    try:
        import evdev  # type: ignore
        from evdev import ecodes, ff
    except Exception:
        return {"ok": False, "reason": "python-evdev not installed"}

    try:
        for path in glob.glob("/dev/input/event*"):
            dev = evdev.InputDevice(path)
            if not any(k.lower() in dev.name.lower() for k in PAD_NAMES):
                continue
            if not dev.has(ecodes.EV_FF):
                continue
            effect = ff.Effect(
                ecodes.FF_RUMBLE, -1, 0,
                ff.Trigger(0, 0),
                ff.Replay(200, 0),
                ff.Rumble(strong_magnitude=int(0xFFFF * strength), weak_magnitude=int(0xFFFF * strength)),
            )
            eid = dev.upload_effect(effect)
            dev.write(ecodes.EV_FF, eid, 1)
            time.sleep(0.25)
            dev.erase_effect(eid)
            dev.close()
            return {"ok": True}
    except Exception as exc:  # pragma: no cover
        return {"ok": False, "reason": str(exc)}
    return {"ok": False, "reason": "no force-feedback controller"}


# --------------------------------------------------------------------------- #
#  games
# --------------------------------------------------------------------------- #

def game_dirs(cfg):
    out = []
    for raw in cfg.get("game_dirs", []):
        p = Path(raw)
        if raw in ("/media", "/run/media", "/mnt"):
            if p.exists():
                for sub in p.iterdir():
                    if sub.is_dir():
                        out.append(sub)
                        out.extend([x for x in sub.iterdir() if x.is_dir()][:16])
        elif p.exists():
            out.append(p)
    # de-duplicate, keep order
    seen, uniq = set(), []
    for p in out:
        try:
            key = str(p.resolve())
        except OSError:
            key = str(p)
        if key not in seen:
            seen.add(key)
            uniq.append(p)
    return uniq


def scan_games(cfg):
    now = time.time()
    if now - _games_cache["at"] < 8:
        return _games_cache["games"]

    games, seen = [], set()

    def add(entry):
        key = (entry["id"] or entry["title"]).lower()
        if key in seen:
            return
        seen.add(key)
        games.append(entry)

    for root in game_dirs(cfg):
        try:
            entries = sorted(root.iterdir(), key=lambda p: p.name.lower())
        except OSError:
            continue
        for entry in entries[:400]:
            try:
                if entry.is_file() and entry.suffix.lower() == ".iso":
                    title = entry.stem.replace("_", " ").replace(".", " ").strip()
                    add({
                        "id": game_id_from_name(entry.name) or entry.stem,
                        "title": title or entry.name,
                        "kind": "iso",
                        "path": str(entry),
                        "size": entry.stat().st_size,
                        "cover": None,
                    })
                elif entry.is_file() and entry.suffix.lower() == ".pkg":
                    add({
                        "id": game_id_from_name(entry.name) or entry.stem,
                        "title": entry.stem.replace("_", " "),
                        "kind": "pkg",
                        "path": str(entry),
                        "size": entry.stat().st_size,
                        "cover": None,
                    })
                elif entry.is_dir():
                    sfo = entry / "PS3_GAME" / "PARAM.SFO"
                    if not sfo.exists():
                        sfo = entry / "PS3_DISC.SFB"
                        sfo = entry / "PS3_GAME" / "PARAM.SFO"
                    if sfo.exists():
                        meta = parse_sfo(sfo)
                        add({
                            "id": meta.get("TITLE_ID") or game_id_from_name(entry.name) or entry.name,
                            "title": meta.get("TITLE") or entry.name,
                            "kind": "folder",
                            "path": str(entry),
                            "size": 0,
                            "cover": None,
                        })
            except OSError:
                continue

    games.sort(key=lambda g: g["title"].lower())
    _games_cache["at"] = now
    _games_cache["games"] = games
    return games


# --------------------------------------------------------------------------- #
#  emulator / apps
# --------------------------------------------------------------------------- #

def find_rpcs3(cfg):
    candidates = []
    if cfg.get("rpcs3"):
        candidates.append(cfg["rpcs3"])
    candidates.extend([
        "/opt/opencell/rpcs3/rpcs3-compat",
        "/opt/opencell/rpcs3/rpcs3.AppImage",
        str(HOME / "Applications" / "rpcs3.AppImage"),
    ])
    which = shutil.which("rpcs3")
    if which:
        candidates.append(which)
    for c in candidates:
        if c and os.path.exists(c) and os.access(c, os.X_OK):
            return c
    return None


def launch_game(cfg, gid):
    games = scan_games(cfg)
    game = next((g for g in games if g["id"] == gid or g["title"] == gid), None)

    if gid == "rpcs3":
        binary, target = find_rpcs3(cfg), None
        title = "RPCS3"
    elif game:
        binary, target, title = find_rpcs3(cfg), game["path"], game["title"]
    else:
        return {"ok": False, "error": "game not found", "id": gid}

    if not binary:
        return {"ok": False, "error": "RPCS3 is not installed", "hint": "run rpcs3/fetch-rpcs3.sh --install"}

    cmd = [binary]
    if target:
        cmd.append(target)

    env = dict(os.environ)
    env.setdefault("MANGOHUD", "0")
    env.setdefault("VK_ICD_FILENAMES", env.get("VK_ICD_FILENAMES", ""))

    try:
        proc = subprocess.Popen(
            cmd,
            cwd=str(Path(binary).parent),
            env=env,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
        )
    except OSError as exc:
        return {"ok": False, "error": str(exc)}

    with _lock:
        _child["proc"] = proc
        _child["title"] = title

    return {"ok": True, "pid": proc.pid, "title": title, "binary": binary}


def install_pkg(cfg, path):
    pkg = Path(path) if path else None
    if not pkg or not pkg.exists():
        return {"ok": False, "error": "path not found — pass the .pkg path"}
    if pkg.suffix.lower() != ".pkg":
        return {"ok": False, "error": "not a .pkg file"}

    tool = shutil.which("pkg2zip")
    if not tool:
        return {
            "ok": False,
            "error": "pkg2zip is not installed",
            "hint": "sudo apt install pkg2zip, or use Library → Install PKG on a decrypted package",
        }

    dest = Path(cfg["game_dirs"][0])
    dest.mkdir(parents=True, exist_ok=True)
    try:
        subprocess.run([tool, "-d", str(dest), str(pkg)], check=True,
                       stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=1800)
    except (subprocess.SubprocessError, OSError) as exc:
        return {"ok": False, "error": str(exc)}

    _games_cache["at"] = 0
    return {"ok": True, "installed": pkg.name, "dest": str(dest)}


def open_browser(cfg, url):
    candidates = [cfg.get("browser"), shutil.which("chromium"), shutil.which("chromium-browser"),
                  shutil.which("google-chrome"), shutil.which("firefox")]
    for c in candidates:
        if c and os.path.exists(c):
            try:
                subprocess.Popen([c, "--new-window", url or "about:blank"],
                                 stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                 start_new_session=True)
                return {"ok": True}
            except OSError:
                continue
    return {"ok": False, "error": "no browser found"}


def power(action):
    mapping = {
        "shutdown": ["systemctl", "poweroff"],
        "reboot": ["systemctl", "reboot"],
        "sleep": ["systemctl", "suspend"],
    }
    cmd = mapping.get(action)
    if not cmd or not shutil.which("systemctl"):
        return {"ok": False, "error": "power action not supported on this host"}
    try:
        subprocess.Popen(["sudo", "-n"] + cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        return {"ok": True, "action": action}
    except OSError as exc:
        return {"ok": False, "error": str(exc)}


# --------------------------------------------------------------------------- #
#  themes
# --------------------------------------------------------------------------- #

def list_themes():
    THEME_DIR.mkdir(parents=True, exist_ok=True)
    themes = []
    for d in sorted(THEME_DIR.iterdir()):
        if d.is_dir() and ((d / "theme.xml").exists() or (d / "theme.json").exists()):
            themes.append({"name": d.name, "path": str(d)})
    return themes


def install_theme(cfg, path):
    src = Path(path) if path else None
    if not src or not src.exists():
        return {"ok": False, "error": "theme path not found"}
    THEME_DIR.mkdir(parents=True, exist_ok=True)
    name = src.stem
    dest = THEME_DIR / name
    try:
        if src.is_dir():
            if dest.exists():
                shutil.rmtree(dest)
            shutil.copytree(src, dest)
        elif src.suffix.lower() in (".p3t", ".zip"):
            dest.mkdir(parents=True, exist_ok=True)
            with zipfile.ZipFile(src) as zf:
                for member in zf.namelist():
                    target = (dest / member).resolve()
                    if str(target).startswith(str(dest.resolve())):
                        zf.extract(member, dest)
        else:
            return {"ok": False, "error": "unsupported theme format"}
    except (OSError, zipfile.BadZipFile) as exc:
        return {"ok": False, "error": str(exc)}

    if not (dest / "theme.xml").exists() and not (dest / "theme.json").exists():
        return {"ok": False, "error": "theme.xml / theme.json missing"}
    return {"ok": True, "name": name, "path": str(dest)}


# --------------------------------------------------------------------------- #
#  system status
# --------------------------------------------------------------------------- #

def network_status():
    try:
        for iface in Path("/sys/class/net").iterdir():
            if iface.name == "lo":
                continue
            state = read_text(iface / "operstate")
            if state == "up":
                return {
                    "connected": True,
                    "type": "wifi" if (iface / "wireless").exists() else "ethernet",
                    "iface": iface.name,
                }
    except OSError:
        pass
    return {"connected": False, "type": "none", "iface": None}


def storage_status():
    try:
        usage = shutil.disk_usage(str(HOME))
        return {"total": usage.total, "free": usage.free, "used": usage.used}
    except OSError:
        return {"total": 0, "free": 0, "used": 0}


def status(cfg):
    proc = _child.get("proc")
    running = proc is not None and proc.poll() is None
    return {
        "version": VERSION,
        "hostname": os.uname().nodename if hasattr(os, "uname") else os.environ.get("COMPUTERNAME", "opencell"),
        "uptime": int(time.time() - _STARTED),
        "rpcs3": {"running": running, "title": _child.get("title") if running else None},
        "pad": detect_controller(),
        "network": network_status(),
        "storage": storage_status(),
        "theme": cfg.get("theme", "default"),
        "settings": cfg.get("settings", {}),
        "rpcs3_binary": find_rpcs3(cfg),
    }


# --------------------------------------------------------------------------- #
#  HTTP
# --------------------------------------------------------------------------- #

class Handler(BaseHTTPRequestHandler):
    server_version = "opencelld/" + VERSION
    cfg = None
    shell_dir = None

    def log_message(self, fmt, *args):
        sys.stderr.write("[opencelld] %s\n" % (fmt % args))

    # -- helpers ---------------------------------------------------------- #
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def _json(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self._cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        try:
            self.wfile.write(body)
        except BrokenPipeError:
            pass

    def _body(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return {}
        if length <= 0 or length > 4 * 1024 * 1024:
            return {}
        try:
            return json.loads(self.rfile.read(length).decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            return {}

    def _static(self, path):
        if not self.shell_dir:
            self._json({"error": "shell not configured"}, 404)
            return
        rel = path.lstrip("/") or "index.html"
        target = (Path(self.shell_dir) / rel).resolve()
        root = Path(self.shell_dir).resolve()
        if not str(target).startswith(str(root)) or not target.is_file():
            self._json({"error": "not found"}, 404)
            return
        data = target.read_bytes()
        ctype = mimetypes.guess_type(str(target))[0] or "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/javascript", "application/json"):
            ctype += "; charset=utf-8"
        self.send_response(200)
        self._cors()
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        try:
            self.wfile.write(data)
        except BrokenPipeError:
            pass

    # -- main ------------------------------------------------------------- #
    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        route = self.path.split("?")[0]
        if not route.startswith("/api/"):
            self._static(route)
            return

        cfg = self.cfg
        if route == "/api/status":
            # refresh player from config each call
            self._json(status(cfg))
        elif route == "/api/games":
            self._json({"games": scan_games(cfg)})
        elif route == "/api/themes":
            self._json({"themes": list_themes(), "active": cfg.get("theme")})
        elif route == "/api/settings":
            self._json({"settings": cfg.get("settings", {})})
        elif route == "/api/health":
            self._json({"ok": True, "version": VERSION})
        else:
            self._json({"error": "unknown endpoint"}, 404)

    def do_POST(self):
        route = self.path.split("?")[0]
        cfg = self.cfg
        body = self._body()

        if route == "/api/launch":
            self._json(launch_game(cfg, body.get("id", "")))
        elif route == "/api/install-pkg":
            self._json(install_pkg(cfg, body.get("path")))
        elif route == "/api/themes/install":
            self._json(install_theme(cfg, body.get("path")))
        elif route == "/api/themes/apply":
            cfg["theme"] = body.get("name", "default")
            save_config(cfg)
            self._json({"ok": True, "theme": cfg["theme"]})
        elif route == "/api/pad/led":
            rgb = body.get("rgb") or PLAYER_RGB[0]
            player = body.get("player")
            if player:
                cfg["player"] = max(1, min(4, int(player)))
                rgb = PLAYER_RGB[cfg["player"] - 1]
                save_config(cfg)
            self._json(set_led(rgb, player))
        elif route == "/api/pad/rumble":
            self._json(rumble(float(body.get("strength", 0.7))))
        elif route == "/api/settings":
            settings = body if isinstance(body, dict) else {}
            if isinstance(settings.get("settings"), dict):
                settings = settings["settings"]
            cfg.setdefault("settings", {}).update(settings)
            save_config(cfg)
            self._json({"ok": True, "settings": cfg["settings"]})
        elif route == "/api/power":
            self._json(power(body.get("action", "")))
        elif route == "/api/browser":
            self._json(open_browser(cfg, body.get("url", "about:blank")))
        else:
            self._json({"error": "unknown endpoint"}, 404)


_STARTED = time.time()


def main():
    ap = argparse.ArgumentParser(description="OpenCell-OS host daemon")
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=8642)
    ap.add_argument("--shell", default="", help="directory with the CrossWave shell (optional)")
    ap.add_argument("--games-dir", action="append", default=[], help="extra game directory")
    ap.add_argument("--print-config", action="store_true")
    args = ap.parse_args()

    cfg = load_config()
    if args.games_dir:
        cfg["game_dirs"] = args.games_dir + cfg["game_dirs"]
        save_config(cfg)

    if args.print_config:
        print(json.dumps(cfg, indent=2))
        return

    shell = args.shell
    if not shell:
        for candidate in (BASE.parent / "shell", Path("/opt/opencell/shell")):
            if candidate.is_dir():
                shell = str(candidate)
                break

    Handler.cfg = cfg
    Handler.shell_dir = shell or None

    server = ThreadingHTTPServer((args.host, args.port), Handler)
    log("version %s" % VERSION)
    log("listening on http://%s:%d" % (args.host, args.port))
    if shell:
        log("serving shell from %s" % shell)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        log("shutting down")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
