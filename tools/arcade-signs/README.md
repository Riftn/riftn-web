# Arcade signs

Draws the lit sign on the roof of every game in the Arcade: `public/arcade/signs/<game>.svg`.
`src/components/app/arcade/street/signs.ts` builds each drawing in depth, with its own light.

```
npm i opentype.js clipper-lib          # in this folder, not in the site
node make.mjs ../../public/arcade/signs
node make.mjs ../../public/arcade/signs hq   # just one
```

`ttf/` needs these faces, from Google Fonts or `@fontsource` (saved as ttf): cinzel (900), cinzel-decorative (900),
bangers, audiowide, black-ops-one, luckiest-guy, lilita-one, oxanium (800), press-start-2p, syncopate (700), limelight,
titan-one, rammetto-one, vt323, pacifico, mountains-of-christmas (700), big-shoulders-display (900). All are under the SIL Open Font License or Apache 2.0; only outlines are used.

- A new game: add a drawing named after its slug to `SIGNS` in `make.mjs`. Until then its name stands there in plain lit letters.
- Tide Crown, SPEND!, Riftoff and Crownfall follow the logo their maker already uses.
- Chartopia is its own brand picture (`chartopia-logo.webp`, cut from `public/arcade/chartopia-brand-v1.webp`), mark beside the name.
- Barca is the lettering of its cover (`barca-logo.webp`, here), laid on a plate the same way.
- Last Chad Standing is the logo from its title screen (`last-chad-standing-logo.webp`, here) on a hot plate, because black letters vanish on a black machine.
- Smashed is the game's own logo picture, fetched from its site and laid on a plate of the same outline (`picture`). A maker with a finished
  logo gets the same: don't redraw it.
- `data-look` on a path: top colour, foot colour, how far forward it starts, its depth (cm), lamp (0 is metal), how it stirs
  (1 a tube that stutters, 2 lamps that chase, 3 breathes), and its place in the beat.
