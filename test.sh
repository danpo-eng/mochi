#!/usr/bin/env bash
# Tests Mochi. Usage: ./test.sh [TESTS]
#   ./test.sh                     only what your changes need
#   ./test.sh all                 everything
#   ./test.sh sleep               one folder of src/tests
#   ./test.sh sleep,play/temper   folders and single tests
set -uo pipefail

cd "$(dirname "$0")" || exit
tests=${1:-$(src/tests/run/pick.sh)}
out=${MOCHI_TEST_RESULTS:-test-results/local}
failed=0

echo "Tests: $tests"
[[ $tests != none ]] || exit 0
# In a test container this was already built outside.
[[ -n ${MOCHI_BUILT:-} ]] || ./build.sh || exit
if [[ ,$tests, == *,all,* || ,$tests, == *,install,* ]]; then
    bash src/tests/install/installer.sh || failed=1
    bash src/tests/install/journey.sh "$out/journey" || failed=1
fi
if [[ $tests != install ]]; then
    MOCHI_TEST_SUITES=$tests bash src/tests/run/run.sh "$out" || failed=1
fi
exit "$failed"
