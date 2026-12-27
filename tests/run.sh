#!/usr/bin/env bash
# Tests Mochi in hidden GNOME sessions. Usage: tests/run.sh [output folder]
# MOCHI_TEST_SUITES picks suites, for example "mousePlay,night" or "soak". Each one runs in every
# session that lists it.
set -uo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
source "$root/tests/shell.sh"
out=${1:-$(mktemp -d)}
mkdir -p "$out"
out=$(cd "$out" && pwd)
wanted=,${MOCHI_TEST_SUITES:-all},
wanted=${wanted//,installer,/,}
failed=0

run() {
    local name=$1 home
    shift
    home=$(make_home)
    cp -r "$root/dist/mochi/extension" "$home/.local/share/gnome-shell/extensions/mochi@desktop-pet"
    sed -i "s/^enabled-extensions=.*/enabled-extensions=['mochi@desktop-pet', 'mochi-test@local']/" \
        "$home/.config/glib-2.0/settings/keyfile"
    echo "== $name on $(gnome-shell --version)"
    play "$home" "$out/$name" "$@"
    rm -rf "$home" 2>/dev/null
}

# session NAME SUITES LIMIT SHELL_OPTIONS... runs the wanted suites of this session.
session() {
    local name=$1 suites=$2 limit=$3 suite chosen=
    shift 3
    for suite in ${suites//,/ }; do
        if [[ $wanted == *,all,* || $wanted == *,$suite,* ]]; then
            chosen+=,$suite
        fi
        left=${left//,$suite,/,}
    done
    [[ -z $chosen ]] || run "$name" "${chosen#,}" "$limit" "$@"
}

left=${wanted//,all,/,}
session main watchers,friendly,night,wishes,doctor,colors,moves,pickUp,mousePlay,temper,hanging,shows,lifecycle,windows,fullscreen,overview,bubbles,scaling 900 --virtual-monitor 1280x800
session small mousePlay,temper,bubbles 300 --virtual-monitor 1024x600
session large mousePlay,temper,scaling 300 --virtual-monitor 3840x2160
session monitors monitors 400 --virtual-monitor 1280x800 --virtual-monitor 1920x1080
session day day 600 --virtual-monitor 1920x1080

# Suites that only run when asked for, such as soak.
left=${left#,}
left=${left%,}
[[ -z $left ]] || run custom "$left" 3600 --virtual-monitor 1280x800

[[ $failed == 0 ]] && echo "All tests passed." || echo "Some tests failed. Details are in $out"
exit "$failed"
