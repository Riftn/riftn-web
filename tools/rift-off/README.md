# Rift Off

The source of the Arcade shooter at `/arcade/claude-of-duty`. The site serves the
built file in `public/war-game/`.

## Build

```bash
cd tools/rift-off
npm install --no-save --no-package-lock three@0.180.0 vite@7.3.6
npx vite build
```

Copy `dist/assets/index-*.js` into `public/war-game/assets/`, delete the old one,
and put the new file name into `public/war-game/index.html`. Do not copy
`dist/index.html`: the page on the site also holds the loading signal and the
touch controls. Then remove `dist` and `node_modules`.

## Where things are

| Folder | What it holds |
| --- | --- |
| `src/game` | Modes, score, upgrades, jump pads, portals, pickups |
| `src/player` | Movement: run, slide, dash, jumps |
| `src/weapons` | Guns, hands and how they move |
| `src/ai` | Enemies: bodies, routes, decisions |
| `src/world`, `src/sky`, `src/materials` | The city, the four skies, surfaces |
| `src/render`, `src/fx` | Picture and effects |
| `src/ui` | Menu, HUD, radar |
| `src/net` | Online rooms |
| `src/core/warm.js` | Builds every shader before the menu, so nothing loads mid match |

## Address options

`q=phone|low|medium|high|ultra` picks the graphics, `mode=survival|strike|hold|gungame|oneshot`
starts a mode at once, `mood=` picks the sky, `mp=1&seed=N` is an online room.

Everything is drawn and voiced by code, so there are no pictures, models or sound
files to load. The HUD font is Barlow Condensed (`src/ui/fonts/LICENSE`).

The engine started from an open source project, see `LICENSE-ClaudeOfDuty`.
