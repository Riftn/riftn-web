# war-game

The built copy of Rift Off, the Arcade shooter. The source and the build steps
are in `tools/rift-off`.

- `assets/index-*.js` is the game.
- `index.html` is kept by hand. Besides the game it holds two things a build does
  not produce, so never replace it with `dist/index.html`:
  - The loading signal: it tells the Arcade page when the menu is up.
  - The touch controls: the shared layer in `/arcade-touch/` plus the buttons.
    They write to `_rawLook`, `_pendingDown` and `_pendingUp` in the game's input
    and report the stick as a gamepad.

The game runs in a sandboxed frame without an origin of its own. It reaches the
page only through messages: `ready`, `error`, `exit`, `net` for online rooms, and
`save` and `load` for settings and best scores.

It starts from an open source engine under the MIT licence, see
`LICENSE-ClaudeOfDuty` at the root.
