#!/usr/bin/env bash
set -euo pipefail

uuid=mochi@desktop-pet
gnome-extensions disable "$uuid" 2>/dev/null || true
rm -rf "${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$uuid"
echo "Mochi has moved out. Bye bye!"
