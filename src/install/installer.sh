#!/usr/bin/env bash
# Tests install.sh and the mochi command in throwaway homes. Set MOCHI_TEST_ONLINE=1 to test the download too.
set -uo pipefail

root=$(cd "$(dirname "$0")/../.." && pwd)
uuid=mochi@desktop-pet

if [[ ${1:-} != inside ]]; then
    home=$(mktemp -d)
    trap 'rm -rf "$home"' EXIT
    mkdir -m 700 "$home/run" "$home/tmp"
    env -u WAYLAND_DISPLAY -u DISPLAY -u DBUS_SESSION_BUS_ADDRESS \
        HOME="$home" XDG_CONFIG_HOME="$home/.config" XDG_DATA_HOME="$home/.local/share" \
        XDG_CACHE_HOME="$home/.cache" XDG_RUNTIME_DIR="$home/run" TMPDIR="$home/tmp" GSETTINGS_BACKEND=keyfile \
        dbus-run-session -- bash "$0" inside 2> >(grep -v '^dbus-daemon' >&2)
    exit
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
installed() { [[ $(sums "$root/dist/mochi/extension") == "$(sums "$target")" ]]; }
install() { output=$(bash "$root/install.sh" 2>&1); }
uninstall() { output=$(bash "$root/mochi" uninstall 2>&1); }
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
check "the mochi command is there" test "$(cat "$root/mochi")" = "$(cat "$HOME/.local/bin/mochi")"
check "it is enabled" is enabled-extensions "['$uuid']"
install
check "installing twice enables it once" is enabled-extensions "['$uuid']"
echo stale > "$target/old.js"
install
check "an update removes old files" installed
sed -i 's/BODY_WIDTH = 80/BODY_WIDTH = 120/' "$target/settings.js"
install
check "an update keeps changed settings" grep -q 'BODY_WIDTH = 120' "$target/settings.js"
echo 'export const GONE = 1;' >> "$target/settings.js"
install
check "settings from another version are replaced" installed
check "and it says so" says "back to the defaults"
check "and the old ones are kept" grep -q GONE "$XDG_CONFIG_HOME/mochi/settings.old.js"
output=$("$HOME/.local/bin/mochi" 2>&1)
check "mochi shows its commands" says "Usage: mochi"
output=$("$HOME/.local/bin/mochi" dance 2>&1)
check "an unknown command fails" test $? = 2
check "and says so" says "does not know the command \"dance\""
output=$(EDITOR=cat "$HOME/.local/bin/mochi" settings 2>&1)
check "mochi settings opens the file" says "BODY_WIDTH"
color=$XDG_CONFIG_HOME/mochi/color
"$HOME/.local/bin/mochi" color mint > /dev/null
check "mochi color saves a named color" grep -qx '#86d3ae' "$color"
"$HOME/.local/bin/mochi" color '#FF99cc' > /dev/null
check "and a color code" grep -qx '#FF99cc' "$color"
output=$("$HOME/.local/bin/mochi" color plaid 2>&1)
check "an unknown color lists the choices" says "Colors: coral"
check "and changes nothing" grep -qx '#FF99cc' "$color"
"$HOME/.local/bin/mochi" color coral > /dev/null
check "coral goes back to the usual color" test ! -e "$color"
"$HOME/.local/bin/mochi" sleep 22:30 8:00 > /dev/null
check "mochi sleep saves the times" grep -qx '22:30 8:00' "$XDG_CONFIG_HOME/mochi/sleep"
for bad in "25:00 7:00" "7:00 7:00" "7:00 07:00" "0:00 00:00" "late early" "22:30"; do
    output=$("$HOME/.local/bin/mochi" sleep $bad 2>&1)
    check "mochi sleep refuses $bad" says "24-hour times"
