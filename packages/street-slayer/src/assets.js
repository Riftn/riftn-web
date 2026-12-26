/**
 * Loads the delivered art (via atlas.json) and draws frames from it.
 *
 * Sprites are pixel art, so everything is point-sampled. A white silhouette of
 * a frame (the hit flash) is cut once and cached, never recomputed per draw.
 */
import { anim, setAnims } from './anim.js';

export const ART = {
  atlas: null,
  sheets: [],
  wordmark: null,
};

/** Roles drawn in play. The title/game-over sheets (2.4 MB of animated logo) are not loaded at all. */
const ROLES = ['fighter', 'enemy', 'impact', 'arrow', 'face', 'portrait', 'scenery', 'plates', 'shop', 'shot', 'wave', 'blood', 'ice', 'buttons', 'pickup'];

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function loadArt(onProgress) {
  const res = await fetch('atlas.json');
  const atlas = await res.json();
  ART.atlas = atlas;
  setAnims(atlas.anims);
  const needed = new Set();
  for (const role of ROLES) {
    for (const a of Object.values(atlas.anims[role] || {})) for (const f of a.f) needed.add(f[0]);
  }
  const list = [...needed];
  let done = 0;
  const total = list.length + 1;
  ART.sheets = new Array(atlas.sheets.length).fill(null);
  await Promise.all([
    ...list.map(async (i) => {
      ART.sheets[i] = await loadImage(atlas.sheets[i]);
      onProgress?.(++done / total);
    }),
    loadImage('dehub-loader-wordmark.png').then((img) => {
      ART.wordmark = img;
      onProgress?.(++done / total);
    }),
  ]);
}

const flashCache = new Map();

function silhouette(img, sx, sy, w, h, color) {
  const key = `${img.src}|${sx}|${sy}|${w}|${h}|${color}`;
  let c = flashCache.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.drawImage(img, sx, sy, w, h, 0, 0, w, h);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, w, h);
  if (flashCache.size > 600) flashCache.clear();
  flashCache.set(key, c);
  return c;
}

/**
 * Draw one frame with its hotspot at (x, y). `flip` mirrors around the hotspot.
 * opts: { scale, alpha, flash (0..1 white over), tint (css colour silhouette), sy (vertical squash) }
 */
export function drawFrame(ctx, role, name, frame, x, y, flip, opts = {}) {
  const a = anim(role, name);
  if (!a) return null;
  const f = a.f[Math.max(0, Math.min(a.f.length - 1, frame | 0))];
  const img = ART.sheets[f[0]];
  if (!img) return null;
  const [, sx, sy, w, h, hx, hy] = f;
  const scale = opts.scale ?? 1;
  const sxScale = scale * (opts.sx ?? 1);
  const syScale = scale * (opts.sy ?? 1);
  ctx.save();
  if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
  ctx.translate(x, y);
  ctx.scale(flip ? -sxScale : sxScale, syScale);
  const dx = -hx * w;
  const dy = -hy * h;
  ctx.drawImage(img, sx, sy, w, h, dx, dy, w, h);
  if (opts.flash > 0) {
    ctx.globalAlpha *= Math.min(1, opts.flash);
    ctx.drawImage(silhouette(img, sx, sy, w, h, '#ffffff'), dx, dy);
  }
  if (opts.tint) {
    ctx.globalAlpha *= opts.tintAlpha ?? 0.5;
    ctx.drawImage(silhouette(img, sx, sy, w, h, opts.tint), dx, dy);
  }
  ctx.restore();
  return { w: w * scale, h: h * scale, top: y - hy * h * scale };
}

/** Frame size, for layout (portraits, buttons). */
export function frameSize(role, name, frame = 0) {
  const a = anim(role, name);
  const f = a?.f[frame];
  return f ? { w: f[3], h: f[4] } : { w: 0, h: 0 };
}

/** Draw a frame stretched into a box, for UI (portraits, faces, buttons). */
export function drawFrameBox(ctx, role, name, frame, x, y, w, h, alpha = 1) {
  const a = anim(role, name);
  const f = a?.f[frame];
  const img = f && ART.sheets[f[0]];
  if (!img) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.drawImage(img, f[1], f[2], f[3], f[4], x, y, w, h);
  ctx.restore();
}
