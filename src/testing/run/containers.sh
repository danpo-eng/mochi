#!/usr/bin/env bash
# Tests Mochi on other distros. Usage: src/testing/run/containers.sh IMAGE...
# For example: src/testing/run/containers.sh docker.io/library/ubuntu:24.04
# MOCHI_TEST_SUITES picks tests, as in ./test.sh. All of them run if it is not set.
# Needs podman or docker. Logs and screenshots end up in test-results/.
set -uo pipefail

cd "$(dirname "$0")/../../.." || exit
engine=$(command -v podman || command -v docker) || { echo "This needs podman or docker." >&2; exit 1; }
failed=()
./build.sh || exit

for base in "$@"; do
    name=$(basename "$base" | tr ':' '-')
    echo "=== $base"
    container=mochi-test-$name
    if ! "$engine" build --build-arg "BASE=$base" -t "$container" -f src/testing/run/Containerfile . > /dev/null; then
        failed+=("$base (did not build)")
        continue
    fi
    "$engine" rm -f "$container" > /dev/null 2>&1
    "$engine" run --name "$container" -e "MOCHI_TEST_SUITES=${MOCHI_TEST_SUITES:-}" "$container" || failed+=("$base")
    rm -rf "test-results/$name"
    mkdir -p "test-results/$name"
    if "$engine" cp "$container:/out/." "test-results/$name"; then
        "$engine" rm "$container" > /dev/null
    else
        failed+=("$base (could not copy the results, they are still in $container)")
    fi
done

[[ ${#failed[@]} -gt 0 ]] || { echo "Passed everywhere."; exit 0; }
printf 'Failed: %s\n' "${failed[@]}"
exit 1
