# OpenCell-OS

**Standalone PlayStation 3-style Linux console OS for PC**
*Независимый проект. Не связан с Sony Interactive Entertainment.*

[![Release](https://img.shields.io/badge/Release-v0.1.0-0070D1?style=for-the-badge&logo=playstation&logoColor=white)](../../releases/latest)
[![Status](https://img.shields.io/badge/Status-Early%20Beta%20(WIP)-D97706?style=for-the-badge)](../../issues)
[![x86_64](https://img.shields.io/badge/64--bit-x86__64%20(RPCS3)-00439C?style=for-the-badge)](../../releases/latest)
[![Debian](https://img.shields.io/badge/Base-Debian%2013%20Trixie-A81D33?style=for-the-badge&logo=debian&logoColor=white)](https://www.debian.org/)
[![RPCS3](https://img.shields.io/badge/RPCS3-GPL--2.0--or--later-10B981?style=for-the-badge&logo=gnu&logoColor=white)](rpcs3/)
[![DualShock 4](https://img.shields.io/badge/DualShock%204-USB%20%2B%20Bluetooth-2563EB?style=for-the-badge&logo=playstation&logoColor=white)](#dualshock-4--dualsense)

Загружается прямо с USB-флешки или ставится на SSD/HDD. Без рабочего стола, без браузерной обвязки — только консольная оболочка **CrossWave** в стиле XMB, встроенный **RPCS3** и менеджер homebrew.

[Скачать](#доступные-iso) · [DualShock 4](#dualshock-4--dualsense) · [Скриншоты](#скриншоты) · [Требования](#системные-требования) · [Установка](#как-записать-и-установить-iso) · [Игры](#как-устанавливать-и-запускать-игры-ps3) · [Темы](#темы-ps3-p3t--zip)

> **Early Beta:** проект очень ранний. Ожидайте баги, недоделанные функции и несовместимости. Перед установкой на основной диск обязательно протестируйте в **Live USB («Test Now»)** или в VirtualBox и сделайте бэкап.

---

## Доступные ISO

| Редакция | Файл | Архитектура | Что внутри |
|---|---|---|---|
| **64-bit (рекомендуется)** | `OpenCell-OS-x86_64.iso` | `x86_64` (BIOS + 64-bit UEFI) | Полная оболочка CrossWave + предустановленный **RPCS3** (`rpcs3-compat`), `pkg2zip`, **OpenHEN**, поддержка **DualShock 4** |
| **32-bit (старые ПК)** | `OpenCell-OS-i386.iso` | `i386 PAE` (BIOS + 32-bit UEFI) | Только оболочка, приложения, браузер, темы и медиа. *Игры PS3 требуют 64-битной сборки: RPCS3 не имеет 32-битной версии.* |

> Всегда сверяйте **SHA-256** скачанного ISO со страницей [Releases](../../releases/latest).

---

## Возможности

- **Родная консольная оболочка CrossWave** — загрузка сразу в интерфейс в стиле XMB: плавная волна, сплэш, профили, категории, быстрые меню, экранная клавиатура (OSK) и звуковые эффекты.
- **DualShock 4 из коробки** — USB и Bluetooth, подсветка P1–P4, тачпад, гироскоп, батарея, вибро, авто-маппинг в RPCS3. *(Подробности ниже.)*
- **DualShock 3 / Sixaxis, DualSense** — тоже поддерживаются через `hid-sony` / `hid-playstation`.
- **Предустановленный RPCS3** — готовый к запуску эмулятор PS3 + `rpcs3-compat` с безопасным фолбэком Vulkan → OpenGL и профилями совместимости.
- **OpenHEN** — менеджер homebrew в стиле webMAN/multiMAN: установка `.pkg`, `.iso`, папок `PS3_GAME`, плагины, читы, FTP.
- **Автотюнинг производительности** — CPU governor `performance`, Turbo Boost, высокие частоты GPU, `zram` + swap, авто-переключение HDMI.
- **Приложения и настройки** — Wi-Fi/LAN, Bluetooth, разрешение и частота, PipeWire-аудио, вентиляторы, хранилище, галерея, браузер с блокировщиком рекламы, музыка, трофеи, темы, обновление системы.
- **Темы PS3** — `.p3t`, `.zip` и папки с `theme.xml`: обои, иконки, звуки, цвета фокуса.

---

## DualShock 4 / DualSense

Поддержка DualShock 4 встроена на трёх уровнях: ядро/udev, демон OpenCell и оболочка.

### Подключение

**USB (Plug & Play)**

1. Подключите DS4 кабелем micro-USB.
2. Через 1–2 секунды в правом верхнем углу появится значок контроллера с зарядом.
3. Назначьте игрока: **Настройки → Контроллеры → Назначить игрока** (или зажмите `PS` + `Options`).

**Bluetooth**

1. На PS3-оболочке откройте **Настройки → Bluetooth**.
2. Зажмите на DS4 **Share + PS** — световая панель начнёт быстро мигать.
3. Выберите `Wireless Controller` в списке — устройство спарится и переподключится автоматически.

Или из консоли:
```bash
ds4ctl pair          # интерактивное спаривание через bluetoothctl
ds4ctl status        # состояние, батарея, игрок, LED
```

### Что поддерживается

| Функция | USB | Bluetooth | Примечание |
|---|---|---|---|
| Кнопки / стики / курки | ✅ | ✅ | стандартный маппинг SDL2 / evdev |
| Вибро | ✅ | ✅ | через force-feedback |
| LED light bar | ✅ | ✅ | цвета игроков P1–P4 |
| Тачпад (клик) | ✅ | ✅ | клик = кнопка, координаты — в RPCS3 |
| Гироскоп / акселерометр | ✅ | ✅ | используется в RPCS3 при включении |
| Заряд батареи | ✅ | ✅ | индикатор в оболочке |
| Аудиовыход (наушники) | ⚠️ | ⚠️ | зависит от ядра; в RPCS3 не маршрутизируется |

### Цвета игроков (light bar)

| Игрок | Цвет | RGB |
|---|---|---|
| P1 | Синий | `0, 0, 255` |
| P2 | Красный | `255, 0, 0` |
| P3 | Зелёный | `0, 255, 0` |
| P4 | Розовый | `255, 105, 180` |

Смена игрока автоматически перекрашивает панель. Ручной режим:
```bash
ds4ctl led 1          # цвет игрока 1
ds4ctl led 255 0 0    # произвольный RGB
ds4ctl battery        # процент заряда
```

### Настройки в оболочке

**Настройки → Контроллеры:**
- вкл/выкл вибро;
- яркость light bar (0–100%);
- назначение игроков 1–4;
- тест кнопок и стиков;
- профиль маппинга для RPCS3 (DualShock 4 / DualSense / Xbox-раскладка).

### Технические детали

- udev-правила: [`scripts/udev/99-opencell-controllers.rules`](scripts/udev/99-opencell-controllers.rules) — `uaccess`, отключение wakeup-конфликтов, стабильные имена.
- Демон `opencelld` находит контроллеры через `/dev/input/event*` + `/sys/class/leds/*`, отдаёт состояние в оболочку по HTTP.
- RPCS3 получает DS4 напрямую через SDL2; отдельный слой не нужен.
- VID/PID: DS4 v1 `054c:05c4`, DS4 v2 `054c:09cc`, DualSense `054c:0ce6`, DS3 `054c:0268`.

---

## Архитектура

```mermaid
flowchart LR
    Boot["GRUB2 / Plymouth\n(BIOS & UEFI)"] --> Session["OpenCell Session\n(Xorg + Openbox + PipeWire + BlueZ)"]
    Session --> Shell["CrossWave Shell\n(XMB UI, темы, настройки, магазин)"]
    Shell <-->|HTTP / Local API| Daemon["opencelld\n(железо, драйверы, хранилище, сеть, DS4)"]
    Daemon -->|Process Exec| Emu["RPCS3 / rpcs3-compat\n(GPL-2.0-or-later)"]
    Emu --> Vulkan["Mesa ANV / RADV / NVIDIA\n(Vulkan 1.3)"]
    Daemon -->|evdev + sysfs LED| DS4["DualShock 4 / DualSense\n(USB / Bluetooth)"]
```

---

## Скриншоты

Добавьте свои снимки в [`screenshots/`](screenshots/) после первого запуска. Рекомендуемые имена:
`01-boot.png`, `02-setup.png`, `03-xmb.png`, `04-settings.png`, `05-controllers.png`.

---

## Системные требования

### 64-bit Edition (рекомендуется)

| Компонент | Минимум | Рекомендуется |
|---|---|---|
| **CPU** | 64-битный `x86_64`, 2+ ядра | 4+ ядра с AVX2 (Intel Haswell+ / AMD Ryzen) |
| **RAM** | 4 ГБ (`zram` + swap) | 8–16 ГБ+ (RPCS3 требователен к памяти) |
| **GPU** | GPU для интерфейса; **Vulkan 1.3** для игр | AMD RX / Vega / RDNA, Intel Iris Xe / Arc, NVIDIA GTX 900+ / RTX |
| **Хранилище** | 4 ГБ USB (8 ГБ+) / 32 ГБ SSD | 128 ГБ+ SSD / NVMe |
| **Загрузка** | Legacy BIOS / 64-bit UEFI (Secure Boot **выкл.**) | 64-bit UEFI, Secure Boot **выкл.** |

### 32-bit Legacy Edition

- 32-битный `x86` с **PAE**, 2–4 ГБ RAM, Legacy BIOS или 32-bit UEFI.
- Полная оболочка, темы, браузер, музыка, галерея. **Без эмуляции PS3.**

---

## Неподдерживаемое железо

- ARM / Apple Silicon (RPCS3 x86_64-only).
- GPU без Vulkan 1.3 — игры PS3 не запустятся, интерфейс работает.
- Secure Boot **включён** — проприетарные драйверы NVIDIA и загрузка не гарантируются.
- Некоторые Wi-Fi/BT-чипы требуют ручной установки прошивки (см. раздел драйверов).

---

## Как записать и установить ISO

### Шаг 1 — Скачать ISO
Возьмите `OpenCell-OS-x86_64.iso` со страницы [Releases](../../releases/latest).

### Шаг 2 — Записать на USB (4 ГБ+, лучше 8 ГБ+)

> ⚠️ Запись **стирает все данные** на флешке.

- **Windows — Rufus:** выберите ISO → **START** → при вопросе выберите **DD Image mode**.
- **Windows / macOS / Linux — balenaEtcher:** Flash from file → Select target → Flash.
- **Linux:**
  ```bash
  sudo dd if=OpenCell-OS-x86_64.iso of=/dev/sdX bs=4M status=progress oflag=sync
  ```

### Шаг 3 — BIOS/UEFI
1. Отключите **Secure Boot**.
2. При двойной загрузке с Windows отключите **Fast Startup**.
3. Загрузитесь с USB через Boot Menu (`F12` / `F11` / `F8` / `Esc`).

### Шаг 4 — Установка или Live-режим
- **Install OpenCell-OS to Main Drive (SSD/HDD)** — установка на внутренний диск (**стирает данные**), 1–4 минуты.
- **Test Now (Live USB)** — запуск из RAM без изменения диска; изменения сбрасываются после перезагрузки.

### Шаг 5 — Первый запуск
Язык → Wi-Fi/LAN → часовой пояс → профиль → **Start Now**. Если контроллер не подключён, навигация работает с клавиатуры.

---

## GPU, Wi-Fi и драйверы NVIDIA

- **Intel (UHD/Iris Xe/Arc)** и **AMD (RX/Vega/RDNA)** + Vulkan (`ANV`/`RADV`) — предустановлены.
- После подключения к сети демон сканирует GPU, Vulkan ICD, Wi-Fi/BT и предлагает **Install Remaining Drivers** (также **Настройки → Система → Драйверы**).
- Консоль драйверов: `Ctrl+Alt+F2`, логин `opencell` / `opencell`, затем:
  ```bash
  sudo opencell-drivers
  ```
- Для NVIDIA GTX/RTX **Secure Boot должен быть выключен**.

---

## Как устанавливать и запускать игры PS3

1. Скопируйте игру на USB (FAT32/exFAT/NTFS) в одном из видов:
   - папка с `PS3_GAME/PARAM.SFO` (образ диска, распакованный);
   - `.iso` образ;
   - homebrew `.pkg`.
2. Подключите USB — он смонтируется автоматически.
3. **Библиотека → Установить PKG** (`F3`) для `.pkg`, либо **Библиотека → Обновить** — игры появятся плитками.
4. Запуск — `×` / `Enter`.

> **Прошивка PS3.** RPCS3 требует официальную прошивку PS3 (`PS3UPDAT.PUP`), которую пользователь устанавливает сам через **Настройки → RPCS3 → Установить прошивку PS3**. Прошивка и игры **не поставляются** с OpenCell-OS.
>
> Поддерживаются только ваши собственные дампы игр и homebrew. Формат `.pkg` для PSN-контента требует валидного `.rap`-файла; для homebrew достаточно самого пакета.

---

## Темы PS3 (`.p3t` / `.zip`)

1. Скопируйте тему (`.p3t`, `.zip` или папку с `theme.xml`) на USB.
2. **Библиотека → Установить тему** или **Настройки → Темы → Установить**.
3. Тема появится в **Настройки → Темы** — обои, иконки, звуки и цвет фокуса.

---

## Управление

| Действие | Клавиатура | DS4 / DualSense |
|---|---|---|
| Навигация по категориям | `←` / `→` | D-Pad / левый стик |
| Навигация по пунктам | `↑` / `↓` | D-Pad / левый стик |
| Подтвердить | `Enter` | `×` |
| Назад | `Esc` / `Backspace` | `○` |
| Быстрое меню | `F1` | `PS` |
| Установить PKG | `F3` | — |
| Сменить игрока | `F5` | `PS` + `Options` |

---

## Безопасность и приватность

- В проекте **нет** малвари, телеметрии, майнеров и скрытого удалённого доступа.
- Сеть используется только когда вы сами подключаете Wi-Fi, открываете браузер, ставите пакеты `apt`, пользуетесь FTP или проверяете обновления.
- Демон слушает только `127.0.0.1`.
- Изменённые GPL-компоненты публикуются в [`rpcs3/`](rpcs3/) вместе с патчами и скриптами сборки.

Сообщения об уязвимостях — см. [SECURITY.md](SECURITY.md).

---

## Лицензии и правовая информация

- **Код OpenCell-OS** (оболочка, демон, скрипты сборки) — **MIT**, см. [LICENSE](LICENSE).
- **RPCS3** распространяется под **GPL-2.0-or-later**. OpenCell-OS запускает его как отдельный процесс без линковки; исходники и патчи — в [`rpcs3/`](rpcs3/).
- **Sony, PlayStation, PS3, XMB, DualShock** — товарные знаки Sony Interactive Entertainment. Проект не аффилирован с Sony и не содержит её проприетарных ассетов, прошивок или игр.
- Иконки и звуки оболочки — оригинальные, созданы для этого проекта.

---

## Благодарности

- [RPCS3](https://rpcs3.net/) — эмулятор PlayStation 3.
- [Debian](https://www.debian.org/) и [live-build](https://wiki.debian.org/DebianLive).
- [SDL2](https://www.libsdl.org/), [BlueZ](http://www.bluez.org/), [PipeWire](https://pipewire.org/).
- Вдохновение: OpenOrbis-OS (PS4-концепция).
