/**
 * Theme material for the phone menu sheet and the desktop sidebar on the
 * canvas themes: the glass starts clear and frosts over as the sheet opens.
 *
 * The material is painted once per open into an offscreen canvas, then each
 * frame only reveals part of it with an edge mask, so phones redraw two image
 * copies a frame instead of thousands of crystal strokes. Gradients stand in
 * for canvas `filter` blur, which Safari does not support.
 */

// Winter Drops uses the solid menu background without an animated layer.
export const MENU_FROST_THEMES = [
  'glass', 'cosmic', 'hazy', 'swarms', 'lavalamp', 'war', 'osaka', 'jungle', 'island', 'hacker', 'horror',
] as const;

export type FrostKind = 'winter' | 'hazy' | 'osaka' | 'jungle' | 'plain';
export type FrostEdge = 'sheet' | 'rail';
type RGB = [number, number, number];

export function frostKind(theme: string | undefined): FrostKind | null {
  if (!theme || !(MENU_FROST_THEMES as readonly string[]).includes(theme)) return null;
  return theme === 'hazy' || theme === 'osaka' || theme === 'jungle' ? theme : 'plain';
}

const ACCENT: Record<Exclude<FrostKind, 'plain'>, [RGB, RGB]> = {
  winter: [[170, 205, 240], [225, 240, 255]],
  hazy: [[163, 145, 252], [243, 155, 255]],
  osaka: [[255, 111, 177], [127, 227, 224]],
  jungle: [[120, 210, 140], [200, 240, 170]],
};

export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const smooth = (x: number) => { const v = clamp(x); return v * v * (3 - 2 * v); };
const rgba = (c: RGB, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

/** Reads `--tint-accent` (any CSS colour) as RGB by letting the browser resolve it. */
export function readAccent(el: Element): RGB {
  const raw = getComputedStyle(el).getPropertyValue('--tint-accent').trim();
  if (!raw) return [200, 210, 230];
  const probe = document.createElement('canvas').getContext('2d');
  if (!probe) return [200, 210, 230];
  probe.fillStyle = '#c8d2e6';
  probe.fillStyle = raw;
  const v = probe.fillStyle;
  if (v.startsWith('#') && v.length === 7) return [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)) as RGB;
  const m = v.match(/\d+(\.\d+)?/g);
  return m && m.length >= 3 ? [Number(m[0]), Number(m[1]), Number(m[2])] : [200, 210, 230];
}

function rng(seed: number) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

export interface FrostPainter {
  /** p = 0..1 how far the frost has formed, t = ms since open (drift). */
  frame(p: number, t: number): void;
  /** True when frames after the ramp still change (drifting fog). */
  readonly drifts: boolean;
}

/**
 * Builds the painter for one open. `w`/`h` are CSS pixels; `keepClear` is the
 * height at the bottom (the sheet's footer) that never gets material.
 */
