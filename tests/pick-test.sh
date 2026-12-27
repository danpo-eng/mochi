#!/usr/bin/env bash
# Tests tests/pick.sh, which decides what the other tests run.
set -uo pipefail

cd "$(dirname "$0")/.." || exit
failed=0

# expect RESULT FILE...
expect() {
    local want=$1 got
    shift
    got=$(printf '%s\n' "$@" | head -c -1 | tests/pick.sh -)
    if [[ $got == "$want" ]]; then
        echo "PASS $* needs $want"
    else
        echo "FAIL $* needs $want, not $got"
        failed=1
    fi
}

expect none README.md LICENSE
expect installer install.sh README.md
expect none .github/ISSUE_TEMPLATE/bug.yml
expect none src/types.ts
expect all package-lock.json
expect doctor,installer,wishes mochi
expect doctor,friendly,installer,watchers,wishes src/battery.ts mochi
expect all src/extension.ts
expect all src/something-new.ts README.md
expect all .github/workflows/test.yml

if [[ $(tests/pick.sh no-such-commit) == all ]]; then
    echo "PASS an unknown base needs all"
else
    echo "FAIL an unknown base needs all"
    failed=1
fi

for file in src/*.ts; do
    for suite in $(tests/pick.sh - <<< "$file" | tr ',' ' '); do
        [[ $suite == all || $suite == none || $suite == installer ]] && continue
        if ! grep -q "async _$suite()" tests/src/extension.ts; then
            echo "FAIL $file picks $suite, which does not exist"
            failed=1
        fi
    done
done

# A suite that no session runs would never be tested.
for suite in $(grep -oP '^    async _\K\w+(?=\(\): Promise<void> \{)' tests/src/extension.ts); do
    case $suite in
        run | closeOverview | soak) continue ;;
    esac
    if ! grep -qE "^ *(session|play) .*\b$suite\b" tests/run.sh tests/journey.sh; then
        echo "FAIL no session runs $suite"
        failed=1
    fi
done
exit "$failed"
