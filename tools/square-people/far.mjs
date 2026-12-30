// People further off get a body of their own: one clean skin wrapped round the clothes, the hair and all, painted from the front and from the back.
// Cutting the full body down that far would leave it on stilts, because most of its corners are held by seams.
import { MeshoptSimplifier as knife } from 'meshoptimizer';

export const TILE = [192, 256], ACROSS = 8;
const FINE = 220, PAD = 7, OVER = 3;

/** One body: `spots`, `normal`, `joint`, `weight` and `open` by corner, `at` = where a corner lies in the picture (0 to 1), `see` = the picture. Returns its corners, its two shapes and its two painted sides. */
export function distant({ spots, normal, joint, weight, open, kind, part, at, index }, see, most, place) {
  // Hair is drawn on loose strips. Only the filled part of them counts.
  const faces = [];
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i], index[i + 1], index[i + 2]];
    if (kind[a] === 2 && see((at[a * 2] + at[b * 2] + at[c * 2]) / 3, (at[a * 2 + 1] + at[b * 2 + 1] + at[c * 2 + 1]) / 3)[3] < 128) continue;
    faces.push(a, b, c);
  }
  const soup = knife.remesh(Uint32Array.from(faces), spots, 3, FINE), known = new Map(), skin = [], points = [];
  for (let i = 0; i < soup.length; i += 3) {
    const key = `${Math.round(soup[i] * 2e4)},${Math.round(soup[i + 1] * 2e4)},${Math.round(soup[i + 2] * 2e4)}`;
    if (!known.has(key)) { known.set(key, points.length / 3); points.push(soup[i], soup[i + 1], soup[i + 2]); }
    skin.push(known.get(key));
  }
  let wrap = []; for (let i = 0; i < skin.length; i += 3) if (skin[i] !== skin[i + 1] && skin[i + 1] !== skin[i + 2] && skin[i] !== skin[i + 2]) wrap.push(skin[i], skin[i + 1], skin[i + 2]);
  const many = points.length / 3; let shape = Float32Array.from(points);
  // Rub out the steps the wrapping leaves, without letting it shrink.
  const beside = Array.from({ length: many }, () => new Set());
  for (let i = 0; i < wrap.length; i += 3) for (let k = 0; k < 3; k++) { beside[wrap[i + k]].add(wrap[i + (k + 1) % 3]); beside[wrap[i + (k + 1) % 3]].add(wrap[i + k]); }
  for (let pass = 0; pass < 8; pass++) {
    const next = shape.slice(), much = pass % 2 ? -.52 : .5;
    beside.forEach((set, i) => { if (!set.size) return; for (let k = 0; k < 3; k++) { let sum = 0; for (const j of set) sum += shape[j * 3 + k]; next[i * 3 + k] += (sum / set.size - shape[i * 3 + k]) * much; } });
    shape = next;
  }
  const out = new Float32Array(many * 3);
  for (let i = 0; i < wrap.length; i += 3) {
    const [a, b, c] = [wrap[i] * 3, wrap[i + 1] * 3, wrap[i + 2] * 3], u = [0, 1, 2].map(k => shape[b + k] - shape[a + k]), v = [0, 1, 2].map(k => shape[c + k] - shape[a + k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const o of [a, b, c]) for (let k = 0; k < 3; k++) out[o + k] += n[k];
  }
  for (let i = 0; i < many; i++) { const long = Math.hypot(out[i * 3], out[i * 3 + 1], out[i * 3 + 2]) || 1; for (let k = 0; k < 3; k++) out[i * 3 + k] /= long; }

  const levels = []; let rest = Uint32Array.from(wrap);
  for (const to of most) { rest = knife.simplifyWithAttributes(rest, shape, 3, out, 3, [.25, .25, .25], null, to * 3, 1, ['Prune', 'RegularizeLight'])[0]; levels.push(rest); }

  // Paint both sides, looking straight at the body, with room round the edge.
  const low = [9, 9], high = [-9, -9]; for (let i = 0; i < many; i++) for (let k = 0; k < 2; k++) { low[k] = Math.min(low[k], shape[i * 3 + k]); high[k] = Math.max(high[k], shape[i * 3 + k]); }
  const spread = [0, 1].map(k => (TILE[k] - PAD * 2) / (high[k] - low[k])), [w, h] = TILE.map(size => size * OVER);
  const sides = [1, -1].map(way => {
    const paint = new Float32Array(w * h * 4), deep = new Float32Array(w * h).fill(-9);
    for (let i = 0; i < faces.length; i += 3) {
      const three = faces.slice(i, i + 3), p = three.map(j => [((spots[j * 3] - low[0]) * spread[0] + PAD) * OVER, ((high[1] - spots[j * 3 + 1]) * spread[1] + PAD) * OVER, spots[j * 3 + 2] * way]);
      const area = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1]); if (Math.abs(area) < 1e-6) continue;
      for (let y = Math.max(0, Math.floor(Math.min(...p.map(q => q[1])))); y <= Math.min(h - 1, Math.max(...p.map(q => q[1]))); y++) for (let x = Math.max(0, Math.floor(Math.min(...p.map(q => q[0])))); x <= Math.min(w - 1, Math.max(...p.map(q => q[0]))); x++) {
        const [X, Y] = [x + .5, y + .5], b = ((X - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (Y - p[0][1])) / area, c = ((p[1][0] - p[0][0]) * (Y - p[0][1]) - (X - p[0][0]) * (p[1][1] - p[0][1])) / area, a = 1 - b - c;
        if (a < 0 || b < 0 || c < 0) continue;
        const z = a * p[0][2] + b * p[1][2] + c * p[2][2], o = y * w + x; if (z <= deep[o]) continue;
        const [i0, i1, i2] = three, dot = see(a * at[i0 * 2] + b * at[i1 * 2] + c * at[i2 * 2], a * at[i0 * 2 + 1] + b * at[i1 * 2 + 1] + c * at[i2 * 2 + 1]);
        if (kind[i0] === 2 && dot[3] < 128) continue;
        deep[o] = z; for (let k = 0; k < 3; k++) paint[o * 4 + k] = (dot[k] / 255) ** 2.2;
        // Faces and hair are never dyed, and trousers not like the rest: 1 is skin, a half a top, nought trousers and shoes.
        paint[o * 4 + 3] = kind[i0] === 0 ? .5 + (part[i0] ? dot[3] / 255 - .5 : dot[3] / 510) : 1;
      }
    }
    // Down to size, then colour runs out over the edge so that nothing behind the body ever shows.
    let tile = new Float32Array(TILE[0] * TILE[1] * 5);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * w + x; if (deep[o] < -8) continue; const t = (Math.floor(y / OVER) * TILE[0] + Math.floor(x / OVER)) * 5; for (let k = 0; k < 4; k++) tile[t + k] += paint[o * 4 + k]; tile[t + 4]++; }
    for (let i = 0; i < tile.length; i += 5) if (tile[i + 4]) { for (let k = 0; k < 4; k++) tile[i + k] /= tile[i + 4]; tile[i + 4] = 1; }
    for (let left = true, turn = 0; left && turn < 300; turn++) {
      left = false; const next = tile.slice();
      for (let y = 0; y < TILE[1]; y++) for (let x = 0; x < TILE[0]; x++) {
        const o = (y * TILE[0] + x) * 5; if (tile[o + 4]) continue; left = true; let sum = 0; const mix = [0, 0, 0, 0];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const [X, Y] = [x + dx, y + dy]; if (X < 0 || Y < 0 || X >= TILE[0] || Y >= TILE[1]) continue; const q = (Y * TILE[0] + X) * 5; if (tile[q + 4]) { sum++; for (let k = 0; k < 4; k++) mix[k] += tile[q + k]; } }
        if (sum) { for (let k = 0; k < 4; k++) next[o + k] = mix[k] / sum; next[o + 4] = 1; }
      }
      tile = next;
    }
    const done = Buffer.alloc(TILE[0] * TILE[1] * 4);
    for (let i = 0; i < TILE[0] * TILE[1]; i++) { for (let k = 0; k < 3; k++) done[i * 4 + k] = Math.round(tile[i * 5 + k] ** (1 / 2.2) * 255); done[i * 4 + 3] = 128 + Math.round(tile[i * 5 + 3] * 127); }
    return done;
  });

  // Each face takes the side it looks towards, so the corners along the rim are there twice.
  const corners = [], had = new Map(), full = [ACROSS * TILE[0], Math.ceil(48 / ACROSS) * TILE[1]];
  const shapes = levels.map(level => Uint32Array.from(level, (corner, i) => {
    const three = level.slice(i - i % 3, i - i % 3 + 3), [a, b, c] = [...three].map(j => [shape[j * 3], shape[j * 3 + 1]]), back = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]) < 0 ? 1 : 0;
    const key = corner * 2 + back; if (had.has(key)) return had.get(key);
    const near = [], spot = [shape[corner * 3], shape[corner * 3 + 1], shape[corner * 3 + 2]];
    for (let j = 0; j < spots.length / 3; j++) { const d = (spots[j * 3] - spot[0]) ** 2 + (spots[j * 3 + 1] - spot[1]) ** 2 + (spots[j * 3 + 2] - spot[2]) ** 2; if (near.length < 5 || d < near[4][0]) { near.push([d, j]); near.sort((x, y) => x[0] - y[0]); near.length = Math.min(near.length, 5); } }
    const held = new Map(); let lit = 0, all = 0;
    for (const [d, j] of near) { const much = 1 / (d + 1e-5); all += much; lit += open[j] * much; for (let k = 0; k < 4; k++) if (weight[j * 4 + k]) held.set(joint[j * 4 + k], (held.get(joint[j * 4 + k]) ?? 0) + weight[j * 4 + k] * much); }
    const two = [...held].sort((x, y) => y[1] - x[1]).slice(0, 2), sum = two.reduce((s, [, m]) => s + m, 0), tile = place * 2 + back;
    corners.push({
      spot, normal: [0, 1, 2].map(k => out[corner * 3 + k]), open: lit / all, joint: [0, 1, 2, 3].map(k => two[k]?.[0] ?? 0), weight: [0, 1, 2, 3].map(k => (two[k]?.[1] ?? 0) / sum),
      at: [(tile % ACROSS * TILE[0] + PAD + (spot[0] - low[0]) * spread[0]) / full[0], (Math.floor(tile / ACROSS) * TILE[1] + PAD + (high[1] - spot[1]) * spread[1]) / full[1]],
    });
    had.set(key, corners.length - 1); return corners.length - 1;
  }));
  return { corners, shapes, sides };
}
