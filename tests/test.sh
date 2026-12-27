#!/usr/bin/env bash
# Tests Mochi. Usage: tests/test.sh [TESTS]
#   tests/test.sh               only what your changes need
#   tests/test.sh all           everything
#   tests/test.sh night,wishes  the tests you name
set -uo pipefail

cd "$(dirname "$0")/.." || exit
tests=${1:-$(tests/pick.sh)}
out=${MOCHI_TEST_RESULTS:-test-results/local}
failed=0

echo "Tests: $tests"
[[ $tests != none ]] || exit 0
# In a test container this was already built outside.
[[ -n ${MOCHI_BUILT:-} ]] || ./build.sh || exit
if [[ ,$tests, == *,all,* || ,$tests, == *,installer,* ]]; then
    bash tests/installer.sh || failed=1
    bash tests/journey.sh "$out/journey" || failed=1
fi
if [[ $tests != installer ]]; then
    MOCHI_TEST_SUITES=$tests bash tests/run.sh "$out" || failed=1
fi
exit "$failed"
