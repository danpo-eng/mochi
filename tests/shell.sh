# Shared by the test scripts: a hidden GNOME Shell with its own home, settings and session bus.

make_home() {
    local home
    home=$(mktemp -d)
    mkdir -p "$home/run" "$home/.config/glib-2.0/settings" "$home/.local/share/gnome-shell/extensions"
    chmod 700 "$home/run"
    # Tests may run at night, when Mochi would be asleep.
    mkdir -p "$home/.config/mochi"
    echo off > "$home/.config/mochi/sleep"
    # Mochi has met this user before, so there are no first-time hints.
    echo yes > "$home/.config/mochi/met"
    cp -r "$root/tests/driver" "$home/.local/share/gnome-shell/extensions/mochi-test@local"
    cat > "$home/.config/glib-2.0/settings/keyfile" <<K
[org/gnome/shell]
enabled-extensions=['mochi-test@local']
welcome-dialog-last-shown-version='99'

[org/gnome/desktop/interface]
enable-hot-corners=false

[org/gnome/mutter]
experimental-features=['scale-monitor-framebuffer']
K
    echo "$home"
}

# as_user HOME COMMAND...
as_user() {
    local home=$1
    shift
    env -u WAYLAND_DISPLAY -u DISPLAY -u DBUS_SESSION_BUS_ADDRESS \
        HOME="$home" XDG_CONFIG_HOME="$home/.config" XDG_DATA_HOME="$home/.local/share" \
        XDG_CACHE_HOME="$home/.cache" XDG_RUNTIME_DIR="$home/run" GSETTINGS_BACKEND=keyfile "$@"
}

# GNOME starts helpers that outlive the session and use up file watchers. Only those with this
# throwaway home are stopped.
stop_helpers() {
    local process
    for process in /proc/[0-9]*; do
        if grep -qszxF "HOME=$1" "$process/environ" 2>/dev/null; then
            kill "${process#/proc/}" 2>/dev/null
        fi
    done
}

# play HOME OUTPUT SUITES LIMIT SHELL_OPTIONS... runs suites in a new session and sets failed=1 on trouble.
play() {
    local home=$1 dir=$2 suites=$3 limit=$4 pid
    shift 4
    mkdir -p "$dir"
    : > "$dir/log.txt"
    MOCHI_TEST_OUT=$dir MOCHI_TEST_SUITES=$suites MOCHI_TEST_ROOT=$root as_user "$home" \
        timeout -k 5 "$limit" dbus-run-session -- gnome-shell --headless --wayland --no-x11 "$@" \
        > "$dir/shell.log" 2>&1 &
    pid=$!
    while kill -0 "$pid" 2>/dev/null && ! grep -q '^DONE' "$dir/log.txt"; do
        sleep 1
    done
    kill "$pid" 2>/dev/null
    wait "$pid" 2>/dev/null
    stop_helpers "$home"

    grep -v '^DONE' "$dir/log.txt"
    if ! grep -q '^DONE' "$dir/log.txt"; then
        echo "FAIL $suites did not finish"
        tail -n 20 "$dir/shell.log"
        failed=1
    fi
    grep -q '^FAIL' "$dir/log.txt" && failed=1
    # Stack traces name the file, so this finds errors thrown by Mochi.
    if grep -q 'mochi@desktop-pet/' "$dir/shell.log"; then
        echo "FAIL errors from Mochi in the log"
        grep -B4 'mochi@desktop-pet/' "$dir/shell.log" | head -n 40
        failed=1
    fi
}
