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
exec su tester -c "cd /mochi && MOCHI_BUILT=1 MOCHI_TEST_RESULTS=/out bash tests/test.sh '${MOCHI_TEST_SUITES:-all}'"
