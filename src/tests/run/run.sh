#!/usr/bin/env bash
# Plays the integration tests in hidden GNOME sessions. Usage: src/tests/run/run.sh [output folder]
# MOCHI_TEST_SUITES picks folders or single tests, for example "sleep,play/temper" or "day/soak".
# Each one runs in every session that lists it.
set -uo pipefail

root=$(cd "$(dirname "$0")/../../.." && pwd)
source "$root/src/tests/run/shell.sh"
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

# session NAME SUITES LIMIT SHELL_OPTIONS... runs the wanted suites of this session.
session() {
    local name=$1 suites=$2 limit=$3 suite chosen=
    shift 3
    for suite in ${suites//,/ }; do
        if [[ $wanted == *,all,* || $wanted == *,$suite,* || $wanted == *,${suite%%/*},* ]]; then
            chosen+=,$suite
        fi
        left=${left//,$suite,/,}
        left=${left//,${suite%%/*},/,}
    done
    [[ -z $chosen ]] || run "$name" "${chosen#,}" "$limit" "$@"
}

left=${wanted//,all,/,}
session main desktop/file-watchers,day/moments,sleep/bedtime,commands/play,commands/doctor,looks/colors,play/moves,play/rocket,play/pastimes,play/pick-up,play/touch,play/temper,play/hanging,friends/visits,desktop/on-and-off,desktop/windows,desktop/fullscreen,desktop/overview,looks/bubbles,desktop/scaling 900 --virtual-monitor 1280x800
session small play/touch,play/temper,looks/bubbles 300 --virtual-monitor 1024x600
session large play/touch,play/temper,desktop/scaling 300 --virtual-monitor 3840x2160
session monitors desktop/monitors 400 --virtual-monitor 1280x800 --virtual-monitor 1920x1080
session day day/day 600 --virtual-monitor 1920x1080

# Suites that only run when asked for, such as day/soak.
left=${left#,}
left=${left%,}
[[ -z $left ]] || run custom "$left" 3600 --virtual-monitor 1280x800

[[ $failed == 0 ]] && echo "All tests passed." || echo "Some tests failed. Details are in $out"
exit "$failed"
