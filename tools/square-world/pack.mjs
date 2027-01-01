// Packs what bake.py, trees.py and sky.py wrote into the files the square loads. See README.md.
//     node tools/square-world/pack.mjs <folder with the downloads> <folder they wrote to> [public/square]
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { MeshoptEncoder as pen, MeshoptSimplifier as thin } from 'meshoptimizer';
import sharp from 'sharp';

const [source, from, out = 'public/square', only = ''] = process.argv.slice(2); await pen.ready; await thin.ready; thin.useExperimentalFeatures = true;
const numbers = (name, Kind = Float32Array) => new Kind(new Uint8Array(fs.readFileSync(path.join(from, name))).buffer), words = name => JSON.parse(fs.readFileSync(path.join(from, name), 'utf8'));
const bytes = array => new Uint8Array(array.buffer, array.byteOffset, array.byteLength), clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)));
const blocks = []; let length = 0;
const add = data => { const at = length; blocks.push(data); length += data.length; return [at, data.length]; };
fs.mkdirSync(path.join(out, 'world', 's'), { recursive: true });

/** Points and triangles of something made of stone, with its light. few: the same with this share of the triangles, moved no more than so many metres, for far away and for reflections. */
const shape = (p, n, u, m, l, f, shift, [share, slip]) => {
  const [less] = thin.simplifyWithAttributes(f, Float32Array.from(p), 3, Float32Array.from(n), 3, [slip, slip, slip], null, Math.round(f.length * share / 3) * 3, slip, ['ErrorAbsolute', 'Prune']);
  const many = p.length / 3, [order, used] = pen.reorderMesh(f, true, false), page = Buffer.alloc(used * 20), few = less.map(i => order[i]); console.log('triangles', f.length / 3, 'few', few.length / 3);
  for (let i = 0; i < many; i++) {
    const to = order[i]; if (!(to < used)) continue; const o = to * 20;
    // Two millimetres a step.
    [p[i * 3], p[i * 3 + 1], p[i * 3 + 2] + shift].forEach((v, k) => page.writeInt16LE(clamp(v * 500, -32767, 32767), o + k * 2)); page.writeUInt8(m[i], o + 6);
    for (let k = 0; k < 3; k++) page.writeInt8(clamp(n[i * 3 + k] * 127, -127, 127), o + 8 + k);
    for (let k = 0; k < 2; k++) page.writeInt16LE(clamp(u[i * 2 + k] * 256, -32767, 32767), o + 12 + k * 2);
    // Light as a colour and how strong it is, so the dark corners keep their steps.
    const rgb = [0, 1, 2].map(k => Math.max(0, l[i * 3 + k])), most = Math.min(8, Math.max(...rgb, 1e-4)), power = Math.ceil(Math.sqrt(most / 8) * 255);
    rgb.forEach((v, k) => page.writeUInt8(clamp(v / ((power / 255) ** 2 * 8) * 255, 0, 255), o + 16 + k)); page.writeUInt8(power, o + 19);
  }
  const pack = faces => [...add(pen.encodeIndexBuffer(bytes(faces), faces.length, 4)), faces.length];
  return { points: [...add(pen.encodeVertexBuffer(page, used, 20)), used], index: pack(f), few: pack(few) };
};
const wrap = (head, name) => {
  const text = Buffer.from(JSON.stringify(head)), lead = Buffer.alloc(4), pad = Buffer.alloc((4 - (text.length + 4) % 4) % 4); lead.writeUInt32LE(text.length);
  const file = gzipSync(Buffer.concat([lead, text, pad, ...blocks]), { level: 9 }); fs.writeFileSync(path.join(out, name), file); console.log(name, length, 'zipped', file.length);
};

if (only === 'rooms') {
  // The inside of the town hall, from bakerooms.py.
  const load = name => shape(...['p', 'n', 'u', 'm', 'l'].map(part => numbers(`${name}.${part}`)), numbers(`${name}.f`, Uint32Array), 0, name === 'rooms' ? [.4, .06] : [1, .001]);
  wrap({ rooms: load('rooms'), polish: load('polish') }, 'rooms.bin.gz');
}
if (!only || only === 'shapes') {
  const stone = shape(...['p', 'n', 'u', 'm', 'l'].map(name => numbers(`stone.${name}`)), numbers('stone.f', Uint32Array), 15, [.3, .07]);
  const props = Object.fromEntries(Object.entries(words('props.json')).map(([name, { p, n, u, m, o, f }]) => [name, shape(p.flat(), n.flat(), u.flat(), m, o.flatMap(v => [v, v, v]), Uint32Array.from(f.flat()), 0, [.16, .03])]));
  const fp = numbers('floor.p'), ff = numbers('floor.f', Uint32Array);
  const head = {
    ...words('plan.json'), stone, props,
    floor: { points: [...fp].map(v => Math.round(v * 100) / 100), index: [...ff] }, kinds: words('trees.json'),
  };
  wrap(head, 'world.bin.gz');
}
if (!only || only === 'pictures') {
  const save = async (picture, name, wide, high, quality, more = {}) => { for (const [folder, k] of [['', 1], ['s', .5]]) await picture.clone().resize(Math.round(wide * k), Math.round(high * k), { kernel: 'lanczos3', fit: 'fill' }).webp({ quality, effort: 5, ...more }).toFile(path.join(out, 'world', folder, `${name}.webp`)); };
  const ground = sharp(path.join(from, 'ground.png')), { width, height } = await ground.metadata();
  await save(ground, 'light', width, height, 88, { smartSubsample: true }); await save(sharp(path.join(from, 'sky.png')), 'sky', 4096, 1024, 97, { smartSubsample: true }); await save(sharp(path.join(from, 'leaves.png')), 'leaves', 1024, 1024, 78, { alphaQuality: 60, exact: true });
  const stone = [['cobble', 'patterned_cobblestone'], ['granite', 'granite_tile'], ['ashlar', 'marble_01'], ['smooth', 'beige_wall_002'], ['slate', 'roof_slates_03'], ['grass', 'leafy_grass'], ['bark', 'bark_platanus']];
  for (const [name, folder] of stone) {
    const at = file => path.join(source, folder, `${file}.jpg`), grey = file => sharp(at(file)).resize(1024, 1024).greyscale().raw().toBuffer();
    await save(sharp(at('Diffuse')), name, 1024, 1024, 80);
    // Which way it leans in red and green, how rough it is in blue, and how high in what is left of the light: one picture for all four.
    const [lean, rough, high, open] = await Promise.all([sharp(at('nor_gl')).resize(1024, 1024).removeAlpha().raw().toBuffer(), grey('Rough'), grey('Displacement'), grey('AO')]), page = Buffer.alloc(1024 * 1024 * 3);
    for (let i = 0; i < 1024 * 1024; i++) { page[i * 3] = lean[i * 3]; page[i * 3 + 1] = lean[i * 3 + 1]; page[i * 3 + 2] = Math.round(open[i] * .5 + high[i] * .5 * .6 + rough[i] * .2); }
    await save(sharp(page, { raw: { width: 1024, height: 1024, channels: 3 } }), `${name}-n`, 1024, 1024, 86, { smartSubsample: true });
  }
}
