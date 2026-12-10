# Controls

## Keyboard

| Action | Key |
|---|---|
| Categories | `←` / `→` |
| Items | `↑` / `↓` |
| Confirm | `Enter` / `Space` |
| Back | `Esc` / `Backspace` |
| Quick menu | `F1` |
| Install PKG | `F3` |
| Next player (LED) | `F5` |

## DualShock 4 / DualSense

| Action | Controller |
|---|---|
| Categories | D-Pad `←` / `→`, left stick |
| Items | D-Pad `↑` / `↓`, left stick |
| Confirm | `×` |
| Back | `○` |
| Quick menu | `PS` |
| Controller screen | `Options` / touchpad click |
| Next player | `F5` (keyboard) or **Настройки → Световая панель DS4** |

### Connection

**USB:** plug the cable. The widget appears within a second or two.

**Bluetooth:**

1. Hold **Share + PS** until the light bar flashes rapidly.
2. **Настройки → Bluetooth → Спаривать DS4** (or `ds4ctl pair`).
3. Select `Wireless Controller`.

The controller reconnects automatically after sleep/reboot once paired and
trusted.

### Player colors

| Player | Color | RGB |
|---|---|---|
| P1 | Blue | 47, 123, 255 |
| P2 | Red | 255, 59, 59 |
| P3 | Green | 52, 211, 110 |
| P4 | Pink | 255, 105, 180 |

Change with **Настройки → Световая панель DS4**, the four dots on the
controller screen, `F5`, or:

```bash
ds4ctl led 2          # red
ds4ctl led 255 128 0  # custom
```

### Diagnostics

```bash
ds4ctl status     # connection, battery, LED nodes
ds4ctl battery
ds4ctl rumble 0.8
ds4ctl test       # evtest, requires evtest package
```

The controller screen inside the shell shows a live test: buttons light up as
you press them, sticks move, touchpad click and gyro presence are reported.

### RPCS3 mapping

RPCS3 uses SDL2 directly. In RPCS3: **Config → Input/Output → Handlers** and
choose `DualShock 4` (or `SDL`). The shell does not intercept input while a
game is running.

### Technical

* udev rules: `scripts/udev/99-opencell-controllers.rules`
* Kernel drivers: `hid-sony`, `hid-playstation`
* USB IDs: DS4 v1 `054c:05c4`, DS4 v2 `054c:09cc`, DualSense `054c:0ce6`,
  DS3 `054c:0268`
* Battery: `/sys/class/power_supply/*/capacity`
* Light bar: `/sys/class/leds/*` (`multi_intensity` when available)
