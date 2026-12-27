#!/usr/bin/env bash
# Tests pick.sh, which decides what the other tests run.
set -uo pipefail

cd "$(dirname "$0")/../../.." || exit
run=src/tests/run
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
expect none src/types.ts
expect install install.sh README.md
expect commands,install mochi
expect commands,day/moments,desktop/file-watchers,install src/battery.ts mochi
expect sleep src/tests/sleep/bedtime.ts
expect all src/tests/support/world.ts
expect all src/tests/extension.ts
expect all src/extension.ts
expect all src/something-new.ts README.md
expect all package-lock.json
expect all .github/workflows/test.yml

if [[ $($run/pick.sh no-such-commit) == all ]]; then
    echo "PASS an unknown base needs all"
else
    echo "FAIL an unknown base needs all"
    failed=1
fi

for file in src/*.ts; do
    for test in $($run/pick.sh - <<< "$file" | tr ',' ' '); do
        [[ $test == all || $test == none ]] && continue
        if [[ ! -d src/tests/$test && ! -f src/tests/$test.ts ]]; then
            echo "FAIL $file picks $test, which does not exist"
            failed=1
        fi
    done
done

# A test that no session runs would never be used. window.ts is a program that a test opens.
for file in src/tests/*/*.ts; do
    test=${file#src/tests/}
    test=${test%.ts}
    case $test in
        support/* | desktop/window | day/soak) continue ;;
    esac
    if ! grep -qE "^ *(session|play) .*\b$test\b" $run/run.sh src/tests/install/journey.sh; then
        echo "FAIL no session runs $test"
        failed=1
    fi
done
exit "$failed"
