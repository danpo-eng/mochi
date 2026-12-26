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
        mochi) picked+=" installer wishes doctor" ;;
        install.sh | tests/installer.sh | tests/journey.sh) picked+=" installer" ;;
        extension/battery.js) picked+=" watchers friendly" ;;
        extension/config.js) picked+=" watchers friendly night wishes colors lifecycle" ;;
        extension/draw.js) picked+=" watchers colors night moves shows" ;;
        extension/moves.js) picked+=" watchers moves night wishes pickUp mousePlay temper hanging" ;;
        extension/shows.js) picked+=" watchers shows wishes lifecycle" ;;
        # Everything depends on the other files, and a new file has no rule yet.
        *) echo all; exit ;;
    esac
done < <(changed_files "${1:-origin/main}")

[[ -n $picked ]] || { echo none; exit; }
tr ' ' '\n' <<< "$picked" | sed '/^$/d' | sort -u | paste -sd,
