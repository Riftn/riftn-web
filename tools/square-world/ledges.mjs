/**
 * Finds every ledge of the town hall that looks up over a wall, for the snow that
 * hangs over it in winter. Run after world.bin.gz has changed:
 *
 *   node tools/square-world/ledges.mjs
 *
 * Writes public/square/ledges.bin.gz, 20 bytes a ledge: both ends (six int16, in
 * 1/400 m), which way the wall looks (two int8), and the light at both ends (six
 * uint8, square root of a quarter). src/pages/square/snow.ts reads it.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { MeshoptDecoder as reader } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const place = new URL('../../public/square/', import.meta.url);
await reader.ready;
const raw = gunzipSync(readFileSync(new URL('world.bin.gz', place))), file = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length);
const long = new DataView(file).getUint32(0, true), base = Math.ceil((long + 4) / 4) * 4;
const { stone } = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, long)));
const part = ([at, length]) => new Uint8Array(file, base + at, length);

const [at, length, count] = stone.points, [from, size, corners] = stone.index;
const out = new ArrayBuffer(count * 20), faces = new Uint32Array(corners);
reader.decodeVertexBuffer(new Uint8Array(out), count, 20, part([at, length]));
reader.decodeIndexBuffer(new Uint8Array(faces.buffer), corners, 4, part([from, size]));
const shorts = new Int16Array(out), bytes = new Uint8Array(out), signed = new Int8Array(out), SCALE = 65.534 / 32767;

const point = i => [shorts[i * 10] * SCALE, shorts[i * 10 + 1] * SCALE, shorts[i * 10 + 2] * SCALE - 15];
const corner = i => `${shorts[i * 10]},${shorts[i * 10 + 1]},${shorts[i * 10 + 2]}`;
const minus = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0), size_ = a => Math.hypot(...a);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = size_(a) || 1; return a.map(v => v / l); };
const add = (map, key, value) => { const had = map.get(key); if (had) had.push(value); else map.set(key, [value]); };

// Every edge with the faces on both sides of it, and a map of what looks up, in squares of half a metre.
const edges = new Map(), tops = new Map();
for (let f = 0; f < corners; f += 3) {
  const ids = [faces[f], faces[f + 1], faces[f + 2]], [a, b, c] = ids.map(point), n = unit(cross(minus(b, a), minus(c, a)));
  ids.forEach((p, i) => { const q = ids[(i + 1) % 3]; add(edges, [corner(p), corner(q)].sort().join('|'), { n, p: point(p), q: point(q), r: point(ids[(i + 2) % 3]) }); });
  if (n[1] < 0.3) continue;
  const xs = [a[0], b[0], c[0]], zs = [a[2], b[2], c[2]];
  for (let x = Math.floor(Math.min(...xs) * 2); x <= Math.floor(Math.max(...xs) * 2); x++) for (let z = Math.floor(Math.min(...zs) * 2); z <= Math.floor(Math.max(...zs) * 2); z++) add(tops, `${x},${z}`, [a, b, c]);
}
/** Whether something that looks up goes on there, at this height or a step above it. */
const goesOn = (x, y, z) => (tops.get(`${Math.floor(x * 2)},${Math.floor(z * 2)}`) ?? []).some(([a, b, c]) => {
  const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(d) < 1e-9) return false;
  const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
  if (u < -0.01 || v < -0.01 || u + v > 1.01) return false;
  const high = u * a[1] + v * b[1] + (1 - u - v) * c[1]; return high > y - 0.09 && high < y + 1.2;
});

