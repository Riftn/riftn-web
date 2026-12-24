# The crowd in the town hall square

`node tools/square-crowd/run.mjs` turns the arcade avatars (`public/trenchstar-game/avatar2.js`) into the two files the square loads:

- `public/square/crowd.bin.gz`: twelve bodies at three levels of detail, and every move worked out frame by frame.
- `public/square/faces.webp`: sixteen painted faces.

Run it again after the avatars change. It needs Playwright with Chromium.
