# Adding something to Mochi

1. Make a branch: `git switch -c my-feature`
2. Write the feature in `src/`, and a test next to it.
3. Run `./build.sh`. It checks the types and builds the JavaScript that GNOME runs, in `dist/`. Then `./install.sh` installs it for you. Building needs npm, podman or docker.
4. Run `./test.sh`. It looks at the files you changed and runs only the tests they need.
5. Open a pull request and fill in the form. GitHub runs those same tests on the oldest and newest supported GNOME that is easy to get.
6. After merging, GitHub runs every test on every distro. If they pass, it publishes a new release, which is what people install.

## Code style

- Use `match` from [ts-pattern](https://github.com/gvergnaud/ts-pattern) to choose between cases, and end it with `.exhaustive()` so a forgotten case does not build. A short `if` that returns early is fine, `else` is not.
- Things that can fail outside of Mochi's control go through `attempt` in `src/core/errors.ts` and get their own kind of error.
- Only add a library that is safe: well known, maintained, and without install scripts.

## Where things are

| Folder in `src/` | What is in it |
|---|---|
| `acts/` | What Mochi does, one folder per act: `sit`, `walk`, `sleep`, `rocket`, `pester`, `feelings`, `tricks` and `friends`. Each holds the movement, the drawing and the test |
| `core/` | Mochi's body: moving, falling and being picked up |
| `drawing/` | Colors, shapes and faces |
| `looks/` | Colors and outfits you can choose |
| `day/` | What happens during a day, and the battery |
| `desktop/` | Where Mochi can be on the screen |
| `commands/` | What the `mochi` command changes |
| `install/` | Tests for installing, updating and uninstalling |
| `testing/` | What the tests share: a virtual mouse, screenshots, and the scripts behind `./test.sh` |

To add an act, make a folder in `acts/`, add its moves to `acts/index.ts`, and its names to `core/types.ts`. The build tells you what is still missing.

## Tests

A test sits next to what it tests and ends in `.test.ts`. It runs in a real GNOME that stays hidden, with a virtual mouse. `acts/acts.test.ts` checks every move Mochi has, so most new moves need no test of their own. If yours does, add its name to a session in `src/testing/run/run.sh`.

| Command | What it runs |
|---|---|
| `./test.sh` | What your changes need |
| `./test.sh sleep,temper` | The folders and tests you name |
| `./test.sh all` | Everything |
| `src/testing/run/containers.sh docker.io/library/debian:13` | Everything, on another distro |
