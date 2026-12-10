/**
 * Reads the delivered Construct 2 project model (public/street-slayer-game/data.js)
 * and writes the sprite atlas the new engine draws from: every animation's frames
 * as source rectangles on the delivered sheets, plus the stage's scenery placement.
 *
 * Run: node packages/street-slayer/atlas.mjs
 *
 * The art is the commissioned art, untouched. Only the engine around it is new.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const dir = resolve(root, 'public/street-slayer-game');
const raw = readFileSync(resolve(dir, 'data.js'), 'utf8').replace(/^﻿/, '');
const project = JSON.parse(raw).project;
const types = project[3];

/** Object types the engine uses, by the role it gives them. */
const WANT = {
  fighter: 0, // the four playable fighters (suffix _00.._03)
  enemy: 5, // the street gang (suffix _color_02.._09)
  impact: 14,
  title: 27,
  gameover: 28,
  arrow: 12,
  face: 25,
  portrait: 22,
  scenery: 19,
  plates: 26,
  shop: 30,
  shot: 29,
  wave: 42,
  blood: 31,
  ice: 32,
  buttons: 33,
  pickup: 41,
};

const sheets = [];
const sheetIndex = (path) => {
  let i = sheets.indexOf(path);
  if (i < 0) {
    sheets.push(path);
    i = sheets.length - 1;
  }
  return i;
};

const r = (n) => Math.round(n * 1000) / 1000;
const anims = {};
for (const [role, idx] of Object.entries(WANT)) {
  const t = types[idx];
  const out = {};
  for (const a of t[7] || []) {
    out[a[0]] = {
      fps: a[1],
      loop: a[2] ? 1 : 0,
      // [sheet, x, y, w, h, hotspotX (0..1), hotspotY (0..1), duration multiplier]
      f: a[7].map((f) => [sheetIndex(f[0]), f[2], f[3], f[4], f[5], r(f[7]), r(f[8]), f[6] || 1]),
    };
  }
  anims[role] = out;
}

/** The stage's own placement of its scenery, light plates and shop, in layout pixels. */
const stageLayout = project[5].find((l) => l[0] === 'stage');
const byIndex = Object.fromEntries(Object.entries(WANT).map(([k, v]) => [v, k]));
const scenery = [];
for (const layer of stageLayout[6]) {
  if (layer[0] !== 'fund_01') continue;
  for (const inst of layer[14]) {
    const role = byIndex[inst[1]];
    if (!role || !['scenery', 'plates', 'shop'].includes(role)) continue;
    const w = inst[0];
    const props = inst[5] || [];
    const anim = typeof props[1] === 'string' && props[1] !== 'Default' ? props[1] : Object.keys(anims[role])[0];
    scenery.push({
      role,
      anim,
      frame: Number.isInteger(props[2]) ? props[2] : 0,
      x: r(w[0]),
      y: r(w[1]),
      w: r(w[3]),
      h: r(w[4]),
      o: r(w[7]),
      hx: r(w[8]),
      hy: r(w[9]),
    });
  }
}

const atlas = {
  note: 'Written by packages/street-slayer/atlas.mjs from the delivered data.js. Do not edit.',
  stage: { width: stageLayout[1], height: stageLayout[2] },
  sheets,
  anims,
  scenery,
};
writeFileSync(resolve(dir, 'atlas.json'), JSON.stringify(atlas));
console.log(`atlas.json: ${sheets.length} sheets, ${Object.values(anims).reduce((n, a) => n + Object.keys(a).length, 0)} animations, ${scenery.length} scenery pieces`);
