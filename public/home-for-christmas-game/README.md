Home for Christmas is Riftn's own game: a squirrel mum carries three babies through the snow to the Christmas tree, and every night is harder.

Plain files, no build step. `index.html` loads `js/main.js`; `a/` holds the models, pictures and sound; `vendor/three.module.js` is three.js 0.160.0 (minified build).

- `js/teach.js` is the first run: the game stops at each new move, shows it, and goes on once it is made. It also holds the tips.
- `js/arcade.js` is the only part that knows about the Arcade: Leave game, and the best distance, which the page around the frame keeps. It is the best of one run, saved as `run <metres>;was <older total>`.
- Change `V` in `js/sound.js` when a sound file changes.
- `#fps` on the address shows the frame rate. `?test=1` stops the clock so frames can be stepped with `run(n)`.
- Picture sharpness lowers itself on slow machines; the contact shadows (half size, see `gfx.js`) switch off first.
- `a/bark.webp`, `a/rock.webp` and `a/wood.webp` are made from Poly Haven scans (bark_brown_02, cliff_side, weathered_planks), CC0.

The web Arcade and the app load this same page. See LICENSE-HomeForChristmas for who owns it.
- `a/lilita.woff2` is Lilita One, SIL Open Font License 1.1.
