/** Shapes for the signs: lettering as outlines, joined, cut and widened. Centimetres, y down, 0 is the foot of the sign. */
import opentype from 'opentype.js';
import Clipper from 'clipper-lib';
import { readFileSync } from 'node:fs';

const C = Clipper, K = 100, fonts = {};
const font = (name) => fonts[name] ??= opentype.parse(new Uint8Array(readFileSync(new URL(`./ttf/${name}.ttf`, import.meta.url))).buffer);
const up = (rings) => rings.map((ring) => ring.map(([x, y]) => ({ X: Math.round(x * K), Y: Math.round(y * K) })));
const down = (paths) => paths.map((path) => path.map(({ X, Y }) => [X / K, Y / K]));
const mix = (kind) => (a, ...rest) => {
  const c = new C.Clipper(), out = new C.Paths();
  c.AddPaths(up(a), C.PolyType.ptSubject, true);
  for (const b of rest) if (b.length) c.AddPaths(up(b), C.PolyType.ptClip, true);
  c.Execute(kind, out, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
  return down(C.Clipper.CleanPolygons(out, 8)).filter((ring) => ring.length > 2);
};
export const join = (...all) => mix(C.ClipType.ctUnion)(all.flat());
export const cut = mix(C.ClipType.ctDifference), meet = mix(C.ClipType.ctIntersection);
export const grow = (rings, by, sharp = false) => {
  const c = new C.ClipperOffset(sharp ? 3 : 2, 0.12 * K), out = new C.Paths();
  c.AddPaths(up(join(rings)), sharp ? C.JoinType.jtMiter : C.JoinType.jtRound, C.EndType.etClosedPolygon);
  c.Execute(out, by * K);
  return down(C.Clipper.CleanPolygons(out, 8)).filter((ring) => ring.length > 2);
};
/** A tube along the edge of a shape. */
export const tube = (rings, wide = 3) => cut(grow(rings, wide / 2), grow(rings, -wide / 2));
/** A line of a certain thickness through points. */
export const line = (points, wide = 3, { closed = false, square = false } = {}) => {
  const c = new C.ClipperOffset(3, 0.12 * K), out = new C.Paths();
  c.AddPaths(up([points]), square ? C.JoinType.jtMiter : C.JoinType.jtRound, closed ? C.EndType.etClosedLine : square ? C.EndType.etOpenButt : C.EndType.etOpenRound);
  c.Execute(out, wide / 2 * K);
  return down(out);
};
export const map = (rings, f) => rings.map((ring) => ring.map(([x, y]) => f(x, y)));
export const move = (rings, dx, dy) => map(rings, (x, y) => [x + dx, y + dy]);
export const turn = (rings, degrees, ox = 0, oy = 0) => { const a = degrees * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return map(rings, (x, y) => [ox + (x - ox) * c - (y - oy) * s, oy + (x - ox) * s + (y - oy) * c]); };
export const scale = (rings, sx, sy = sx, ox = 0, oy = 0) => { const out = map(rings, (x, y) => [ox + (x - ox) * sx, oy + (y - oy) * sy]); return sx * sy < 0 ? out.map((ring) => ring.reverse()) : out; };
export const slant = (rings, by) => map(rings, (x, y) => [x - y * by, y]);
export const box = (rings) => { const all = rings.flat(), xs = all.map(([x]) => x), ys = all.map(([, y]) => y); const l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys); return { l, r, t, b, w: r - l, h: b - t, x: (l + r) / 2, y: (t + b) / 2 }; };
export const mid = (rings, x = 0) => move(rings, x - box(rings).x, 0);
export const rect = (x, y, w, h, r = 0) => r ? grow([[[x + r, y + r], [x + w - r, y + r], [x + w - r, y + h - r], [x + r, y + h - r]]], r) : [[[x, y], [x + w, y], [x + w, y + h], [x, y + h]]];
export const disc = (x, y, r, ry = r, n = Math.max(12, Math.min(40, Math.round(r * 0.9)))) => [Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * 2 * Math.PI) * r, y + Math.sin(i / n * 2 * Math.PI) * ry])];
export const star = (x, y, r, inner, n = 5, spin = -90) => [Array.from({ length: n * 2 }, (_, i) => { const a = (spin + i * 180 / n) * Math.PI / 180, l = i % 2 ? inner : r; return [x + Math.cos(a) * l, y + Math.sin(a) * l]; })];
export const curve = (from, ...bits) => { const out = [from]; for (const [a, b, c] of bits) { const [x0, y0] = out.at(-1); for (let i = 1; i <= 14; i++) { const t = i / 14, u = 1 - t; out.push([0, 1].map((k) => u ** 3 * [x0, y0][k] + 3 * u * u * t * a[k] + 3 * u * t * t * b[k] + t ** 3 * c[k])); } } return out; };

