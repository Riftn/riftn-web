# Street Slayer engine

Our own engine for Street Slayer, drawn from the commissioned build's sprite
sheets and sounds in `public/street-slayer-game/`. Plain JS, bundled with
esbuild into one hashed file.

- `atlas.mjs` reads the original `data.js` and writes `atlas.json` (frames,
  hotspots, timings, the street's scenery). Run it only if `data.js` changes.
- `build.mjs` bundles `src/main.js` into `public/street-slayer-game/slayer.<hash>.js`
  and writes `play.html` from `play.template.html`.

## Online co-op

Two players. One game (the host) runs the fight at 60 steps a second and sends
a picture of it 30 times a second; the other sends its buttons and draws the
pictures it gets back. The game never opens a socket: it posts to the page
around it (`street-slayer` out, `street-slayer-host` in), and that page signs
in to the `/brawl` socket on the API (riftn-backend `src/games/brawl.*`). If the
host leaves, the partner's game takes over from the last picture it had.

## Tuning

`src/tuning.js`: `CLASSIC` is what the original build sent (about three on
screen, three a wave), `DENSITY` doubles it, `COOP_EXTRA` adds half again for a
pair.
