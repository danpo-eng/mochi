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

setting_names() {
    grep -oE '^export const [A-Z_]+' "$1" || true
}

main() {
    [[ $EUID -ne 0 ]] || fail "Please run this without sudo: Mochi is installed for one user."

    uuid=mochi@desktop-pet
    archive=${MOCHI_ARCHIVE:-https://github.com/danpo-eng/mochi/releases/latest/download/mochi.tar.gz}
    source_dir=
    if [[ -f ${BASH_SOURCE[0]:-} ]]; then
        source_dir=$(dirname "${BASH_SOURCE[0]}")
    fi
    target=${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$uuid

    if ! command -v gnome-shell >/dev/null || ! command -v gsettings >/dev/null; then
        fail "Mochi needs the GNOME desktop."
    fi

    # A copy of the repository holds TypeScript, and what GNOME can run has to be built from it.
    if [[ -n $source_dir && -d $source_dir/src ]]; then
        source_dir=$source_dir/dist/mochi
        [[ -f $source_dir/extension/metadata.json ]] || fail "Run ./build.sh first."
    fi

    # Without a local copy, as in "curl ... | bash", download one.
    if [[ -z $source_dir || ! -f $source_dir/extension/metadata.json ]]; then
        download=$(mktemp -d)
        trap 'rm -rf "$download"' EXIT
        fetch "$archive" | tar -xz -C "$download" --strip-components=1 ||
            fail "Mochi could not be downloaded. Please try again in a few minutes."
        source_dir=$download
    fi

    version=$(gnome-shell --version | grep -oE '[0-9]+' | head -n1)
    grep -q "\"$version\"" "$source_dir/extension/metadata.json" ||
        fail "Mochi has not been tested on GNOME $version. See the README for supported versions."

    # Keep the user's settings, unless this version has different ones.
    settings=
    if [[ -f $target/settings.js ]]; then
        if [[ $(setting_names "$target/settings.js") == "$(setting_names "$source_dir/extension/settings.js")" ]]; then
            settings=$(<"$target/settings.js")
        else
            old_settings=${XDG_CONFIG_HOME:-$HOME/.config}/mochi/settings.old.js
            mkdir -p "$(dirname "$old_settings")"
            cp "$target/settings.js" "$old_settings"
            echo "Mochi's settings changed in this version, so they are back to the defaults."
            echo "Your old settings are in $old_settings"
        fi
    fi
    rm -rf "$target"
    mkdir -p "$target"
    cp -r "$source_dir"/extension/* "$target"/
    [[ -z $settings ]] || printf '%s\n' "$settings" > "$target/settings.js"

    command_file=$HOME/.local/bin/mochi
    if [[ -e $command_file ]] && ! grep -q "$uuid" "$command_file"; then
        echo "Another program is already called mochi, so the mochi command was not added."
    else
        mkdir -p "$HOME/.local/bin"
        # "mochi update" may be running from this file, so replace it instead of writing into it.
        rm -f "$command_file"
        cp "$source_dir/mochi" "$command_file"
    fi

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