/** Lettering, letter by letter: `size` is the height of a capital. */
export const letters = (face, words, size, { track = 0, x = 0, y = 0 } = {}) => {
  const f = font(face), H = f.charToGlyph('H').getBoundingBox(), k = size / (H.y2 - H.y1), out = [];
  let at = 0;
  const glyphs = f.stringToGlyphs(words);
  glyphs.forEach((glyph, i) => {
    const rings = [];
    let ring = null, last = [0, 0];
    const n = Math.max(3, Math.min(9, Math.round(size / 12)));
    for (const c of glyph.getPath(at, 0, k * f.unitsPerEm).commands) {
      if (c.type === 'M') { ring = [[c.x, c.y]]; rings.push(ring); }
      else if (c.type === 'L') ring.push([c.x, c.y]);
      else if (c.type === 'Q') for (let j = 1; j <= n; j++) { const t = j / n, u = 1 - t; ring.push([u * u * last[0] + 2 * u * t * c.x1 + t * t * c.x, u * u * last[1] + 2 * u * t * c.y1 + t * t * c.y]); }
      else if (c.type === 'C') for (let j = 1; j <= n; j++) { const t = j / n, u = 1 - t; ring.push([0, 1].map((q) => u ** 3 * last[q] + 3 * u * u * t * [c.x1, c.y1][q] + 3 * u * t * t * [c.x2, c.y2][q] + t ** 3 * [c.x, c.y][q])); }
      if (c.type !== 'Z') last = [c.x, c.y];
    }
    if (rings.length) out.push(move(join(rings), x, y));
    at += glyph.advanceWidth * k + track + (glyphs[i + 1] ? f.getKerningValue(glyph, glyphs[i + 1]) * k : 0);
  });
  return out;
};
export const word = (...args) => letters(...args).flat();
/** Lamps along a line, evenly. */
export const along = (ring, gap, closed = true) => {
  const line = closed ? [...ring, ring[0]] : ring, long = line.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - line[i][0], y - line[i][1]), 0);
  const n = Math.round(long / gap), out = [];
  let i = 0, gone = 0;
  for (let k = 0; k < n + (closed ? 0 : 1); k++) {
    const want = k / n * long;
    for (;;) { const d = Math.hypot(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]); if (gone + d >= want - 1e-6 || i === line.length - 2) { const t = d ? (want - gone) / d : 0; out.push([line[i][0] + (line[i + 1][0] - line[i][0]) * t, line[i][1] + (line[i + 1][1] - line[i][1]) * t]); break; } gone += d; i++; }
  }
  return out;
};

/** One sign, back to front. */
export class Sign {
  parts = [];
  /** Dark metal, or painted if it has a colour. */
  metal(rings, { z = 0, deep = 12, top = '#23262f', foot = '#12141a' } = {}) { return this.#add(rings, { z, deep, top, foot, lamp: 0 }); }
  /** Lit from inside. `stir`: 0 steady, 1 a tube that now and then stutters, 2 lamps that chase, 3 breathes. */
  lit(rings, { z = 12, deep = 9, top = '#fff', foot = top, stir = 0, beat = 0, lamp = 1 } = {}) { return this.#add(rings, { z, deep, top, foot, lamp, stir, beat }); }
  lamps(points, { z = 14, size = 3.4, colour = '#ffe2a0', of = 3 } = {}) { points.forEach(([x, y], i) => this.lit(disc(x, y, size, size, 8), { z, deep: 4, top: colour, stir: 2, beat: (i % of) / of })); return this; }
  /** A finished logo on the front of the last part, never stretched. */
  picture(href, x, y, w, h) { this.front = { href, x, y, w, h }; return this; }
  #add(rings, look) { if (rings.length) this.parts.push({ rings: join(rings), ...look }); return this; }
  svg(id) {
    const all = box(this.parts.flatMap((part) => part.rings)), dx = -all.x, dy = -all.b, n = (v) => +v.toFixed(1);
    const paths = this.parts.map(({ rings, z, deep, top, foot, lamp, stir = 0, beat = 0 }, i) => {
      const d = rings.map((ring) => `M${ring.map(([x, y]) => `${n(x + dx)} ${n(y + dy)}`).join('L')}Z`).join('');
      const fill = top === foot ? top : `url(#${id}-${top.slice(1)}-${foot.slice(1)})`;
      return `<path d="${d}" fill="${fill}" data-look="${[top, foot, n(z), n(deep), lamp, stir, n(beat)].join(' ')}"/>`;
    });
    const { href, x, y, w, h } = this.front ?? {}, front = href ? `<image x="${n(x + dx)}" y="${n(y + dy)}" width="${n(w)}" height="${n(h)}" href="${href}"/>` : '';
    const fades = [...new Map(this.parts.filter(({ top, foot }) => top !== foot).map(({ top, foot }) => [`${id}-${top.slice(1)}-${foot.slice(1)}`, [top, foot]]))].map(([key, [top, foot]]) => `<linearGradient id="${key}" x2="0" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${foot}"/></linearGradient>`);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(-all.w / 2)} ${n(-all.h)} ${n(all.w)} ${n(all.h)}">${fades.length ? `<defs>${fades.join('')}</defs>` : ''}${paths.join('')}${front}</svg>\n`;
  }
}
