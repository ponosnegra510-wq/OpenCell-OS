# Building & development

Full ISO instructions live in [`build/README.md`](../build/README.md).

## Preview the shell without building an image

The shell is plain HTML/CSS/JS and runs in any modern browser.

**Option A — demo mode (no daemon)**

```bash
# open shell/index.html in a browser
```

Games, the DualShock 4 widget and dialogs use built-in mock data. This is the
fastest way to work on the UI.

**Option B — with the real daemon**

```bash
python3 host/opencelld.py --shell shell
# then open http://127.0.0.1:8642/
```

On Windows:

```powershell
python host\opencelld.py --shell shell
Start-Process http://127.0.0.1:8642/
```

The daemon serves the shell and exposes `/api/*`. On non-Linux hosts the
hardware endpoints degrade gracefully (no `/sys`), so the UI falls back to
demo values.

## Shell structure

```
shell/
├── index.html        # boot, setup, XMB, dialogs, controller screen
├── css/xmb.css       # layout, colors, transitions
└── js/
    ├── icons.js      # original SVG icon set
    ├── wave.js       # animated XMB wave (canvas)
    ├── audio.js      # synthesized UI sounds (WebAudio)
    ├── api.js        # daemon client + mock fallback
    └── app.js        # navigation, categories, dialogs, gamepad
```

### Adding a category

Edit the `CATS` array in `shell/js/app.js`:

```js
{
  id: 'mytab',
  label: 'Моя вкладка',
  icon: 'folder',              // key from icons.js
  items: () => [
    { label: 'Пункт', icon: 'play', action: () => toast('Привет') },
  ],
}
```

Categories render left-to-right; items render vertically under the active one.

### Adding an icon

Add an entry to the `P` object in `shell/js/icons.js` using a 24×24 stroke
path. `icon('name')` returns an `<svg>` string.

### Controller test screen

`Settings → Контроллеры` (or `F1 → Контроллеры`) opens the DS4 screen. It
shows live buttons, sticks, battery, connection type and lets you change the
light-bar color. It uses `navigator.getGamepads()`.

## Building the ISO

```bash
sudo bash build/build-iso.sh --with-rpcs3
```

Artifacts land in `dist/`:

```
OpenCell-OS-amd64.iso
OpenCell-OS-amd64.iso.sha256
```

## Testing in a VM

* 4 GB RAM minimum, 8 GB recommended.
* Enable 3D acceleration and Vulkan in VirtualBox/VMware if you want to try
  RPCS3; software Vulkan (lavapipe) is extremely slow.
* Use Live USB mode first; it never touches the virtual disk until you choose
  “Install”.

## Code style

* Shell: ES2017+, no frameworks, no build step.
* Daemon: Python 3.11+, standard library only.
* Scripts: POSIX `sh` where possible; `bash` only when needed.
