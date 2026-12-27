# Mochi

Mochi is a squishy little friend who lives at the bottom of your GNOME desktop.

During the day Mochi sits around and keeps busy: playing with a ball, blowing bubbles, or carving a little wooden figure to show you. Sometimes Mochi builds a rocket and looks out of its little window until it pops in mid-air, dances, tells jokes, falls off the top of your screen, or invites friends over to play. You can tap, pet, drag and throw Mochi. Throw too hard and Mochi sulks until you give a cookie. Around ten at night Mochi pulls up a bed and sleeps until morning. Tap a sleeping Mochi and you only get a mumble, but `mochi play dance` always works.

## Supported systems

Mochi needs Linux with **GNOME 45 to 51**. It was tested on Ubuntu, Debian, Fedora, Arch Linux, openSUSE and AlmaLinux.

Other desktops, such as KDE Plasma and Xfce, and macOS and Windows are not supported.

## Install

```sh
curl -fsSL https://raw.githubusercontent.com/danpo-eng/mochi/main/install.sh | bash
```

Then log out and back in. Do not use `sudo`.

## Commands

| Command | What it does |
|---|---|
| `mochi start` | Show Mochi |
| `mochi stop` | Hide Mochi |
| `mochi play dance` | Ask Mochi to do something. `mochi play` lists everything |
| `mochi color mint` | Change Mochi's color. `mochi color` lists them all |
| `mochi wear beanie` | Dress Mochi up. `mochi wear` lists the outfits |
| `mochi sleep 22:00 7:00` | Set when Mochi goes to bed and wakes up. `mochi sleep off` turns this off |
| `mochi settings` | Change the size, phrases and how often things happen |
| `mochi doctor` | Find out why Mochi is not working, and how to fix it |
| `mochi update` | Get the newest version. Your settings are kept if they still fit, and saved as a backup if not |
| `mochi uninstall` | Remove Mochi |
| `mochi --version` | Show which version you have |
| `mochi --help` | Explain all of this. `mochi help play` explains one command |

If your terminal cannot find `mochi`, use `~/.local/bin/mochi` instead.

## License

[MIT](LICENSE). Mochi is an unofficial fan project, not made or endorsed by Anthropic or GNOME.
