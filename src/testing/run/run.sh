#!/usr/bin/env bash
# Plays the integration tests in hidden GNOME sessions. Usage: src/testing/run/run.sh [output folder]
# MOCHI_TEST_SUITES picks folders or single tests, for example "sleep,temper" or "day/soak".
# Each one runs in every session that lists it.
set -uo pipefail

root=$(cd "$(dirname "$0")/../../.." && pwd)
source "$root/src/testing/run/shell.sh"
out=${1:-$(mktemp -d)}
mkdir -p "$out"
out=$(cd "$out" && pwd)
wanted=,${MOCHI_TEST_SUITES:-all},
wanted=${wanted//,install,/,}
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

# wants TEST tells if a test was asked for: by its folder, its name, or with all.
wants() {
    local want
    for want in ${wanted//,/ }; do
        [[ $want == all || /$1/ == */$want/* ]] && return
    done
    return 1
}

# session NAME TESTS LIMIT SHELL_OPTIONS... runs the wanted tests of this session.
session() {
    local name=$1 tests=$2 limit=$3 test chosen=
    shift 3
    for test in ${tests//,/ }; do
        if wants "$test"; then
            chosen+=,$test
        fi
    done
    [[ -z $chosen ]] || run "$name" "${chosen#,}" "$limit" "$@"
}

session main commands/file-watchers,day/moments,acts/sleep/sleep,commands/play,commands/doctor,looks/colors,acts/acts,acts/rocket/rocket,acts/sit/carving,acts/feelings/pick-up,acts/feelings/touch,acts/feelings/temper,acts/tricks/stunts,acts/friends/visit,desktop/on-and-off,desktop/windows,desktop/fullscreen,desktop/overview,looks/bubbles,desktop/scaling 900 --virtual-monitor 1280x800
session small acts/feelings/touch,acts/feelings/temper,looks/bubbles 300 --virtual-monitor 1024x600
session large acts/feelings/touch,acts/feelings/temper,desktop/scaling 300 --virtual-monitor 3840x2160
session monitors desktop/monitors 400 --virtual-monitor 1280x800 --virtual-monitor 1920x1080
session day day/day 600 --virtual-monitor 1920x1080

# Takes long, so it only runs when it is asked for.
[[ $wanted != *,day/soak,* ]] || run soak day/soak 3600 --virtual-monitor 1280x800

[[ $failed == 0 ]] && echo "All tests passed." || echo "Some tests failed. Details are in $out"
exit "$failed"
