#!/usr/bin/env bash
# Follows a new user: install through a pipe, log in, update, log in again, uninstall, log in without Mochi.
# Usage: tests/journey.sh [output folder]
set -uo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
source "$root/tests/shell.sh"
out=${1:-$(mktemp -d)}
mkdir -p "$out"
out=$(cd "$out" && pwd)
failed=0
check() {
    local name=$1
    shift
    if "$@"; then echo "PASS $name"; else echo "FAIL $name"; failed=1; fi
}

# A local copy of what GitHub serves.
site=$(mktemp -d)
cp "$root/install.sh" "$site"
tar -czf "$site/mochi.tar.gz" -C "$(dirname "$root")" "$(basename "$root")/extension" "$(basename "$root")/mochi"
python3 -u -m http.server --bind 127.0.0.1 --directory "$site" 0 > "$site/server.log" 2>&1 &
server=$!
home=$(make_home)
trap 'kill $server; rm -rf "$site" "$home" 2>/dev/null' EXIT
until address=$(grep -oE 'http://[0-9.:]+' "$site/server.log"); do sleep 0.2; done

rm "$home/.config/mochi/met"
target=$home/.local/share/gnome-shell/extensions/mochi@desktop-pet
piped() {
    as_user "$home" MOCHI_ARCHIVE="$address/mochi.tar.gz" dbus-run-session -- \
        bash -c "cd && curl -fsSL $address/$1 | bash" 2>&1 | grep -v '^dbus-daemon' | tee "$out/$1.txt"
}
enabled() { sed -n 's/^enabled-extensions=//p' "$home/.config/glib-2.0/settings/keyfile"; }

echo "== a new user on $(gnome-shell --version)"
piped install.sh
check "installs through a pipe" test -f "$target/extension.js"
check "leaves no download behind" test -z "$(ls -A "$home" | grep -vE '^(run|\.config|\.local|\.cache)$')"
play "$home" "$out/first-login" firstLogin,learned 150 --virtual-monitor 1280x800

echo "// changed by the user" >> "$target/settings.js"
touch "$target/from-an-old-version.js"
piped install.sh > /dev/null
check "Mochi remembers meeting the user" test -s "$home/.config/mochi/met"
check "an update replaces the old files" test ! -e "$target/from-an-old-version.js"
play "$home" "$out/after-update" firstLogin,liveUninstall 120 --virtual-monitor 1280x800
check "uninstalling removes the command" test ! -e "$home/.local/bin/mochi"
check "uninstalling removes the files" test ! -e "$target"
check "uninstalling cleans the enabled list" test "$(enabled)" = "['mochi-test@local']"
check "nothing named Mochi is left" test -z "$(find "$home" -path "$home/run" -prune -o -name '*mochi@*' -print)"
play "$home" "$out/without-mochi" gone 60 --virtual-monitor 1280x800

[[ $failed == 0 ]] && echo "The new user is happy." || echo "The new user had trouble. Details are in $out"
exit "$failed"
