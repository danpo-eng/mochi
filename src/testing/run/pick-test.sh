#!/usr/bin/env bash
# Tests pick.sh, which decides what the other tests run.
set -uo pipefail

cd "$(dirname "$0")/../../.." || exit
run=src/testing/run
failed=0

# expect RESULT FILE...
expect() {
    local want=$1 got
    shift
    got=$(printf '%s\n' "$@" | head -c -1 | $run/pick.sh -)
    if [[ $got == "$want" ]]; then
        echo "PASS $* needs $want"
    else
        echo "FAIL $* needs $want, not $got"
        failed=1
    fi
}

expect none README.md LICENSE
expect none .github/ISSUE_TEMPLATE/bug.yml
expect none src/core/types.ts
expect install install.sh README.md
expect commands,install mochi
expect acts/acts,commands/file-watchers,sleep src/acts/sleep/bed.ts
expect all src/core/character.ts
expect all src/testing/world.ts
expect all src/extension.ts
expect all src/something-new/new.ts README.md
expect all package-lock.json
expect all .github/workflows/test.yml

if [[ $($run/pick.sh no-such-commit) == all ]]; then
    echo "PASS an unknown base needs all"
else
    echo "FAIL an unknown base needs all"
    failed=1
fi

# A test that no session runs would never be used.
for file in $(find src -name '*.integration.test.ts'); do
    test=${file#src/}
    test=${test%.integration.test.ts}
    [[ $test != day/soak ]] || continue
    if ! grep -qE "^ *(session|play) .*\b$test\b" $run/run.sh src/install/journey.sh; then
        echo "FAIL no session runs $test"
        failed=1
    fi
done
exit "$failed"
