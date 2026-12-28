#!/usr/bin/env bash
# Prints the tests a change needs: "none", "all" or a list such as "install,play,sleep".
# Usage: src/testing/run/pick.sh [BASE] compares with a branch or commit, origin/develop if not given.
#        src/testing/run/pick.sh -      reads the changed files from standard input.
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

# Quick, and they notice a Mochi that cannot start, or an act that breaks.
always=" commands/file-watchers acts/acts"
picked=
while read -r file || [[ -n $file ]]; do
    case $file in
        *.md | LICENSE | .gitignore | .github/ISSUE_TEMPLATE/*) ;;
        # Only types, which are checked while building.
        src/core/types.ts) ;;
        mochi) picked+=" install commands" ;;
        install.sh | src/install/*) picked+=" install" ;;
        src/commands/config.ts) picked+="$always commands looks/colors sleep day/moments on-and-off" ;;
        src/commands/*) picked+=" commands" ;;
        src/looks/*) picked+="$always looks" ;;
        # These always run, see test.sh.
        *.unit.test.ts) ;;
        src/desktop/*.test.ts) picked+=" desktop" ;;
        src/day/*) picked+="$always day/moments day/day" ;;
        # An act runs its own tests.
        src/acts/*/*) picked+="$always $(cut -d/ -f3 <<< "$file")" ;;
        # Everything depends on the other files, and a new folder has no rule yet.
        *) echo all; exit ;;
    esac
done < <(changed_files "${1:-origin/develop}")

[[ -n $picked ]] || { echo none; exit; }
tr ' ' '\n' <<< "$picked" | sed '/^$/d' | sort -u | paste -sd,