done
check "and keeps the old times" grep -qx '22:30 8:00' "$XDG_CONFIG_HOME/mochi/sleep"
"$HOME/.local/bin/mochi" sleep 08:09 0:00 > /dev/null
check "mochi sleep takes times that start with 0" grep -qx '08:09 0:00' "$XDG_CONFIG_HOME/mochi/sleep"
"$HOME/.local/bin/mochi" sleep 22:30 8:00 > /dev/null
output=$("$HOME/.local/bin/mochi" sleep)
check "mochi sleep shows the times" says "22:30 8:00"
"$HOME/.local/bin/mochi" wear party > /dev/null
check "mochi wear saves the outfit" grep -qx party "$XDG_CONFIG_HOME/mochi/wear"
"$HOME/.local/bin/mochi" wear none > /dev/null
check "mochi wear none also counts on New Year" grep -qx none "$XDG_CONFIG_HOME/mochi/wear"
output=$("$HOME/.local/bin/mochi" play)
check "mochi play explains what Mochi can do" says "mochi play fly       builds a rocket"
output=$("$HOME/.local/bin/mochi" play chess 2>&1)
check "mochi play refuses the unknown" says "Mochi does not know \"chess\""
output=$("$HOME/.local/bin/mochi" play "dance hug" 2>&1)
check "mochi play takes one thing at a time" says "Mochi does not know"
output=$("$HOME/.local/bin/mochi" --version)
check "mochi --version shows the version" test "$output" = "Mochi $(cat "$root/dist/mochi/extension/version")"
for command in start stop play color wear sleep settings doctor update uninstall; do
    long=$("$HOME/.local/bin/mochi" help "$command" 2>&1)
    output=$("$HOME/.local/bin/mochi" "$command" --help 2>&1)
    check "mochi $command --help explains it" test -n "$output" -a "$output" = "$long" -a -e "$target"
    output=$("$HOME/.local/bin/mochi" --help)
    check "and mochi --help mentions it" says "mochi $command"
done
output=$("$HOME/.local/bin/mochi" start 2>&1)
check "mochi start explains the first login" says "Log out and back in first"

fakes=$(mktemp -d)
# doctor STATE LOG runs mochi doctor with a GNOME that gives these answers.
doctor() {
    cat > "$fakes/gdbus" <<F
#!/bin/sh
echo "({'state': <$1.0>, 'error': <'Error: no $HOME/thing'>},)"
F
    printf '#!/bin/sh\ncat <<"F"\n%s\nF\n' "$2" > "$fakes/journalctl"
    chmod +x "$fakes"/*
    output=$(PATH=$fakes:$PATH "$HOME/.local/bin/mochi" doctor 2>&1)
}
output=$("$HOME/.local/bin/mochi" doctor 2>&1)
check "mochi doctor fails before the first login" test $? = 1
check "and says to log in again" says "Fix: log out and back in"
check "mochi doctor shows the system" says "GNOME:    $(gnome-shell --version | grep -oE '[0-9][0-9.]*')"
doctor 1 "nothing special"
check "mochi doctor is happy with a running Mochi" says "Mochi is healthy"
doctor 3 ""
check "mochi doctor shows why Mochi did not start" says "could not start: Error: no ~/thing"
doctor 1 "private window title
JS ERROR: TypeError: oops
tick@file:///home/someone/.local/share/gnome-shell/extensions/$uuid/moves.js:1
another secret"
check "mochi doctor shows errors" says "JS ERROR: TypeError: oops"
check "without the user's name" says "file://~/.local"
check "or the rest of the log" test "$(grep -cE 'private|secret|someone' <<< "$output")" = 0
gsettings set org.gnome.shell disable-user-extensions true
doctor 1 ""
check "mochi doctor notices when extensions are off" says "✗ Extensions are turned off"
gsettings set org.gnome.shell disable-user-extensions false
rm -r "$fakes"

uninstall
check "uninstall removes it" test ! -e "$target"
check "uninstall removes the saved color" test ! -e "$XDG_CONFIG_HOME/mochi"
check "uninstall removes the command" test ! -e "$HOME/.local/bin/mochi"
echo other > "$HOME/.local/bin/mochi"
install
check "leaves another mochi program alone" grep -qx other "$HOME/.local/bin/mochi"
uninstall
check "also when uninstalling" grep -qx other "$HOME/.local/bin/mochi"
rm "$HOME/.local/bin/mochi"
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

clone=$(mktemp -d)
cp -r "$root/install.sh" "$root/src" "$clone"
output=$(bash "$clone/install.sh" 2>&1)
check "a copy of the code has to be built first" says "Run ./build.sh first"
output=$(MOCHI_ARCHIVE=http://127.0.0.1:9/mochi.tar.gz bash 2>&1 < "$root/install.sh")
check "says when the download fails" says "could not be downloaded"
check "and installs nothing" test ! -e "$target"
rm -r "$clone"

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
