#!/usr/bin/env bash
# Prints the tests a change needs: "none", "all" or a list such as "install,play,sleep".
# Usage: src/tests/run/pick.sh [BASE] compares with a branch or commit, origin/main if not given.
#        src/tests/run/pick.sh -      reads the changed files from standard input.
set -uo pipefail

cd "$(dirname "$0")/../../.." || exit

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

# Quick, and it notices a Mochi that cannot start at all.
always=" desktop/file-watchers"
picked=
while read -r file || [[ -n $file ]]; do
    case $file in
        *.md | LICENSE | .gitignore | .github/ISSUE_TEMPLATE/*) ;;
        # Only types, which are checked while building.
        src/types.ts) ;;
        mochi) picked+=" install commands" ;;
        install.sh | src/tests/install/*) picked+=" install" ;;
        src/tests/run/* | src/tests/support/*) echo all; exit ;;
        # A changed test runs its whole folder.
        src/tests/*/*) picked+=" $(cut -d/ -f3 <<< "$file")" ;;
        src/battery.ts | src/errors.ts) picked+="$always day/moments" ;;
        src/config.ts) picked+="$always day/moments sleep commands looks/colors desktop/on-and-off" ;;
        src/draw.ts) picked+="$always looks/colors sleep play/moves friends" ;;
        src/math.ts) echo all; exit ;;
        src/pastimes.ts) picked+="$always play" ;;
        src/moves.ts) picked+="$always play sleep commands/play" ;;
        src/shows.ts) picked+="$always friends commands/play desktop/on-and-off" ;;
        # Everything depends on the other files, and a new file has no rule yet.
        *) echo all; exit ;;
    esac
done < <(changed_files "${1:-origin/main}")

[[ -n $picked ]] || { echo none; exit; }
tr ' ' '\n' <<< "$picked" | sed '/^$/d' | sort -u | paste -sd,
