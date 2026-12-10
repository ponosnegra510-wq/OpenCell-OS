# Build OpenCell-OS

The ISO is built with [Debian live-build](https://wiki.debian.org/DebianLive).
You need a Linux host (or Docker) with **root**, about **15 GB** of free disk
and a working network connection.

## Quick start (Debian / Ubuntu)

```bash
sudo apt-get update
sudo apt-get install -y live-build debootstrap syslinux isolinux xorriso \
  squashfs-tools mtools dosfstools grub-pc-bin grub-efi-amd64-bin grub-common \
  curl python3

sudo bash build/build-iso.sh
```

Result:

```
dist/OpenCell-OS-amd64.iso
dist/OpenCell-OS-amd64.iso.sha256
```

## Windows

live-build only runs on Linux, so Windows uses a Linux backend. The helper
script picks one automatically:

```powershell
powershell -ExecutionPolicy Bypass -File build\build.ps1            # WSL or Docker
powershell -ExecutionPolicy Bypass -File build\build.ps1 -WithRpcs3 # bundle RPCS3
powershell -ExecutionPolicy Bypass -File build\build.ps1 -Docker    # force Docker
```

* **WSL**: `wsl --install -d Debian` (admin, one reboot), then run the script.
  It installs the missing packages and calls `build/build-iso.sh` with `sudo`.
* **Fully unattended (this PC)**: `post-reboot-build.ps1` prepares a private
  Ubuntu WSL distro, installs the toolchain, builds the ISO and copies it to
  `dist\`. Register it once with `-Register`; it then runs by itself at the
  next logon. Progress goes to `build\post-reboot-build.log`.
* **Docker Desktop**: start it and pass `-Docker`. The container needs
  `--privileged` (the script adds it) because debootstrap/chroot run as root.
* Neither available? Use GitHub Actions (below) — no local Linux required.

The ISO lands in `dist\`. If the helper reports "No Linux backend found",
nothing on this PC can produce an ISO yet; install WSL/Docker or use CI.

## GitHub Actions (no local Linux)

`.github/workflows/build-iso.yml` runs on `ubuntu-24.04`, installs live-build
and uploads `dist/OpenCell-OS-amd64.iso` as a workflow artifact. Trigger it:

1. push this folder to a GitHub repository,
2. open **Actions → Build ISO → Run workflow**,
3. download the `OpenCell-OS-amd64` artifact when it finishes (~30–60 min).

Tagging `v*` also attaches the ISO and its SHA-256 to a GitHub release.

## Build with RPCS3 bundled

```bash
sudo bash build/build-iso.sh --with-rpcs3
```

This calls `rpcs3/fetch-rpcs3.sh`, downloads the official Linux AppImage,
verifies its SHA-256 (when published), unpacks it and includes it at
`/opt/opencell/rpcs3/app`.

## Docker

```bash
docker build -t opencell-builder -f build/Dockerfile .
docker run --rm --privileged -v "$PWD/dist:/src/dist" opencell-builder
```

## Layout

```
build/
├── build-iso.sh                  # entry point (Linux)
├── build.ps1                     # Windows helper: WSL / Docker
├── Dockerfile
└── live-build/
    ├── auto/config               # lb config wrapper
    └── config/
        ├── package-lists/        # package selection
        ├── hooks/normal/         # chroot configuration
        └── includes.chroot/      # files copied into the image
            ├── etc/              # lightdm, openbox, sudoers, plymouth
            ├── usr/local/bin/    # opencell-shell
            └── usr/share/        # xsessions, plymouth theme
```

The build script stages `shell/`, `host/`, `scripts/`, `themes/` and `rpcs3/`
into `/opt/opencell` inside the image, then runs live-build.

## 32-bit legacy edition

```bash
sudo ARCH=i386 bash build/build-iso.sh
```

RPCS3 has no 32-bit build, so the i386 image is a shell/media-only edition
using Epiphany instead of Chromium. Treat it as experimental.

## CI

`.github/workflows/build-iso.yml` builds the amd64 ISO on every tag `v*` and
uploads it as a release artifact. Run it manually from the Actions tab too.

## Troubleshooting

* `lb: command not found` — install `live-build`.
* Debootstrap mirror errors — check `/etc/apt/sources.list` or pass a mirror
  via `lb config --mirror-bootstrap`.
* Out of disk — a full build needs ~15 GB (chroot + squashfs + ISO).
* Secure Boot must be disabled on the target machine; the image is not signed.
