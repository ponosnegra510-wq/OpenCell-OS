# Themes

OpenCell-OS accepts PS3-style themes and simple OpenCell theme folders.

## Supported formats

| Format | Notes |
|---|---|
| `.p3t` | PS3 theme package (ZIP-like container) |
| `.zip` | archive with `theme.xml` at the root |
| folder | directory containing `theme.xml` or `theme.json` |

## Install

1. Copy the theme to a USB drive.
2. **Настройки → Темы → Установить с USB**, or from a terminal:

```bash
opencell-theme ~/Downloads/MyTheme.p3t
```

The daemon extracts the archive into:

```
~/.local/share/opencell/themes/<name>/
```

It refuses archives that try to escape the destination directory
(zip-slip protection) and requires `theme.xml` or `theme.json`.

## Minimal theme

```
MyTheme/
├── theme.xml
├── theme.json      (optional, OpenCell metadata)
├── wallpaper.png   (optional)
└── icons/          (optional)
```

`theme.xml` is kept for PS3 compatibility; the shell only needs the folder to
be valid. `theme.json` is the OpenCell-specific metadata:

```json
{
  "name": "My Theme",
  "author": "you",
  "version": "1.0",
  "colors": {
    "accent": "#2f7bff",
    "glow": "#64d2ff",
    "background": "#04070f"
  },
  "wallpaper": "wallpaper.png",
  "sounds": true
}
```

Bundled example: [`themes/opencell-blue`](../themes/opencell-blue).

## Applying

**Настройки → Темы** lists installed themes. The selection is stored in
`~/.config/opencell/config.json` (`theme`) and sent to the daemon with
`POST /api/themes/apply`.

## Notes

* Dynamic PS3 themes with `.at3` audio and WebM backgrounds are only partially
  supported: static images and colors work, video backgrounds are planned.
* Theme files are user content; OpenCell-OS ships only original assets.
