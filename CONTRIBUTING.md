# Adding something to Mochi

1. Make a branch: `git switch -c my-feature`
2. Write the feature in `src/`, and a test for it in `src/tests/`.
3. Run `./build.sh`. It checks the types and builds the JavaScript that GNOME runs, in `dist/`. Then `./install.sh` installs it for you. Building needs npm, podman or docker.
4. Run `./test.sh`. It looks at the files you changed and runs only the tests they need.
5. Open a pull request and fill in the form. GitHub runs those same tests on the oldest and newest supported GNOME that is easy to get.
6. After merging, GitHub runs every test on every distro. If they pass, it publishes a new release, which is what people install.

## Code style

- Use `match` from [ts-pattern](https://github.com/gvergnaud/ts-pattern) to choose between cases, and end it with `.exhaustive()` so a forgotten case does not build. A short `if` that returns early is fine, `else` is not.
- Things that can fail outside of Mochi's control go through `attempt` in `src/errors.ts` and get their own kind of error.
- Only add a library that is safe: well known, maintained, and without install scripts.

## Tests

Everything is in `src/tests/`, one folder per topic: `sleep`, `play`, `friends`, `looks`, `desktop`, `commands`, `day` and `install`. They run in a real GNOME that stays hidden, with a virtual mouse.

To add a test, add a file that exports one function, then add its name to a session in `src/tests/run/run.sh`. A new file in `src/` runs every test until it has a rule in `src/tests/run/pick.sh`.

| Command | What it runs |
|---|---|
| `./test.sh` | What your changes need |
| `./test.sh sleep,play/temper` | The folders and tests you name |
| `./test.sh all` | Everything |
| `src/tests/run/containers.sh docker.io/library/debian:13` | Everything, on another distro |
