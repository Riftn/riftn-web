/**
 * COVER: where things grow. One function of (x, z) that the grass, the soil
 * under it, the machines' eyes and the hint on your screen all read, so what
 * looks like a hiding place always is one.
 */
export const HALF = 46;
export const WALK = 0.14;

const fr = (v) => v - Math.floor(v);
const h2 = (x, y) => {
  let a = fr(x * 0.1031);
  let b = fr(y * 0.1031);
  let c = a;
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d;
  b += d;
  c += d;
  return fr((a + b) * c);
};
export function noise(x, y) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  let u = x - i;
  let v = y - j;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  const a = h2(i, j) + (h2(i + 1, j) - h2(i, j)) * u;
  const b = h2(i, j + 1) + (h2(i + 1, j + 1) - h2(i, j + 1)) * u;
  return a + (b - a) * v;
}
const step = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Stands of tall grass you can crouch in: [x, z, half width, half depth]. */
export const STANDS = [
  // the square: four crescents round the great tree
  [10.6, 5.6, 3.4, 3.0], [-10.4, -5.4, 3.4, 3.0], [-9.6, 7.2, 3.2, 3.2], [9.2, -8.4, 3.4, 3.0],
  [3.2, 12.8, 3.2, 2.4], [-3.4, -12.8, 3.2, 2.4], [15.2, 1.2, 2.2, 3.2], [-15.0, -1.0, 2.2, 3.2],
  // north and south street
  [-4.9, 20.4, 2.6, 4.4], [4.8, 26.6, 2.4, 3.6], [-3.6, 30.2, 3.0, 2.6], [3.4, 36.8, 3.2, 3.6], [-6.2, 39.6, 2.6, 3.2],
  [4.9, -20.4, 2.6, 4.4], [-4.9, -25.8, 2.4, 3.8], [4.4, -28.0, 2.6, 2.4], [-3.6, -36.0, 3.4, 3.4], [6.0, -39.4, 2.6, 3.2],
  // east and west street
  [21.6, -4.6, 4.2, 2.4], [28.4, -4.8, 3.4, 2.2], [34.4, 4.6, 3.6, 2.6], [40.4, -4.8, 3.4, 2.8], [25.0, 4.9, 2.6, 2.4],
  [-21.6, 4.6, 4.2, 2.4], [-28.6, 4.8, 3.6, 2.2], [-34.6, -4.6, 3.6, 2.6], [-40.4, 4.8, 3.4, 2.8], [-25.4, -5.4, 2.4, 2.0],
  // back lanes and the outer strip
  [42.8, 19.4, 2.3, 3.4], [42.8, 36.4, 2.3, 3.6], [36.0, 43.0, 3.6, 2.2], [22.6, 43.0, 3.6, 2.2],
  [-42.8, 19.4, 2.3, 3.4], [-42.8, 36.4, 2.3, 3.6], [-36.0, 43.0, 3.6, 2.2], [-22.6, 43.0, 3.6, 2.2],
  [42.8, -19.4, 2.3, 3.4], [42.8, -36.4, 2.3, 3.6], [36.0, -43.0, 3.6, 2.2], [22.6, -43.0, 3.6, 2.2],
  [-42.8, -19.4, 2.3, 3.4], [-42.8, -36.4, 2.3, 3.6], [-36.0, -43.0, 3.6, 2.2], [-22.6, -43.0, 3.6, 2.2],
  [32.0, 22.6, 3.0, 1.8], [-32.0, 22.6, 3.0, 1.8], [32.0, -22.6, 3.0, 1.8], [-32.0, -22.6, 3.0, 1.8],
];

/** Set by map.js, which knows the walls: true where nothing can grow. */
let blocked = () => false;
export const setBlocked = (fn) => {
  blocked = fn;
};

const out = { d: 0, h: 0, tall: 0 };
/** d how dense (0..1), h how high in metres, tall how good a hiding place. */
export function growth(x, z) {
  out.d = out.h = out.tall = 0;
  if (Math.abs(x) > HALF + 1 || Math.abs(z) > HALF + 1 || blocked(x, z)) return out;
  let tall = 0;
  const wob = (noise(x * 0.9 + 3, z * 0.9) - 0.5) * 0.7;
  for (const [cx, cz, rx, rz] of STANDS) {
    const dx = (x - cx) / rx;
    if (dx > 1.4 || dx < -1.4) continue;
    const dz = (z - cz) / rz;
    if (dz > 1.4 || dz < -1.4) continue;
    tall = Math.max(tall, step(1.18, 0.82, Math.sqrt(dx * dx + dz * dz) + wob));
  }
  const n = noise(x * 0.23 + 11, z * 0.23 + 5) * 0.65 + noise(x * 0.8, z * 0.8 + 31) * 0.35;
  // Trodden paths: the lines the machines walk, where grass never gets high.
  const path = step(0.03, 0.15, Math.abs(noise(x * 0.12 + 40, z * 0.12 + 7) - 0.5));
  const low = step(0.2, 0.52, n) * (0.3 + 0.7 * path);
  out.tall = tall;
  out.d = Math.max(tall, low * 0.9);
  out.h = 0.11 + 0.36 * low * n * 1.4 + tall * (0.72 + 0.32 * n);
  return out;
}

/** 0 in the open, 1 deep in a stand of tall grass. */
export const coverAt = (x, z) => step(0.35, 0.75, growth(x, z).tall);
