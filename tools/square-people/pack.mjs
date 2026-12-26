// Packs what people.py wrote into the files the square loads. See README.md.
//     node pack.mjs <folder people.py wrote to> [public/square] [quick: leave the pictures alone]
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { MeshoptEncoder as pen, MeshoptSimplifier as knife } from 'meshoptimizer';
import sharp from 'sharp';
import { ACROSS, distant, TILE } from './far.mjs';

const [from, out = 'public/square', quick] = process.argv.slice(2);
await pen.ready; await knife.ready;
const LEVELS = [5700, 1900], FAR = [900, 320], HAIR = [1, .6], TALL = 2, WIDE = 3;
const { joints, rows, spans, people } = JSON.parse(fs.readFileSync(path.join(from, 'moves.json'), 'utf8'));
const bytes = array => new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
const blocks = []; let length = 0;
const add = data => { const at = length; blocks.push(data); length += data.length; return [at, data.length]; };

// Every joint's whole story in one run, so that neighbours in the file are neighbours in time. The last three bits are noise.
// A joint moves by as much as WIDE metres, more than anyone is tall: a turn about the floor under them comes with it.
const poses = new Float32Array(new Uint8Array(fs.readFileSync(path.join(from, 'moves.f32'))).buffer), told = new Int16Array(rows * joints * 8);
if (poses.some((v, i) => i % 8 > 3 && Math.abs(v) > WIDE)) throw new Error('A joint moves further than WIDE');
for (let j = 0; j < joints; j++) for (let r = 0; r < rows; r++) for (let k = 0; k < 8; k++) told[(j * rows + r) * 8 + k] = Math.round(Math.max(-1, Math.min(1, poses[(r * joints + j) * 8 + k] / (k < 4 ? 1 : WIDE))) * 4095) * 8;
const moves = add(pen.encodeGltfBuffer(bytes(told), rows * joints, 16, 'ATTRIBUTES', 0));

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)));
const bodies = [], count = [], painted = [];
/** What each corner belongs to: 0 a top, 1 a head, 2 hair, 3 trousers or a skirt, 4 shoes. Every piece of clothing lies on its own in the picture, and the bones it hangs on say which it is. */
const HEAD = 5, LEG = [13, 14, 24, 25], FOOT = [15, 16, 26, 27];
const pieces = ({ position, joint, weight, kind, index }) => {
  const up = kind.map((_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, all = new Map();
  for (let i = 0; i < index.length; i += 3) for (const k of [1, 2]) up[root(index[i + k])] = root(index[i]);
  for (let i = 0; i < index.length; i += 3) {
    const three = index.slice(i, i + 3), [a, b, c] = three.map(j => position.slice(j * 3, j * 3 + 3)), u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k]);
    const area = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]), one = all.get(root(three[0])) ?? { area: 0, leg: 0, foot: 0, high: 0 }; all.set(root(three[0]), one); one.area += area * 3;
    for (const j of three) { one.high = Math.max(one.high, position[j * 3 + 1]); for (let k = 0; k < 4; k++) { const w = weight[j * 4 + k] * area, on = joint[j * 4 + k]; if (LEG.includes(on)) one.leg += w; if (FOOT.includes(on)) one.foot += w; } }
  }
  return kind.map((what, i) => { const one = all.get(root(i)); return what || !one ? what : one.foot > one.area / 2 || one.leg > one.area / 2 && one.high < .46 ? 4 : one.leg > one.area / 2 && one.high < 1.2 ? 3 : 0; });
};
for (const [name, sex] of people) {
  const { position, normal, joint, weight, uv, kind, open, lid, index, inside } = JSON.parse(fs.readFileSync(path.join(from, `${name}.json`), 'utf8'));
  const n = position.length / 3, part = pieces({ position, joint, weight, kind, index }), spots = new Float32Array(position), traits = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) traits.set([normal[i * 3], normal[i * 3 + 1], normal[i * 3 + 2], uv[i * 2], uv[i * 2 + 1], kind[i]], i * 6);
  const solid = [], hair = [];
  for (let i = 0; i < index.length; i += 3) (kind[index[i]] === 2 ? hair : solid).push(...index.slice(i, i + 3));
  // Where two pieces of the picture meet, the seam has to stay a seam. Corners that only differ in shading may be joined.
  const together = new Map(), hold = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const key = [0, 1, 2].map(k => position[i * 3 + k].toFixed(5)).join(); together.set(key, [...together.get(key) ?? [], i]); }
  for (const group of together.values()) for (const i of group) if (group.some(j => kind[i] !== kind[j] || Math.hypot(uv[i * 2] - uv[j * 2], uv[i * 2 + 1] - uv[j * 2 + 1]) > .004)) hold[i] = 2;
  // Lips are only shut as long as their edges stay where they are: there is no mouth behind them.
  const mouth = new Set(inside.map(i => [0, 1, 2].map(k => position[i * 3 + k].toFixed(5)).join()));
  for (const i of index) if (kind[i] === 1 && mouth.has([0, 1, 2].map(k => position[i * 3 + k].toFixed(5)).join())) hold[i] = 1;
  // A head counts for more than its size, because that is where people look: it is cut as if it were twice as big.
  const felt = spots.slice(), top = [0, 1, 2].map(k => { const all = [...position.keys()].filter(i => i % 3 === k && kind[(i - k) / 3] === 1).map(i => position[i]); return (Math.min(...all) + Math.max(...all)) / 2; });
  for (let i = 0; i < n; i++) { let on = 0; for (let k = 0; k < 4; k++) if (joint[i * 4 + k] === HEAD) on += weight[i * 4 + k]; for (let k = 0; k < 3; k++) felt[i * 3 + k] = top[k] + (spots[i * 3 + k] - top[k]) * (1 + on); }
  // Eyes have to shut, so nothing round them is thrown away in the closest level.
  const locked = hold.map((v, i) => kind[i] === 5 || Math.abs(lid[i]) > 4e-4 ? 1 : v);
  const cut = (faces, to, hold) => faces.length <= to * 3 ? faces : knife.simplifyWithAttributes(faces, felt, 3, traits, 6, [.5, .5, .5, 1, 1, 1], hold, Math.round(to) * 3, 1, ['Permissive', 'Prune'])[0];
  let skin = new Uint32Array(solid), strands = new Uint32Array(hair);
  const levels = LEVELS.map((most, l) => {
    const locks = hair.length / 3 * HAIR[l]; strands = cut(strands, locks, hold);
    skin = cut(skin, Math.max(most * .5, most - strands.length / 3), l ? hold : locked);
    return [skin, strands];
  });
  // One set of points for all levels, in the order they are first met: the coarser levels only skip some of them.
  const order = new Uint32Array(n).fill(0xffffffff), parts = []; let used = 0;
  for (const pair of [...levels].reverse()) {
    const part = Uint32Array.from([...pair[0], ...pair[1]]), old = part.slice(), [moved] = pen.reorderMesh(part, true, false), back = new Uint32Array(n);
    old.forEach(i => { back[moved[i]] = i; });
    parts.unshift(part.map(i => { const at = back[i]; if (order[at] === 0xffffffff) order[at] = used++; return order[at]; }));
  }
  // Clothes fill the top two thirds of the picture, the head and loose hair share the rest.
  const at = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    let [u, v] = [uv[i * 2], uv[i * 2 + 1]]; const edge = .003;
    [u, v] = [Math.min(1 - edge, Math.max(edge, u)), Math.min(1 - edge, Math.max(edge, v))];
    if (kind[i] === 0) v *= 2 / 3; else { v = 2 / 3 + v / 3; u = kind[i] !== 2 ? u * .625 : .625 + u * .375; }
    at.set([u, v], i * 2);
  }
  const page = Buffer.alloc(used * 24);
  const write = (page, to, spot, extra, facing, joints, weights, face, shut = 0) => {
    const o = to * 24; for (let k = 0; k < 3; k++) page.writeInt16LE(clamp(spot[k] / TALL * 32767, -32767, 32767), o + k * 2);
    page.writeInt16LE(extra, o + 6);
    for (let k = 0; k < 3; k++) page.writeInt8(clamp(facing[k] * 127, -127, 127), o + 8 + k);
    page.writeInt8(clamp(shut * 1e4, -127, 127), o + 11);
    for (let k = 0; k < 4; k++) page.writeUInt8(joints[k], o + 12 + k);
    const w = [0, 1, 2, 3].map(k => clamp(weights[k] * 255, 0, 255)); w[0] += 255 - w[0] - w[1] - w[2] - w[3];
    for (let k = 0; k < 4; k++) page.writeUInt8(w[k], o + 16 + k);
    for (let k = 0; k < 2; k++) page.writeUInt16LE(clamp(face[k] * 65535, 0, 65535), o + 20 + k * 2);
  };
  const four = (list, i, k) => list.slice(i * k, i * k + k);
  for (let i = 0; i < n; i++) if (order[i] < used) write(page, order[i], four(position, i, 3), part[i] * 5400 + clamp(open[i] * 5399, 0, 5399), four(normal, i, 3), four(joint, i, 4), four(weight, i, 4), four(at, i, 2), lid[i]);
  const kept = (page, many) => [...add(pen.encodeGltfBuffer(page, many, 24, 'ATTRIBUTES', 0)), many], drawn = part => [...add(pen.encodeIndexBuffer(bytes(part), part.length, 4)), part.length];
  const body = { sex, points: kept(page, used), levels: parts.map(drawn) }; bodies.push(body);
  const code = `${sex ? 'm' : 'f'}${String(people.filter((p, i) => p[1] === sex && i <= people.findIndex(q => q[0] === name)).length).padStart(2, '0')}`;
  fs.mkdirSync(path.join(out, 'people'), { recursive: true });
  // Alpha never falls below a half, or browsers would throw away the colour under it.
  const { data, info } = await sharp(path.join(from, `${name}.png`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  // Skin is told from cloth by its colour, which misses dark hands and is fooled by pink and sand. Hands always lie in the same two places.
  for (let y = 0; y < info.width; y++) for (let x = 0; x < info.width; x++) {
    const i = (y * info.width + x) * 4, side = Math.min(x, info.width - x) / info.width, down = y / info.width, hand = sex ? side < .255 && down > .84 : side < .2 && down < .29;
    if (hand && sex && data[i] + data[i + 1] + data[i + 2] > 60) data[i + 3] = 255;
    else if (!hand && ['f04', 'f05', 'm03', 'm08'].includes(code)) data[i + 3] = 0;
  }
  for (let i = 3; i < data.length; i += 4) data[i] = 128 + (data[i] >> 1);
  // One jacket came with a sports label on the chest.
  if (name === 'Male_Adult_17') for (let y = Math.round(info.height * .328); y < info.height * .347; y++) for (let x = Math.round(info.width * .515); x < info.width * .565; x++) {
    const i = (y * info.width + x) * 4; if (Math.min(data[i], data[i + 1], data[i + 2]) > 34) data.set([23, 23, 25], i);
  }
  const see = (u, v) => { const x = clamp(u * info.width - .5, 0, info.width - 1), y = clamp(v * info.height - .5, 0, info.height - 1), o = (y * info.width + x) * 4; return [data[o], data[o + 1], data[o + 2], (data[o + 3] - 128) * 2]; };
  const far = distant({ spots, normal, joint, weight, open, kind, part, at, index: [...index, ...inside] }, see, FAR, bodies.length - 1), whole = far.corners.length, turned = new Uint32Array(whole).fill(0xffffffff), small = Buffer.alloc(whole * 24); let seen = 0;
  const shapes = [...far.shapes].reverse().map(part => part.map(i => { if (turned[i] === 0xffffffff) turned[i] = seen++; return turned[i]; })).reverse();
  far.corners.forEach((c, i) => write(small, turned[i], c.spot, clamp(c.open * 5399, 0, 5399), c.normal, c.joint, c.weight, c.at));
  body.far = { points: kept(small, whole), levels: shapes.map(drawn) }; painted.push(...far.sides);
  count.push([used, ...levels.map(([a, b]) => (a.length + b.length) / 3), whole, ...far.shapes.map(part => part.length / 3)]);
  if (!quick) for (const [folder, wide, quality] of [['', 768, 80], ['s', 448, 76]]) {
    fs.mkdirSync(path.join(out, 'people', folder), { recursive: true });
    await sharp(data, { raw: info }).resize(wide, wide * 1.5, { kernel: 'lanczos3' }).webp({ quality, alphaQuality: 60, effort: 5, exact: true }).toFile(path.join(out, 'people', folder, `${code}.webp`));
  }
}
const sheet = { width: ACROSS * TILE[0], height: Math.ceil(painted.length / ACROSS) * TILE[1], channels: 4 }, all = Buffer.alloc(sheet.width * sheet.height * 4);
painted.forEach((side, i) => { for (let y = 0; y < TILE[1]; y++) side.copy(all, ((Math.floor(i / ACROSS) * TILE[1] + y) * sheet.width + i % ACROSS * TILE[0]) * 4, y * TILE[0] * 4, (y + 1) * TILE[0] * 4); });
await sharp(all, { raw: sheet }).webp({ quality: 80, alphaQuality: 60, effort: 6, exact: true }).toFile(path.join(out, 'people', 'far.webp'));
const head = Buffer.from(JSON.stringify({ joints, rows, tall: TALL, wide: WIDE, spans, moves, bodies })), lead = Buffer.alloc(4); lead.writeUInt32LE(head.length);
const pad = Buffer.alloc((4 - (head.length + 4) % 4) % 4), file = gzipSync(Buffer.concat([lead, head, pad, ...blocks]), { level: 9 });
fs.writeFileSync(path.join(out, 'people.bin.gz'), file);
console.log(`moves ${moves[1]}, all ${length}, zipped ${file.length}`); console.table(count);