export function makeFrostPainter(
  canvas: HTMLCanvasElement, kind: FrostKind, edge: FrostEdge, w: number, h: number, accent: RGB, keepClear = 0,
): FrostPainter | null {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(w * dpr));
  canvas.height = Math.max(1, Math.round(h * dpr));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const [A, A2] = kind === 'plain' ? [accent, accent] : ACCENT[kind];
  const rnd = rng(23);
  const rail = edge === 'rail';

  const off = document.createElement('canvas');
  off.width = canvas.width; off.height = canvas.height;
  const o = off.getContext('2d');
  const mask = document.createElement('canvas');
  mask.width = canvas.width; mask.height = canvas.height;
  const m = mask.getContext('2d');
  if (!o || !m) return null;
  o.setTransform(dpr, 0, 0, dpr, 0, 0);
  m.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  // Distance from the frosting edges, 0 at the edge, ~1 in the middle.
  const edgeDist = (x: number, y: number) => rail
    ? Math.min((w - x) / w, ((h - y) / h) * 3)
    : Math.min((h - keepClear - y) / h, x / (w * 0.5), (w - x) / (w * 0.5));

  const glow = (c: CanvasRenderingContext2D, x: number, y: number, r: number, col: RGB, a: number) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0));
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  };

  // ---- Paint the finished material once. ----
  const blobs = kind === 'hazy' ? [...Array(9)].map(() => [rnd() * w, rnd() * h, 70 + rnd() * 130, rnd() * 6.28, rnd()]) : [];
  if (kind === 'winter' || kind === 'plain') {
    const tone: RGB = kind === 'winter' ? [225, 238, 255] : A;
    const hz = rail ? o.createLinearGradient(w, 0, 0, 0) : o.createLinearGradient(0, h - keepClear, 0, 0);
    hz.addColorStop(0, rgba(tone, kind === 'winter' ? 0.2 : 0.16));
    hz.addColorStop(0.45, rgba(tone, 0.05)); hz.addColorStop(1, rgba(tone, 0.02));
    o.fillStyle = hz; o.fillRect(0, 0, w, h);
    // Soft bloom hugging the edges.
    const bloom: RGB = kind === 'winter' ? [230, 242, 255] : A2;
    const bl = (x0: number, y0: number, x1: number, y1: number, a: number) => {
      const g = o.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, rgba(bloom, a)); g.addColorStop(1, rgba(bloom, 0));
      o.fillStyle = g; o.fillRect(0, 0, w, h);
    };
    if (rail) bl(w, 0, w - 40, 0, 0.18);
    else { bl(0, 0, 34, 0, 0.16); bl(w, 0, w - 34, 0, 0.16); bl(0, h - keepClear, 0, h - keepClear - 70, 0.14); }
  }
  if (kind === 'winter') {
    // Ice crystals: 60-degree branching dendrites from the edges.
    o.lineCap = 'round';
    const seg: number[][] = [];
    const grow = (x: number, y: number, ang: number, len: number, depth: number) => {
      if (depth > 4 || len < 2.5) return;
      const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
      seg.push([x, y, x2, y2, depth]);
      const n = 3 + Math.floor(rnd() * 3);
      for (let i = 0; i < n; i++) {
        const f = (i + 1) / (n + 1), bx = x + (x2 - x) * f, by = y + (y2 - y) * f;
        grow(bx, by, ang - 1.047, len * (0.3 + rnd() * 0.15), depth + 1);
        grow(bx, by, ang + 1.047, len * (0.3 + rnd() * 0.15), depth + 1);
      }
      grow(x2, y2, ang + (rnd() - 0.5) * 0.35, len * 0.8, depth + 1);
    };
    const bottom = h - keepClear;
    const seeds = rail ? 60 : 90;
    for (let i = 0; i < seeds; i++) {
      const r = rnd();
      if (rail) {
        if (r < 0.75) grow(w, rnd() * h, Math.PI + (rnd() - 0.5) * 1.2, 16 + rnd() * 34, 0);
        else grow(rnd() * w, h, -Math.PI / 2 + (rnd() - 0.5) * 1.2, 16 + rnd() * 34, 0);
      } else if (r < 0.4) grow(rnd() * w, bottom, -Math.PI / 2 + (rnd() - 0.5) * 1.3, 14 + rnd() * 28, 0);
      else if (r < 0.7) grow(0, h * (0.2 + rnd() * 0.8), (rnd() - 0.5) * 1.3, 16 + rnd() * 34, 0);
      else grow(w, h * (0.2 + rnd() * 0.8), Math.PI + (rnd() - 0.5) * 1.3, 16 + rnd() * 34, 0);
    }
    for (const [x, y, x2, y2, d] of seg) {
      o.strokeStyle = `rgba(236,246,255,${0.34 - d * 0.05})`;
      o.lineWidth = Math.max(0.45, 1.1 - d * 0.2);
      o.beginPath(); o.moveTo(x, y); o.lineTo(x2, y2); o.stroke();
    }
  }
  if (kind === 'winter' || kind === 'plain') {
    // Fine grain, only near the edges so labels stay clean.
    o.fillStyle = kind === 'winter' ? '#eaf4ff' : rgba(A2, 1);
    const n = rail ? 1400 : 2600;
    for (let i = 0; i < n; i++) {
      const x = rnd() * w, y = rnd() * h, s = rnd() * 1.2 + 0.3, a = rnd();
      const e = edgeDist(x, y);
      if (e > 0.4) continue;
      o.globalAlpha = (1 - e / 0.4) * (0.1 + a * 0.22);
      o.fillRect(x, y, s, s);
    }
    o.globalAlpha = 1;
  }
  if (kind === 'osaka') {
    const g = o.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,0.04)'); g.addColorStop(1, 'rgba(255,255,255,0.12)');
    o.fillStyle = g; o.fillRect(0, 0, w, h);
    glow(o, 0, h, w * 0.9, A, 0.35);
    glow(o, w, h, w * 0.9, A2, 0.35);
    for (let i = 0; i < (rail ? 70 : 120); i++) {
      const x = rnd() * w, y = rnd() * h, s = 1 + rnd() * 3.5;
      if (edgeDist(x, y) > 0.55) continue;
      o.globalAlpha = 0.55;
      o.fillStyle = 'rgba(255,255,255,.25)'; o.beginPath(); o.arc(x, y, s, 0, 6.28); o.fill();
      o.fillStyle = 'rgba(255,255,255,.9)'; o.beginPath(); o.arc(x - s * 0.35, y - s * 0.35, s * 0.28, 0, 6.28); o.fill();
    }
    o.globalAlpha = 1;
  }
  if (kind === 'jungle') {
    const g = o.createLinearGradient(0, h - keepClear, 0, (h - keepClear) * 0.2);
    g.addColorStop(0, 'rgba(215,245,220,0.24)'); g.addColorStop(1, 'rgba(215,245,220,0)');
    o.fillStyle = g; o.fillRect(0, 0, w, h);
    // Soft leaf shadows along the top.
    for (let i = 0; i < 6; i++) {
      const x = i < 3 ? -20 + rnd() * 60 : w - 40 + rnd() * 60, y = -10 + rnd() * 120, s = 40 + rnd() * 50, a = rnd() * 6.28;
      o.save(); o.translate(x, y); o.rotate(a); o.scale(1, 0.38);
      const lg = o.createRadialGradient(0, 0, 0, 0, 0, s * 1.2);
      lg.addColorStop(0, 'rgba(0,0,0,0.34)'); lg.addColorStop(0.7, 'rgba(0,0,0,0.18)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
      o.fillStyle = lg; o.fillRect(-s * 1.2, -s * 1.2, s * 2.4, s * 2.4);
      o.restore();
    }
    for (let i = 0; i < (rail ? 40 : 70); i++) {
      const x = rnd() * w, y = rnd() * h, s = 0.8 + rnd() * 2.8;
      if (edgeDist(x, y) > 0.5) continue;
      o.fillStyle = 'rgba(230,255,235,.3)'; o.beginPath(); o.arc(x, y, s, 0, 6.28); o.fill();
    }
  }

  // Keep the footer clear: fade material out above it.
  if (keepClear > 0) {
    o.save();
    o.globalCompositeOperation = 'destination-out';
    const g = o.createLinearGradient(0, h - keepClear - 36, 0, h - keepClear);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
    o.fillStyle = g; o.fillRect(0, h - keepClear - 36, w, 36);
    o.fillStyle = '#000'; o.fillRect(0, h - keepClear, w, keepClear);
    o.restore();
  }

  const fog = (p: number, t: number) => {
    // Fog moves, so it is cheap gradients redrawn per frame.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const [x, y, r, ph, k] of blobs) {
      const dx = Math.sin(t / 2400 + ph) * 30, dy = Math.cos(t / 3100 + ph) * 20;
      glow(ctx, x + dx, y + dy, r * (0.6 + 0.4 * p), k < 0.5 ? A : A2, 0.3 * p);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  };

  return {
    drifts: kind === 'hazy',
    frame(p, t) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (kind === 'hazy') { fog(p, t); return; }
      if (p >= 1) { ctx.drawImage(off, 0, 0); return; }
      if (p <= 0) return;
      // Reveal from the edges inward: union of edge gradients.
      m.setTransform(1, 0, 0, 1, 0, 0);
      m.clearRect(0, 0, mask.width, mask.height);
      m.setTransform(dpr, 0, 0, dpr, 0, 0);
      const band = (x0: number, y0: number, x1: number, y1: number, reach: number) => {
        const g = m.createLinearGradient(x0, y0, x0 + (x1 - x0) * reach, y0 + (y1 - y0) * reach);
        g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.7, 'rgba(0,0,0,0.6)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        m.fillStyle = g; m.fillRect(0, 0, w, h);
      };
      const k = Math.max(0.001, p * 1.15);
      if (rail) band(w, 0, 0, 0, k);
      else { band(0, h, 0, 0, k); band(0, 0, w * 0.5, 0, k); band(w, 0, w * 0.5, 0, k); }
      m.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(off, 0, 0);
      ctx.globalCompositeOperation = 'destination-in';
      ctx.drawImage(mask, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
    },
  };
}
