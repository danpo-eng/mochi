#!/usr/bin/env bash
# Tests install.sh and uninstall.sh in throwaway homes. Set MOCHI_TEST_ONLINE=1 to test the download too.
set -uo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
uuid=mochi@desktop-pet

if [[ ${1:-} != inside ]]; then
    home=$(mktemp -d)
    mkdir -m 700 "$home/run"
    env -u WAYLAND_DISPLAY -u DISPLAY -u DBUS_SESSION_BUS_ADDRESS \
        HOME="$home" XDG_CONFIG_HOME="$home/.config" XDG_DATA_HOME="$home/.local/share" \
        XDG_CACHE_HOME="$home/.cache" XDG_RUNTIME_DIR="$home/run" GSETTINGS_BACKEND=keyfile \
        dbus-run-session -- bash "$0" inside 2> >(grep -v '^dbus-daemon' >&2)
    status=$?
    rm -rf "$home"
    exit $status
fi

failed=0
target=$XDG_DATA_HOME/gnome-shell/extensions/$uuid
check() {
    local name=$1
    shift
    if "$@"; then echo "PASS $name"; else echo "FAIL $name"; failed=1; fi
}
get() { gsettings get org.gnome.shell "$1"; }
set_key() { gsettings set org.gnome.shell "$1" "$2"; }
is() { [[ $(get "$1") == "$2" ]] || { echo "  $1 is $(get "$1"), expected $2"; return 1; }; }
sums() { (cd "$1" && find . -type f -exec cksum {} + | sort); }
installed() { [[ $(sums "$root/extension") == "$(sums "$target")" ]]; }
install() { output=$(bash "$root/install.sh" 2>&1); }
uninstall() { output=$(bash "$root/uninstall.sh" 2>&1); }
says() { [[ $output == *"$1"* ]] || { echo "  it said: $output"; return 1; }; }
# Runs the installer with only the given commands available.
install_with() {
    local bin tool
    bin=$(mktemp -d)
    for tool in "$@"; do ln -s "$(command -v "$tool")" "$bin/$tool"; done
    output=$(PATH=$bin "$BASH" 2>&1 < "$root/install.sh")
}
tools=(dirname mktemp rm mkdir cp grep head tar gzip gsettings gnome-shell)

echo "== installer on $(gnome-shell --version)"
set_key enabled-extensions "[]"
install
check "a new user can install" installed
check "it is enabled" is enabled-extensions "['$uuid']"
install
check "installing twice enables it once" is enabled-extensions "['$uuid']"
echo stale > "$target/old.js"
install
check "an update removes old files" installed
uninstall
check "uninstall removes it" test ! -e "$target"
check "uninstall cleans the list" is enabled-extensions "@as []"
uninstall
check "uninstalling twice is fine" says "moved out"

set_key enabled-extensions "['a@b', 'c@d']"
set_key disabled-extensions "['e@f', '$uuid', 'g@h']"
install
check "other extensions stay enabled" is enabled-extensions "['a@b', 'c@d', '$uuid']"
check "a turned-off Mochi is turned on again" is disabled-extensions "['e@f', 'g@h']"
uninstall
check "uninstall keeps other extensions" is enabled-extensions "['a@b', 'c@d']"

set_key disable-user-extensions true
install
check "says when extensions are off" says "turned off in GNOME"
set_key disable-user-extensions false
uninstall

install_with "${tools[@]:0:9}"
check "refuses without GNOME" says "needs the GNOME desktop"
install_with "${tools[@]}"
check "explains missing curl and wget" says "needs curl or wget"
check "and installs nothing" test ! -e "$target"

old=$(mktemp -d)
printf '#!/bin/sh\necho "GNOME Shell 40.1"\n' > "$old/gnome-shell"
chmod +x "$old/gnome-shell"
PATH=$old:$PATH install
check "refuses an untested GNOME" says "not been tested on GNOME 40"
check "and installs nothing" test ! -e "$target"

if command -v unshare >/dev/null && unshare -r true 2>/dev/null; then
    output=$(unshare -r bash "$root/install.sh" 2>&1)
    check "refuses root" says "without sudo"
fi

if [[ -n ${MOCHI_TEST_ONLINE:-} ]]; then
    for tool in curl wget; do
        install_with "${tools[@]}" "$tool"
        check "installs through $tool" test -f "$target/extension.js"
        uninstall
    done
fi
exit $failed