// Stairs are walked on, so nothing below the top of them counts.
let ledges = [];
for (const sides of edges.values()) {
  const top = sides.find(({ n }) => n[1] > 0.5); if (!top) continue;
  const along = minus(top.q, top.p), middle = top.p.map((v, i) => (v + top.q[i]) / 2); if (size_(along) < 0.04 || middle[1] < 2.6) continue;
  const wall = sides.find(({ n }) => Math.abs(n[1]) < 0.45);
  if (wall) { if (wall.r[1] <= Math.max(top.p[1], top.q[1]) - 0.01 || middle[1] - (wall.p[1] + wall.q[1] + wall.r[1]) / 3 >= 0.01) ledges.push({ p: top.p, q: top.q, way: wall.n }); continue; }
  if (sides.length > 1 && sides.every(({ n }) => n[1] > 0.5)) continue;
  // The others hang over a slope, or only touch their wall without sharing corners. They count if nothing goes on beyond them.
  let way = unit([along[2], 0, -along[0]]); if (dot(way, [top.r[0] - middle[0], 0, top.r[2] - middle[2]]) > 0) way = way.map(v => -v);
  if (!goesOn(middle[0] + way[0] * 0.07, middle[1], middle[2] + way[2] * 0.07)) ledges.push({ p: top.p, q: top.q, way });
}

// Pieces of one straight ledge become one.
const spot = v => v.map(x => x.toFixed(2)).join(), same = (a, b) => dot(a, b) > 0.9995, reach = ({ p, q }) => size_(minus(q, p));
for (let again = true; again;) {
  again = false; const ends = new Map(), gone = new Set(); for (const ledge of ledges) { add(ends, spot(ledge.p), ledge); add(ends, spot(ledge.q), ledge); }
  for (const met of ends.values()) for (let i = 0; i < met.length; i++) for (let j = i + 1; j < met.length; j++) {
    const a = met[i], b = met[j]; if (a === b || gone.has(a) || gone.has(b) || !same(a.way, b.way)) continue;
    const ahead = unit(minus(a.q, a.p)); if (dot(ahead, minus(b.q, b.p)) < 0) [b.p, b.q] = [b.q, b.p];
    if (!same(ahead, unit(minus(b.q, b.p)))) continue;
    if (spot(a.q) === spot(b.p)) a.q = b.q; else if (spot(b.q) === spot(a.p)) a.p = b.p; else continue;
    gone.add(b); again = true;
  }
  ledges = ledges.filter(ledge => !gone.has(ledge));
}
// What is tiny is left out, except on the tower, which is round and made of short pieces.
ledges = ledges.filter(ledge => reach(ledge) > (ledge.p[1] > 15 ? 0.12 : 0.3));

// The light on a ledge is that of the stone close to it which looks the same way.
const cells = new Map(); for (let i = 0; i < count; i++) if (point(i)[1] > 2 && ![6, 9, 11].includes(bytes[i * 20 + 6])) add(cells, point(i).map(Math.floor).join(), i);
const lit = (end, way) => {
  const sum = [0, 0, 0], [x, y, z] = end.map(Math.floor); let all = 0;
  for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const i of cells.get([x + a, y + b, z + c].join()) ?? []) {
    const away = size_(minus(point(i), end)); if (away > 0.9) continue;
    const o = i * 20, share = (Math.max(0, signed[o + 8] / 127 * way[0] + signed[o + 10] / 127 * way[2]) + 0.05) / (0.1 + away), power = (bytes[o + 19] / 255) ** 2 * 8;
    for (let k = 0; k < 3; k++) sum[k] += bytes[o + 16 + k] / 255 * power * share; all += share;
  }
  return sum.map(v => v / (all || 1));
};
const packed = Buffer.alloc(ledges.length * 20);
ledges.forEach(({ p, q, way }, i) => {
  const o = i * 20; [...p, ...q].forEach((v, k) => packed.writeInt16LE(Math.round(v * 400), o + k * 2)); packed.writeInt8(Math.round(way[0] * 127), o + 12); packed.writeInt8(Math.round(way[2] * 127), o + 13);
  [...lit(p, way), ...lit(q, way)].forEach((v, k) => packed.writeUInt8(Math.min(255, Math.round(Math.sqrt(v / 4) * 255)), o + 14 + k));
});
const small = gzipSync(packed, { level: 9 }); writeFileSync(new URL('ledges.bin.gz', place), small);
console.log(`${ledges.length} ledges, ${Math.round(ledges.reduce((sum, ledge) => sum + reach(ledge), 0))} m, ${small.length} bytes`);
