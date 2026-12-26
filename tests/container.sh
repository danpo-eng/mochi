#!/usr/bin/env bash
# Runs inside a test container as root: starts a system bus, then tests as a normal user.
set -uo pipefail

mkdir -p /run/dbus
dbus-uuidgen --ensure
dbus-daemon --system --fork
# There is no systemd here. Without this folder GNOME does not look for its login service.
rm -rf /run/systemd/seats
mkdir -p /out
chown tester /out
run_as_tester() {
    su tester -c "cd /mochi && MOCHI_TEST_SUITES='${MOCHI_TEST_SUITES:-}' $1"
}
failed=0
run_as_tester "bash tests/installer.sh" || failed=1
run_as_tester "bash tests/journey.sh /out/journey" || failed=1
run_as_tester "bash tests/run.sh /out" || failed=1
exit "$failed"
