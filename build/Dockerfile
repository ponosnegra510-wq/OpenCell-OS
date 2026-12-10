# Build OpenCell-OS in a container (no host pollution).
#
#   docker build -t opencell-builder -f build/Dockerfile .
#   docker run --rm --privileged -v "$PWD/dist:/src/dist" opencell-builder
#
# --privileged is required for debootstrap/chroot inside live-build.

FROM debian:bookworm

ENV DEBIAN_FRONTEND=noninteractive
ENV ARCH=amd64

RUN apt-get update && apt-get install -y --no-install-recommends \
      live-build debootstrap \
      syslinux syslinux-common isolinux \
      xorriso squashfs-tools mtools dosfstools \
      grub-pc-bin grub-efi-amd64-bin grub-common \
      curl ca-certificates python3 git bash file \
      apt-utils gpg gnupg \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /src
COPY . /src

RUN chmod +x build/build-iso.sh build/live-build/auto/config \
    && chmod +x build/live-build/config/hooks/normal/*.hook.chroot

ENTRYPOINT ["bash", "build/build-iso.sh"]
