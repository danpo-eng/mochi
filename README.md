# Mochi

A squishy little friend who lives along the bottom of your GNOME desktop.

![Mochi and friends camping](docs/camp.png)

Most of the time Mochi sits around or naps in a nightcap. Now and then Mochi flies about, dances, tells a joke, hangs from the top of the screen and falls off, goes camping, or invites friends over to play. Once in a while Mochi hovers near your pointer and asks for attention.

![Mochi's friends visiting](docs/visit.png)

## Playing with Mochi

- **Tap** for hearts, or to send Mochi away when being pestered.
- **Rub** with the pointer to pet.
- **Drag and throw.** Mochi bounces. Throw too hard too often and Mochi sulks.
- **Tap a sulking Mochi** to give a cookie and be forgiven.
- **Right-click** for a random trick.

Only the characters' bodies take clicks. Everything around them passes through to your windows.

## Install

Mochi needs **GNOME 51**, the only version it has been tested on.

```sh
curl -fsSL https://raw.githubusercontent.com/danpo-eng/mochi/main/install.sh | bash
```

Then log out and back in. There is nothing to compile. Do not use `sudo`: Mochi is installed for your user only.

You can also read the code first: clone this repo and run `./install.sh` in its folder.

- **Update:** run the same command again, then log out and back in. This replaces `settings.js`, so keep a copy if you changed it.
- **Uninstall:** run this, or `./uninstall.sh` from a clone.

  ```sh
  curl -fsSL https://raw.githubusercontent.com/danpo-eng/mochi/main/uninstall.sh | bash
  ```

## Settings

Edit `~/.local/share/gnome-shell/extensions/mochi@desktop-pet/settings.js`, then log out and back in. You can change the size, outfit, phrases, and how often Mochi pesters you, has friends over or goes camping.

## Performance

CPU use of the whole GNOME Shell process, as a share of one core:

| | CPU |
|---|---|
| Without Mochi | about 0.4% |
| Sitting or sleeping | about 2.4% |
| Dancing | about 8% |
| Two friends visiting (about a minute) | about 15% |
| Camping with two friends (about two minutes) | about 9% |

Extra memory was too small to tell apart from GNOME's normal variation of a few MB, and it did not grow after visits and camping.

Measured in a headless GNOME Shell 51.2 session at 1280×800 on an 8-thread Intel laptop with integrated graphics. Your numbers will differ.

Mochi stops moving while something is full screen, and is unloaded while the screen is locked.

## Code

| File in `extension/` | What it does |
|---|---|
| `extension.js` | Timer, and choosing what happens next |
| `character.js` | One character: movement, throwing, speech |
| `moves.js` | Poses and tricks |
| `shows.js` | Visits and camping |
| `draw.js` | Drawing |

Mochi is an unofficial fan project. It is not made or endorsed by Anthropic or GNOME.

## License

[MIT](LICENSE)
