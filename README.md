# pi-intro

A [pi](https://pi.dev) extension that loops an ASCII animation above pi's startup header. The
animation is a plain bash script, so you can use your own.

Below it are the version and key hints. To save space, the model scope and the loaded context files,
skills, prompts and extensions only show when you expand them with `ctrl+o`. Warnings about them
always show.

## Install

```sh
pi install git:github.com/TxHawks/pi-intro
```

## Use your own animation

The first of these that exists is used:

1. `$PI_INTRO_SCRIPT`, the path of a script
2. `.pi/agent/intro.sh` in the folder you start pi in, for a single project
3. `~/.pi/agent/intro.sh`, for all projects
4. [`animations/pi.sh`](animations/pi.sh), a color wave running across the pi logo

A project's script only runs if you trust the project, so a repo you just cloned can't run code when
you open pi in it. If pi hasn't asked you yet, run `/trust` and then `/reload`.

- The script can loop forever or exit. If it exits, it is started again.
- Colors, clearing the screen and moving the cursor all work.
- Its output is a pipe, not a terminal, so a check like `[[ -t 1 ]]` fails. Remove it if your script
  has one.
- The screen is as wide as the terminal and 40 rows high (`$COLUMNS` and `$LINES`). Taller output
  scrolls.

## When it pauses

The script is paused while the animation is scrolled out of view. In regular mode
(`--tui-mode regular`), rows that are scrolled out of view stay frozen even if the rest is visible,
because changing them would make pi redraw the whole terminal.

## Limitations

- pi can only replace its header as a whole, so the version and key hints are a copy of pi's own.
  They may lag behind when pi changes them.
- pi has no API for hiding what it lists below the header, so that relies on pi's internals. If they
  change, the lists show all the time again.
- In regular mode, pi prints the model scope before it loads extensions, so it always shows.
- Only one extension can set the header. If you have another one that does, the last one to load wins.

## Development

```sh
pnpm install # also installs the git hooks
pnpm format  # oxlint --fix, then oxfmt
pnpm lint    # includes type checking
pnpm test
```

To try your changes, run `pi --no-extensions -e ./src/index.ts`.

## License

[MIT](LICENSE)
