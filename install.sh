#!/usr/bin/env bash
# Installs Mochi for the current user. Run it again to update.
set -euo pipefail

fail() {
    echo "$1" >&2
    exit 1
}

fetch() {
    if command -v curl >/dev/null; then
        curl -fsSL "$1"
    elif command -v wget >/dev/null; then
        wget -qO- "$1"
    else
        fail "Downloading Mochi needs curl or wget."
    fi
}

main() {
    [[ $EUID -ne 0 ]] || fail "Please run this without sudo: Mochi is installed for one user."

    uuid=mochi@desktop-pet
    archive=${MOCHI_ARCHIVE:-https://github.com/danpo-eng/mochi/archive/refs/heads/main.tar.gz}
    source_dir=
    if [[ -f ${BASH_SOURCE[0]:-} ]]; then
        source_dir=$(dirname "${BASH_SOURCE[0]}")/extension
    fi
    target=${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$uuid

    if ! command -v gnome-shell >/dev/null || ! command -v gsettings >/dev/null; then
        fail "Mochi needs the GNOME desktop."
    fi

    # Without a local copy, as in "curl ... | bash", download one.
    if [[ ! -f $source_dir/metadata.json ]]; then
        download=$(mktemp -d)
        trap 'rm -rf "$download"' EXIT
        fetch "$archive" | tar -xz -C "$download" --strip-components=1
        source_dir=$download/extension
    fi

    version=$(gnome-shell --version | grep -oE '[0-9]+' | head -n1)
    grep -q "\"$version\"" "$source_dir/metadata.json" ||
        fail "Mochi has not been tested on GNOME $version. See the README for supported versions."

    rm -rf "$target"
    mkdir -p "$target"
    cp "$source_dir"/* "$target"/

    # A running GNOME does not know a new extension yet, so edit its lists directly.
    enabled=$(gsettings get org.gnome.shell enabled-extensions)
    if [[ $enabled != *"'$uuid'"* ]]; then
        if [[ $enabled == *"'"* ]]; then
            enabled="${enabled%]}, '$uuid']"
        else
            enabled="['$uuid']"
        fi
        gsettings set org.gnome.shell enabled-extensions "$enabled"
    fi
    # Turning an extension off puts it on a second list, which wins over the first.
    disabled=$(gsettings get org.gnome.shell disabled-extensions)
    if [[ $disabled == *"'$uuid'"* ]]; then
        disabled=${disabled//"'$uuid', "/}
        disabled=${disabled//", '$uuid'"/}
        disabled=${disabled//"'$uuid'"/}
        gsettings set org.gnome.shell disabled-extensions "$disabled"
    fi

    echo "Mochi is installed. Log out and back in to meet Mochi."
    if [[ $(gsettings get org.gnome.shell disable-user-extensions) == true ]]; then
        echo "Extensions are turned off in GNOME. Turn them on in the Extensions app first."
    fi
}

# Wrapped in a function so a download that is cut off runs nothing.
main
