#!/usr/bin/env bash
# Turns the TypeScript in src/ into the JavaScript that GNOME runs, in dist/:
#   dist/mochi          what people install
#   dist/mochi.tar.gz   the same, as the installer downloads it
#   dist/driver         the test driver
# ./build.sh test also runs the unit tests.
# Uses npm if you have it, otherwise podman or docker.
set -euo pipefail

cd "$(dirname "$0")"

if [[ -z ${MOCHI_IN_CONTAINER:-} ]] && ! command -v npm >/dev/null; then
    engine=$(command -v podman || command -v docker) || { echo "This needs npm, podman or docker." >&2; exit 1; }
    exec "$engine" run --rm -v "$PWD":/mochi:Z -w /mochi -e MOCHI_IN_CONTAINER=1 -e "MOCHI_VERSION=${MOCHI_VERSION:-}" docker.io/library/node:22-slim bash build.sh "$@"
fi

# ci installs exactly what package-lock.json lists. No package may run its own scripts.
if ! cmp -s package-lock.json node_modules/.mochi-lock; then
    npm ci --ignore-scripts --no-fund --no-audit --no-update-notifier
    cp package-lock.json node_modules/.mochi-lock
fi
if grep -nE '(\}|^) *else\b' -r src --include='*.ts'; then
    echo "Use match() from ts-pattern instead of else." >&2
    exit 1
fi

rm -rf dist
extension=dist/mochi/extension
npx tsc -p src
npx tsc -p src/testing
rm "$extension/core/types.js" # Only types, so nothing is left of it.
# The driver is an extension of its own: the tests and what they share, without Mochi.
mkdir dist/driver
(cd dist/tests && find . -name '*.integration.test.js' -o -path './testing/*.js') | tar -cC dist/tests -T - | tar -xC dist/driver
rm -r dist/tests
echo "export {default} from './testing/driver.js';" > dist/driver/extension.js
cp src/metadata.json "$extension"
cp src/testing/metadata.json dist/driver
cp mochi install.sh LICENSE dist/mochi
# What "mochi --version" shows. GitHub sets the number when it publishes a release.
echo "${MOCHI_VERSION:-development version}" > "$extension/version"

# GNOME cannot load npm packages, so ts-pattern travels along as a file.
(cd "$extension" && grep -rl "from 'ts-pattern'" .) | while read -r file; do
    up=$(dirname "${file#./}" | sed 's#[^/.][^/]*#..#g')
    sed -i "s#from 'ts-pattern'#from './$up/ts-pattern.js'#" "$extension/$file"
done
{
    echo "/* ts-pattern $(node -p 'require("./node_modules/ts-pattern/package.json").version'), https://github.com/gvergnaud/ts-pattern"
    echo
    cat node_modules/ts-pattern/LICENSE
    echo "*/"
    grep -v '^//# sourceMappingURL' node_modules/ts-pattern/dist/index.js
} > "$extension/ts-pattern.js"

tar -czf dist/mochi.tar.gz --owner=0 --group=0 -C dist mochi
echo "Built dist/mochi"

[[ ${1:-} != test ]] || npx vitest run
