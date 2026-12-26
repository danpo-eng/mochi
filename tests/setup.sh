#!/usr/bin/env bash
# Installs what the tests need. Runs as root while a test container is built.
set -euo pipefail

if command -v apt-get >/dev/null; then
    export DEBIAN_FRONTEND=noninteractive
    apt-get update
    apt-get install -y --no-install-recommends \
        gnome-shell gjs gir1.2-gtk-4.0 dbus dbus-daemon libgl1-mesa-dri libegl1 fonts-dejavu-core \
        curl wget ca-certificates procps python3
elif command -v dnf >/dev/null; then
    dnf install -y --setopt=install_weak_deps=False \
        gnome-shell gjs gtk4 dbus-daemon mesa-dri-drivers mesa-libEGL dejavu-sans-fonts \
        curl wget tar procps-ng findutils python3
elif command -v pacman >/dev/null; then
    pacman -Syu --noconfirm gnome-shell gjs gtk4 mesa ttf-dejavu curl wget procps-ng python
elif command -v zypper >/dev/null; then
    zypper --non-interactive install --no-recommends \
        gnome-shell gjs typelib-1_0-Gtk-4_0 dbus-1-daemon Mesa-dri Mesa-libEGL1 dejavu-fonts \
        curl wget tar gzip procps python3
fi
useradd --create-home tester
