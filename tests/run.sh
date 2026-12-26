#!/usr/bin/env bash
# Tests Mochi in a hidden GNOME Shell. Usage: tests/run.sh [output folder]
# MOCHI_TEST_SUITES picks suites, for example "mousePlay" or "soak".
set -uo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
source "$root/tests/shell.sh"
out=${1:-$(mktemp -d)}
mkdir -p "$out"
out=$(cd "$out" && pwd)
failed=0

run() {
    local name=$1 home
    shift
    home=$(make_home)
    cp -r "$root/extension" "$home/.local/share/gnome-shell/extensions/mochi@desktop-pet"
    sed -i "s/^enabled-extensions=.*/enabled-extensions=['mochi@desktop-pet', 'mochi-test@local']/" \
        "$home/.config/glib-2.0/settings/keyfile"
    echo "== $name on $(gnome-shell --version)"
    play "$home" "$out/$name" "$@"
    rm -rf "$home" 2>/dev/null
}

if [[ -n ${MOCHI_TEST_SUITES:-} ]]; then
    run custom "$MOCHI_TEST_SUITES" "${MOCHI_TEST_LIMIT:-3600}" --virtual-monitor 1280x800
else
    run main watchers,friendly,night,wishes,colors,moves,mousePlay,temper,hanging,shows,lifecycle,windows,fullscreen,overview,bubbles,scaling 900 --virtual-monitor 1280x800
    run small mousePlay,temper,bubbles 300 --virtual-monitor 1024x600
    run large mousePlay,temper,scaling 300 --virtual-monitor 3840x2160
    run monitors monitors 400 --virtual-monitor 1280x800 --virtual-monitor 1920x1080
    run day day 600 --virtual-monitor 1920x1080
fi

[[ $failed == 0 ]] && echo "All tests passed." || echo "Some tests failed. Details are in $out"
exit "$failed"
