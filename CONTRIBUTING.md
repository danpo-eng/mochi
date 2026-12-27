# Adding something to Mochi

1. Make a branch: `git switch -c my-feature`
2. Write the feature, and a test for it in `tests/driver/extension.js`.
3. Run `tests/test.sh`. It looks at the files you changed and runs only the tests they need.
4. Open a pull request and fill in the form. GitHub runs those same tests on the oldest and newest supported GNOME that is easy to get.
5. After merging, GitHub runs every test on every distro.

A new test suite must be added to a session in `tests/run.sh`. A new file in `extension/` runs every test until it has a rule in `tests/pick.sh`.

| Command | What it runs |
|---|---|
| `tests/test.sh` | What your changes need |
| `tests/test.sh night,wishes` | The tests you name |
| `tests/test.sh all` | Everything |
| `tests/containers.sh docker.io/library/debian:13` | Everything, on another distro |
