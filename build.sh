#!/usr/bin/env bash
# Turns the TypeScript in src/ and tests/src/ into the JavaScript that GNOME runs, in dist/:
#   dist/mochi          what people install
#   dist/mochi.tar.gz   the same, as the installer downloads it
#   dist/driver         the test driver
# Uses npm if you have it, otherwise podman or docker.
set -euo pipefail

cd "$(dirname "$0")"

if [[ -z ${MOCHI_IN_CONTAINER:-} ]] && ! command -v npm >/dev/null; then
    engine=$(command -v podman || command -v docker) || { echo "This needs npm, podman or docker." >&2; exit 1; }
    exec "$engine" run --rm -v "$PWD":/mochi:Z -w /mochi -e MOCHI_IN_CONTAINER=1 docker.io/library/node:22-slim bash build.sh
fi

# ci installs exactly what package-lock.json lists. No package may run its own scripts.
if ! cmp -s package-lock.json node_modules/.mochi-lock; then
    npm ci --ignore-scripts --no-fund --no-audit --no-update-notifier
    cp package-lock.json node_modules/.mochi-lock
fi
if grep -nE '(\}|^) *else\b' src/*.ts tests/src/*.ts; then
    echo "Use match() from ts-pattern instead of else." >&2
    exit 1
fi

rm -rf dist
extension=dist/mochi/extension
npx tsc -p src
npx tsc -p tests/src
mv dist/tests/tests/src dist/driver
rm -r dist/tests "$extension/types.js" # Only types, so nothing is left of it.
cp src/metadata.json "$extension"
cp tests/src/metadata.json dist/driver
cp mochi install.sh LICENSE dist/mochi

# GNOME cannot load npm packages, so ts-pattern travels along as a file.
sed -i "s#from 'ts-pattern'#from './ts-pattern.js'#" "$extension"/*.js
{
    echo "/* ts-pattern $(node -p 'require("./node_modules/ts-pattern/package.json").version'), https://github.com/gvergnaud/ts-pattern"
    echo
    cat node_modules/ts-pattern/LICENSE
    echo "*/"
    grep -v '^//# sourceMappingURL' node_modules/ts-pattern/dist/index.js
} > "$extension/ts-pattern.js"

tar -czf dist/mochi.tar.gz --owner=0 --group=0 -C dist mochi
echo "Built dist/mochi"
