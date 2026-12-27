#!/usr/bin/env bash
# Tests Mochi. Usage: ./test.sh [TESTS]
#   ./test.sh                     only what your changes need
#   ./test.sh all                 everything
#   ./test.sh unit                only the unit tests, which take seconds
#   ./test.sh sleep               one act, or any other folder in src
#   ./test.sh sleep,temper        folders and single tests
set -uo pipefail

cd "$(dirname "$0")" || exit
tests=${1:-$(src/testing/run/pick.sh)}
out=${MOCHI_TEST_RESULTS:-test-results/local}
failed=0

echo "Tests: $tests"
[[ $tests != none ]] || exit 0
# The unit tests always run. In a test container this already happened outside.
[[ -n ${MOCHI_BUILT:-} ]] || ./build.sh test || exit
[[ $tests != unit ]] || exit 0
if [[ ,$tests, == *,all,* || ,$tests, == *,install,* ]]; then
    bash src/install/installer.sh || failed=1
    bash src/install/journey.sh "$out/journey" || failed=1
fi
if [[ $tests != install ]]; then
    MOCHI_TEST_SUITES=$tests bash src/testing/run/run.sh "$out" || failed=1
fi
exit "$failed"
