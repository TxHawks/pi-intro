# pi-intro

A [pi](https://pi.dev) extension that loops an ASCII animation above pi's startup header. The
animation is a plain bash script, so you can use your own.

The version, key hints, model scope, skills and extensions still show below it, and still expand
with `ctrl+o`.

## Install

```sh
pi install git:github.com/TxHawks/pi-intro
```

## Use your own animation

Save it as `~/.pi/agent/intro.sh`, or set `PI_INTRO_SCRIPT` to its path. Without either, you get a
color wave running across the pi logo ([`animations/pi.sh`](animations/pi.sh)).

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
