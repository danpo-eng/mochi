#!/usr/bin/env bash
set -euo pipefail

if [[ $EUID -eq 0 ]]; then
    echo "Please run this without sudo: Mochi is installed for one user." >&2
    exit 1
fi

uuid=mochi@desktop-pet
if command -v gsettings >/dev/null; then
    for key in enabled-extensions disabled-extensions; do
        list=$(gsettings get org.gnome.shell "$key" 2>/dev/null) || continue
        [[ $list == *"'$uuid'"* ]] || continue
        list=${list//"'$uuid', "/}
        list=${list//", '$uuid'"/}
        list=${list//"'$uuid'"/}
        gsettings set org.gnome.shell "$key" "$list"
    done
fi
rm -rf "${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$uuid"
echo "Mochi has moved out. Bye bye!"
