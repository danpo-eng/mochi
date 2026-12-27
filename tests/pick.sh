#!/usr/bin/env bash
# Prints the tests a change needs: "none", "all" or a list such as "installer,night,wishes".
# Usage: tests/pick.sh [BASE] compares with a branch or commit, origin/main if not given.
#        tests/pick.sh -      reads the changed files from standard input.
set -uo pipefail

cd "$(dirname "$0")/.." || exit

changed_files() {
    if [[ $1 == - ]]; then
        cat
        return
    fi
    local start
    start=$(git merge-base "$1" HEAD 2>/dev/null) || { echo "unknown base"; return; }
    git diff --name-only --no-renames "$start"
    git ls-files --others --exclude-standard
}

picked=
while read -r file || [[ -n $file ]]; do
    case $file in
        *.md | LICENSE | .gitignore | .github/ISSUE_TEMPLATE/*) ;;
        # Only types, which are checked while building.
        src/types.ts) ;;
        mochi) picked+=" installer wishes doctor" ;;
        install.sh | tests/installer.sh | tests/journey.sh) picked+=" installer" ;;
        src/battery.ts) picked+=" watchers friendly" ;;
        src/errors.ts) picked+=" watchers friendly" ;;
        src/config.ts) picked+=" watchers friendly night wishes colors lifecycle" ;;
        src/draw.ts) picked+=" watchers colors night moves shows" ;;
        src/moves.ts) picked+=" watchers moves night wishes pickUp mousePlay temper hanging" ;;
        src/shows.ts) picked+=" watchers shows wishes lifecycle" ;;
        # Everything depends on the other files, and a new file has no rule yet.
        *) echo all; exit ;;
    esac
done < <(changed_files "${1:-origin/main}")

[[ -n $picked ]] || { echo none; exit; }
tr ' ' '\n' <<< "$picked" | sed '/^$/d' | sort -u | paste -sd,
