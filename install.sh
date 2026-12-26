#!/usr/bin/env bash
# Installs Mochi for the current user. Run it again to update.
set -euo pipefail

main() {
    if [[ $EUID -eq 0 ]]; then
        echo "Please run this without sudo: Mochi is installed for one user." >&2
        exit 1
    fi

    uuid=mochi@desktop-pet
    repo=https://github.com/danpo-eng/mochi
    source_dir=$(dirname "${BASH_SOURCE[0]:-/nowhere/install.sh}")/extension
    target=${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$uuid

    command -v gnome-shell >/dev/null || { echo "Mochi needs the GNOME desktop." >&2; exit 1; }

    # Without a local copy, as in "curl ... | bash", download one.
    if [[ ! -f $source_dir/metadata.json ]]; then
        download=$(mktemp -d)
        trap 'rm -rf "$download"' EXIT
        curl -fsSL "$repo/archive/refs/heads/main.tar.gz" | tar -xz -C "$download" --strip-components=1
        source_dir=$download/extension
    fi

    version=$(gnome-shell --version | grep -oE '[0-9]+' | head -n1)
    if ! grep -q "\"$version\"" "$source_dir/metadata.json"; then
        echo "Mochi has not been tested on GNOME $version. See the README for supported versions." >&2
        exit 1
    fi

    rm -rf "$target"
    mkdir -p "$target"
    cp "$source_dir"/* "$target"/

    # A running GNOME does not know a new extension yet, so edit the enabled list directly.
    enabled=$(gsettings get org.gnome.shell enabled-extensions)
    if [[ $enabled != *"'$uuid'"* ]]; then
        if [[ $enabled == *"'"* ]]; then
            enabled="${enabled%]}, '$uuid']"
        else
            enabled="['$uuid']"
        fi
        gsettings set org.gnome.shell enabled-extensions "$enabled"
    fi

    echo "Mochi is installed. Log out and back in to meet Mochi."
    if [[ $(gsettings get org.gnome.shell disable-user-extensions) == true ]]; then
        echo "Extensions are turned off in GNOME. Turn them on in the Extensions app first."
    fi
}

# Wrapped in a function so a download that is cut off runs nothing.
main
