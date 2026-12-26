/**
 * The small tip gifts, 100 to 900 Tokens: one glossy icon that climbs out of
 * the heart button the way the live hearts do, with a little effect of its own
 * behind it (petals, water, sparks, smoke).
 *
 * They never take the screen and never wait for each other: every gift that
 * lands flies at once, on one canvas over the live. The site and the app both
 * draw them with this file, so a gift looks the same everywhere.
 *
 * A gift on a post uses the same flight, for every gift on the ladder: it climbs
 * out of the tip button, turns round at the top and drops into the diamond's
 * place (flyInto).
 */

/** Bump when a picture in ./small changes. */
const ART_V = 3;
const COLOUR = {
  rose: '#ff2f55', wave: '#39b2ff', star: '#ffc93a', maple: '#ff6a22', earth: '#45b0ff',
  planet: '#b07bff', clover: '#35e07a', posy: '#ff6ba4', rocket: '#ff9a3c',
};
/** The gifts from 1,000 up, as one picture each: only a post flies them. The pieces are the ones the shows are made of. */
const BIG = {
  heart: ['heart', '#ff2d55'], chocolate: ['box', '#e8a05a'], bouquet: ['bouquet', '#ff6ba4'], crown: ['crown', '#ffd36b'],
  champagne: ['bottle', '#ffe29a'], magicRing: ['ring', '#b98cff'], spartans: ['helmet', '#ff6a4a'], supercar: ['car', '#ff8a1a'],
  party: ['popper', '#b07bff'], smokeOut: ['donut', '#6be58a'], moon: ['moon', '#bcd4ff'], iceOut: ['diamond', '#7fd0ff'],
  nice: ['lips', '#ff5a9c'], gold10: ['bars', '#ffc93a'], ultimate: ['trophy', '#ffd36b'],
};
const colourOf = (key) => COLOUR[key] ?? BIG[key]?.[1];
/** The picture of a gift on its own, on a clear background, from this folder. */
export const giftPicture = (key) => (COLOUR[key] ? `small/${key}.webp?v=${ART_V}` : BIG[key] ? `art/${BIG[key][0]}.webp?v=3` : null);
/** How far each one swings on the way up, how often, and the rocket's quick climb. */
const PATH = { rocket: { sway: 5, swings: 0.8, fast: true }, maple: { sway: 24, swings: 1.3 }, wave: { sway: 15, swings: 1.5 }, posy: { sway: 20, swings: 1.7 } };
/**
 * Icons that turn as they climb, from a sheet of views 8 across: how many there
 * are and how many go by in a second. The star swings that many views either way
 * instead, because edge on it is only a block; its sheet covers half a turn, and
 * from behind it looks the same. The butterfly's sheet is its wings opening and
 * closing, and it swings through them faster, as a wing beat.
 */
const TURNS = { earth: { views: 24, rate: 10 }, star: { views: 24, swing: 6.5 }, rocket: { views: 40, rate: 12 }, posy: { views: 16, swing: 6, beat: 9 } };
const ACROSS = 8;

const climbOf = (key) => (key === 'rocket' ? 2 : 2.7);
/** What the icon leaves behind is still settling for this much of the climb after it has gone. */
const SETTLE = 1.4;

export const SMALL_KEYS = Object.keys(COLOUR);
/** Seconds each small gift is on screen, the last petals included. */
export const SMALL_SECONDS = Object.fromEntries(SMALL_KEYS.map((key) => [key, climbOf(key) * SETTLE]));

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const soft = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };
const random = (i, salt) => { const v = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453; return v - Math.floor(v); };
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

// ---- art

const ART = {};
let loading = null;

/** Fetches the nine pictures once. A picture that did not arrive is asked for again by the next gift. */
export function loadSmallArt() {
  if (loading) return loading;
  const names = [...SMALL_KEYS, ...Object.keys(TURNS).map((key) => `${key}-turn`)].filter((name) => !ART[name]);
  loading = Promise.all(names.map((name) => fetchArt(name, `small/${name}.webp?v=${ART_V}`)))
    .then((got) => { if (got.includes(false)) loading = null; });
  return loading;
}

const fetchArt = (name, path) => new Promise((resolve) => {
  const image = new Image();
  image.onload = () => { ART[name] = image; resolve(true); };
  image.onerror = () => resolve(false);
  image.src = new URL(`./${path}`, import.meta.url).href;
});

/** Only what gift `key` needs: a post sends one now and then, a live sends them all night. */
function loadOne(key) {
  const need = [[key, giftPicture(key)]];
  if (TURNS[key]) need.push([`${key}-turn`, `small/${key}-turn.webp?v=${ART_V}`]);
  return Promise.all(need.filter(([name]) => !ART[name]).map(([name, path]) => fetchArt(name, path)));
}

/** The soft shapes behind an icon, each painted once and then only moved. */
const SPRITES = {};
function sprite(name, size, paint) {
  if (SPRITES[name]) return SPRITES[name];
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  paint(canvas.getContext('2d'), size);
  return (SPRITES[name] = canvas);
}
const round = (g, x, y, r, stops) => {
  const fill = g.createRadialGradient(x, y, 0, x, y, r);
  for (const [at, colour] of stops) fill.addColorStop(at, colour);
  g.fillStyle = fill;
};
const puff = (c) => sprite(`puff${c}`, 128, (g, n) => {
  for (let i = 0; i < 7; i++) {
    const r = i ? 20 : 0;
    round(g, 64 + Math.cos(i * 0.9) * r, 64 + Math.sin(i * 0.9) * r, 40, [[0, rgba(c, 0.62)], [0.6, rgba(c, 0.26)], [1, rgba(c, 0)]]);
    g.fillRect(0, 0, n, n);
  }
});
/** Drawing over a white page: a spark's white heart would vanish there, so it takes its colour all through. */
let onPaper = false;
const spark = (c) => sprite(`spark${c}${onPaper}`, 64, (g, n) => {
  round(g, 32, 32, 32, [[0, onPaper ? c : '#fff'], [0.2, rgba(c, 1)], [0.42, rgba(c, 0.5)], [1, rgba(c, 0)]]);
  g.fillRect(0, 0, n, n);
});
/** The light an icon gives off. It thins out evenly to nothing, so there is no disc to see, only a tint on the picture. */
const halo = (c) => sprite(`halo${c}`, 192, (g, n) => {
  const stops = [];
  for (let i = 0; i <= 12; i++) stops.push([i / 12, rgba(c, (0.34 * (Math.exp(-4.2 * (i / 12) ** 2) - Math.exp(-4.2)) / (1 - Math.exp(-4.2))).toFixed(4))]);
  round(g, 96, 96, 96, stops);
  g.fillRect(0, 0, n, n);
});
const glint = (c) => sprite(`glint${c}${onPaper}`, 96, (g) => {
  g.translate(48, 48);
  g.drawImage(spark(c), -20, -20, 40, 40);
  g.fillStyle = onPaper ? c : '#fff';
  for (let i = 0; i < 2; i++) {
    g.rotate(Math.PI / 2);
    g.beginPath(); g.moveTo(-46, 0); g.quadraticCurveTo(0, -4.5, 46, 0); g.quadraticCurveTo(0, 4.5, -46, 0); g.fill();
  }
});
const petal = (c) => sprite(`petal${c}`, 48, (g) => {
  const fill = g.createLinearGradient(8, 6, 38, 44);
  fill.addColorStop(0, '#ffd0d8'); fill.addColorStop(0.35, c); fill.addColorStop(1, rgba(c, 0.85));
  g.fillStyle = fill;
  g.beginPath(); g.moveTo(24, 45); g.bezierCurveTo(-2, 30, 8, 2, 24, 10); g.bezierCurveTo(40, 2, 50, 30, 24, 45); g.fill();
});
const drop = () => sprite('drop', 48, (g) => {
  round(g, 24, 28, 18, [[0, '#fff'], [0.35, '#9fe2ff'], [1, '#1c8cf0']]);
  g.beginPath(); g.moveTo(24, 3); g.bezierCurveTo(30, 16, 40, 22, 40, 31); g.arc(24, 31, 16, 0, Math.PI); g.bezierCurveTo(8, 22, 18, 16, 24, 3); g.fill();
});

// ---- one gift

/**
 * Draws small gift `key`, `t` seconds in, onto `ctx`.
 * `from` is the middle of the heart button, `rise` how far it climbs, `size`
 * the icon's width and `seed` what makes two of the same gift fly apart.
 * With `into` (the middle of the diamond, and the width it ends at) it does not
 * fade at the top: it turns round and drops into that place.
 */
export function drawSmall(ctx, key, t, { from, rise, size, seed = 1, into = null, lean = -16, light = false }) {
  onPaper = light;
  const colour = colourOf(key);
  if (!colour || t < 0) return;
  const climb = climbOf(key);
  const u = t / climb;
  if (u > (into ? intoSeconds(key) / climb : SETTLE)) return;
  // Everything round the icon was drawn for one 64 wide.
  const k = size / 64;
  const way = { sway: 13, swings: 1.05, ...PATH[key] };

  const at = (v) => {
    v = clamp(v);
    const up = way.fast ? Math.pow(v, 1.25) * 0.45 + 0.55 * (1 - Math.pow(1 - v, 1.6)) : 1 - Math.pow(1 - v, 2.1);
    const side = lean * soft(v * 2) + Math.sin(v * Math.PI * 2 * way.swings + random(seed, 8) * 6.28) * way.sway * soft(v / 0.2);
    return [from.x + side * k, from.y - rise * up];
  };
  // Trail pieces move away from the release point in depth. Draw the near
  // ones after the icon so a petal or droplet can cross its silhouette.
  const layers = [];
  let depth = 0, releaseX, releaseY;
  const put = (image, x, y, width, alpha = 1, { turn = 0, lit = false, flip = 1 } = {}) => {
    if (!image || alpha <= 0.01 || width <= 0.3) return;
    if (depth) {
      const scale = perspective(depth);
      layers.push({ image, x: releaseX + (x - releaseX) * scale, y: releaseY + (y - releaseY) * scale,
        width: width * scale, alpha: alpha * Math.min(1, scale * scale), turn, lit, depth });
      return;
    }
    const w = width * k;
    // A picture that is not square keeps its shape inside the same box.
    const shape = (image.naturalWidth || image.width) / (image.naturalHeight || image.height);
    ctx.save();
    ctx.globalAlpha *= clamp(alpha);
    if (lit && !light) ctx.globalCompositeOperation = 'lighter';
    ctx.translate(x, y);
    if (turn) ctx.rotate(turn);
    if (flip !== 1) ctx.scale(flip, 1);
    const iw = shape < 1 ? w * shape : w;
    const ih = shape > 1 ? w / shape : w;
    ctx.drawImage(image, -iw / 2, -ih / 2, iw, ih);
    ctx.restore();
  };
  /** Bits let go along the way, each then living on its own. */
  const trail = (count, life, draw, span = 0.86) => {
    if (into) span = Math.min(span, TURN);
    for (let i = 0; i < count; i++) {
      const left = ((i + random(seed + i, 1) * 0.6) / count) * span;
      const age = t - left * climb;
      if (age < 0 || age >= life) continue;
      const [x, y] = at(left);
      const own = seed + i * 7.13;
      releaseX = x;
      releaseY = y;
      if (!into) depth = (random(own, 11) * 2 - 1) * (1 - Math.exp(-age * 4));
      draw(i, age, x, y, (salt) => random(own, salt), age / life);
      depth = 0;
    }
  };
  const burst = (start, x, y, count, images, { reach, width, life, turn = 0, fall = 0, grow = false, lit = true, salt = 0 }) => {
    const age = t - start;
    if (age < 0 || age > life) return;
    const p = age / life;
    for (let i = 0; i < count; i++) {
      const own = seed + salt + i;
      const angle = (i / count) * 6.283 + random(own, 3) * 0.7;
      const d = reach * k * (0.5 + 0.5 * random(own, 4)) * (1 - Math.pow(1 - p, 2.6));
      put(images[i % images.length], x + Math.cos(angle) * d, y + Math.sin(angle) * d + fall * k * age * age,
        width * (0.6 + 0.6 * random(own, 5)) * (grow ? 1 + p * 1.2 : 1 - p * 0.5), 1 - soft((p - 0.35) / 0.65), { lit, turn });
    }
  };

  let [x, y] = at(u);
  let fade = 1 - soft((u - 0.84) / 0.16);
  const swell = u < 0.1 ? 0.3 + 0.95 * soft(u / 0.1) : u < 0.2 ? 1.25 - 0.25 * soft((u - 0.1) / 0.1) : 1;
  let width = 64 * swell * (1 - 0.12 * soft((u - 0.7) / 0.3));
  let glow = fade;
  let flying = u < 1;
  if (into) {
    // The way down: over the top in a small arc, shrinking to the diamond's size as it arrives.
    const p = clamp((t - TURN * climb) / DROP_S);
    const q = soft(p);
    fade = 1;
    glow = 1 - soft(p * 1.4);
    flying = p < 1;
    if (p > 0) {
      const [sx, sy] = at(TURN);
      const cx = sx + (sx - from.x) * 0.5;
      const cy = sy - 34 * k;
      x = (1 - q) * (1 - q) * sx + 2 * q * (1 - q) * cx + q * q * into.x;
      y = (1 - q) * (1 - q) * sy + 2 * q * (1 - q) * cy + q * q * into.y;
      width = 64 + (into.width / k - 64) * q;
    }
  }

  // It leaves the button.
  const foot = from.y - 6 * k;
  if (key === 'rocket') burst(0, from.x, foot, 9, [puff('#e8ebf2')], { reach: 46, width: 46, life: 0.6, grow: true, lit: false, salt: 5 });
  else burst(0, from.x, foot, 9, [spark(colour)], { reach: 34, width: 13, life: 0.6, salt: 5 });
  if (flying) put(halo(colour), x, y, width * 3.4, glow);

  (EFFECT[key] ?? shine(colour))({ ctx, k, t, x, y, fade: glow, put, trail, from, foot });

  if (flying) layers.push({ depth: 0 });
  layers.sort((a, b) => a.depth - b.depth);
  for (const bit of layers) {
    if (bit.depth === 0) drawIcon(key, { k, t, u, x, y, width, fade, seed, put, live: !into });
    else put(bit.image, bit.x, bit.y, bit.width, bit.alpha, bit);
  }

  if (into) {
    burst(TURN * climb + DROP_S, into.x, into.y, 10, [spark(colour), glint(colour)], { reach: 30, width: 12, life: 0.5, salt: 90 });
    return;
  }
  // It bursts at the top, into what it is made of.
  const [ex, ey] = at(0.95);
  const top = climb * 0.9;
  const age = t - top;
  if (age < 0) return;
  put(halo(colour), ex, ey, 150 + age * 160, 1.3 * (1 - soft(age / 0.5)));
  burst(top, ex, ey, 16, [spark(colour), glint(colour)], { reach: 58, width: 17, life: 0.7, salt: 90 });
  const bits = FINALE[key];
  if (bits) scatter(bits, { k, age, seed, put, x: ex, y: ey, life: Math.min(1.25, (SETTLE - 0.9) * climb) });
}

/** What a gift bursts into: how many bits, how big, how hard they are thrown and how fast they fall. */
const FINALE = {
  rose: { count: 22, width: 19, speed: 150, fall: 95, spin: 3, image: (i) => petal(['#f0264b', '#ff7d98', '#c9103a'][i % 3]) },
  wave: { count: 30, width: 14, speed: 185, fall: 270, spin: 1, image: () => drop() },
  star: { count: 11, width: 25, speed: 160, fall: 60, spin: 2.4, image: (i, age) => ART['star-turn'] ? turned('star', age + i) : ART.star },
  maple: { count: 12, width: 25, speed: 135, fall: 70, spin: 2.2, image: () => ART.maple },
  earth: { count: 26, width: 13, speed: 175, fall: 10, lit: true, image: (i) => spark(['#7fd0ff', '#8dffb0', '#ffffff'][i % 3]) },
  planet: { count: 22, width: 12, speed: 180, fall: 0, flat: 0.32, lit: true, image: (i) => spark(['#ffcf6b', '#c79bff'][i % 2]) },
  clover: { count: 12, width: 24, speed: 145, fall: 100, spin: 2.6, image: () => ART.clover },
  posy: { count: 6, width: 30, speed: 115, fall: -45, image: (i, age) => ART['posy-turn'] ? turned('posy', age + i) : ART.posy },
  rocket: { count: 44, width: 15, speed: 215, fall: 75, lit: true, image: (i) => [spark('#ffd36b'), spark('#ff6a5a'), glint('#ffffff'), spark('#6bc7ff')][i % 4] },
};
/** Throws those bits out from (x, y): fast at first, then they drift down and go. */
function scatter({ count, width, speed, fall, spin = 0, flat = 1, lit = false, image }, { k, age, seed, put, x, y, life }) {
  const pieces = [];
  for (let i = 0; i < count; i++) {
    const own = seed + i * 3.7;
    const p = age / (life * (0.7 + 0.3 * random(own, 1)));
    if (p >= 1) continue;
    const angle = (i / count) * 6.283 + (random(own, 2) - 0.5) * 0.6;
    const d = (speed * (0.45 + 0.55 * random(own, 3)) * (1 - Math.exp(-3.4 * age))) / 3.4 * 1.35;
    // The planet throws a tilted ring. Other particles spread through a sphere.
    const z = flat < 1 ? Math.sin(angle) * Math.sqrt(1 - flat * flat) : random(own, 6) * 2 - 1;
    const radial = flat < 1 ? d : d * Math.sqrt(1 - z * z);
    pieces.push({ i, own, angle, p, radial, depth: z * d / 86 });
  }
  pieces.sort((a, b) => a.depth - b.depth);
  for (const { i, own, angle, p, radial, depth } of pieces) {
    const scale = perspective(depth);
    const dx = Math.cos(angle) * radial;
    const dy = Math.sin(angle) * radial * flat + fall * age * age;
    const turn = spin ? angle + spin * (1 - Math.exp(-age * 1.8)) * (i % 2 ? 1 : -1) : 0;
    put(image(i, age), x + dx * k * scale, y + dy * k * scale,
      width * (0.65 + 0.6 * random(own, 4)) * Math.min(1, age / 0.08) * scale,
      GONE(p, 0.55) * Math.min(1, scale * scale), { lit, turn });
  }
}

/** On a post: how much of the climb is flown before it turns round, and how long the way down takes. */
const TURN = 0.62;
const DROP_S = 0.72;
/** Seconds until gift `key` is in the diamond's place, and until its last sparks have gone. */
export const landsAfter = (key) => TURN * climbOf(key) + DROP_S;
const intoSeconds = (key) => landsAfter(key) + 0.6;

const GONE = (p, from = 0.5) => 1 - soft((p - from) / (1 - from));

/** A trail of sparks in the gift's own colour, for the ones with no effect of their own. */
const shine = (colour) => ({ k, trail, put }) => trail(30, 1.1, (i, a, x, y, r, p) =>
  put(i % 4 ? spark(colour) : glint(colour), x + (r(2) - 0.5) * 50 * (1 + a) * k, y + (14 + a * 30) * k,
    (i % 4 ? 12 : 28) * (0.5 + r(3) * 0.7), (1 - p) * (0.65 + 0.35 * Math.sin(a * 22 + i)), { lit: true }));

/** What each gift leaves behind it. */
const EFFECT = {
  rose: ({ k, trail, put }) => trail(17, 1.25, (i, a, x, y, r, p) =>
    put(petal(i % 3 ? '#f0264b' : '#ff7d98'), x + ((r(2) - 0.5) * 34 + Math.sin(a * 4 + i) * 10) * k, y + (14 + a * 34 + a * a * 26) * k,
      14 + r(3) * 9, GONE(p), { turn: a * 3 + i, flip: Math.cos(a * 5 + i) })),

  wave: ({ ctx, k, t, trail, put, from, foot }) => {
    trail(26, 0.95, (i, a, x, y, r, p) => {
      const side = (r(2) - 0.5) * 96;
      put(drop(), x + side * a * k, y + (165 * a * a - (38 + r(4) * 30) * a) * k, 9 + r(3) * 9, GONE(p, 0.6), { turn: -side * 0.006 });
    });
    trail(9, 1, (i, a, x, y, r) => put(puff('#c9efff'), x + (r(2) - 0.5) * 24 * k, y + 16 * k, 30 + a * 34, 0.55 * (1 - a)));
    const ripple = 0.8 - t * 1.6;
    if (ripple <= 0) return;
    ctx.save();
    ctx.globalAlpha *= ripple; ctx.strokeStyle = '#aee6ff'; ctx.lineWidth = 2.5 * k;
    ctx.beginPath(); ctx.arc(from.x, foot, (14 + t * 70) * k, 0, 7); ctx.stroke();
    ctx.restore();
  },

  star: ({ k, trail, put }) => trail(34, 1.2, (i, a, x, y, r) => {
    const life = 0.8 + r(5) * 0.4;
    if (a < life) put(i % 4 ? spark('#ffc93a') : glint('#ffd86b'), x + (r(2) - 0.5) * 46 * (1 + a) * k, y + (12 + a * 30) * k,
      (i % 4 ? 13 : 30) * (0.5 + r(3) * 0.7), (1 - a / life) * (0.65 + 0.35 * Math.sin(a * 24 + i)), { turn: i, lit: true });
  }),

  maple: ({ k, trail, put }) => trail(10, 1.4, (i, a, x, y, r, p) =>
    put(ART.maple, x + ((r(2) - 0.5) * 40 + Math.sin(a * 3.4 + i) * 18) * k, y + (10 + a * 52) * k,
      18 + r(3) * 10, GONE(p, 0.55), { turn: a * 3 * (i % 2 ? 1 : -1) + i, flip: Math.cos(a * 4 + i) })),

  earth: ({ k, trail, put }) => {
    trail(8, 1, (i, a, x, y, r) => put(puff('#d5efff'), x + (r(2) - 0.5) * 26 * k, y + 14 * k, 24 + a * 30, 0.42 * (1 - a)));
    trail(14, 0.8, (i, a, x, y, r, p) => put(spark('#7fd0ff'), x + (r(2) - 0.5) * 44 * k, y + (12 + a * 22) * k, 11, 1 - p, { lit: true }));
  },

  planet: ({ k, trail, put }) => trail(30, 1, (i, a, x, y, r) => {
    const angle = a * 5 + i * 1.1;
    const d = (26 + a * 14) * k;
    put(spark(i % 2 ? '#ffcf6b' : '#c79bff'), x + Math.cos(angle) * d, y + Math.sin(angle) * d * 0.35 + (8 + a * 18) * k, 9 + r(3) * 8, 1 - a, { lit: true });
  }),

  clover: ({ k, trail, put }) => {
    trail(20, 0.95, (i, a, x, y, r, p) => put(i % 3 ? spark('#ffe27a') : glint('#ffe89a'), x + (r(2) - 0.5) * 58 * k, y + (8 + a * 24) * k,
      (i % 3 ? 12 : 27) * (0.6 + r(3) * 0.6), (1 - p) * (0.6 + 0.4 * Math.sin(a * 20 + i)), { lit: true }));
    trail(5, 1.2, (i, a, x, y, r, p) => put(ART.clover, x + (i % 2 ? 1 : -1) * (12 + a * 20) * k, y + (10 + a * 36) * k, 21, GONE(p), { turn: a * 3 + i }));
  },

  posy: ({ k, trail, put }) => trail(20, 1.1, (i, a, x, y, r, p) =>
    put(i % 3 ? spark(['#ff7ac8', '#b58cff'][i % 2]) : glint('#ffe3f4'), x + (r(2) - 0.5) * (40 + a * 36) * k, y + (8 + a * 26) * k,
      (i % 3 ? 11 : 24) * (0.6 + r(3) * 0.6), (1 - p) * (0.6 + 0.4 * Math.sin(a * 20 + i)), { lit: true })),

  rocket: ({ ctx, k, t, x, y, fade, trail, put }) => {
    trail(34, 1.5, (i, a, px, py, r, p) => {
      const spread = 1 - Math.pow(1 - p, 2);
      put(puff(i % 3 ? '#dfe3ec' : '#b9bfcc'), px + (r(2) - 0.5) * (12 + 44 * spread) * k, py + (40 + a * 20) * k, 22 + 56 * spread, 0.95 * (1 - soft(p)), { turn: i });
    }, 0.92);
    trail(26, 0.55, (i, a, px, py, r, p) =>
      put(spark(i % 2 ? '#ffb545' : '#ff6a2b'), px + (r(2) - 0.5) * (10 + a * 70) * k, py + (35 + a * 85) * k, 10 + r(3) * 6, 1 - p, { lit: true }), 0.95);
    if (t >= climbOf('rocket')) return;
    const flicker = 1 + 0.18 * Math.sin(t * 46);
    put(spark('#ff7a1f'), x, y + 37 * k, 61 * flicker, fade, { lit: true });
    ctx.save();
    ctx.globalAlpha *= fade;
    ctx.translate(x, y + 26 * k);
    ctx.scale(1.1 * k, 1.1 * k * flicker);
    const flame = ctx.createLinearGradient(0, 0, 0, 30);
    flame.addColorStop(0, '#fff6c8'); flame.addColorStop(0.35, '#ffc23a'); flame.addColorStop(1, 'rgba(255,80,20,0)');
    ctx.fillStyle = flame;
    ctx.beginPath(); ctx.moveTo(0, -4); ctx.bezierCurveTo(-6, -4, -9, 12, 0, 32); ctx.bezierCurveTo(9, 12, 6, -4, 0, -4); ctx.fill();
    ctx.restore();
  },
};

// Depth is in [-1, 1], with the camera four units in front of the icon.
export const perspective = (depth) => 4 / (4 - depth);

// A moving key light and cool edge shade, clipped to the original silhouette.
// Reuse one small surface even when several gifts are flying together.
let lightBox;
function lightView(view, phase, key) {
  if (!view) return view;
  lightBox ??= document.createElement('canvas');
  const w = 128, h = 128;
  if (lightBox.width !== w) lightBox.width = lightBox.height = w;
  const g = lightBox.getContext('2d');
  g.clearRect(0, 0, w, h);
  const fit = w / Math.max(view.width, view.height);
  const iw = view.width * fit, ih = view.height * fit;
  g.drawImage(view, (w - iw) / 2, (h - ih) / 2, iw, ih);
  g.save();
  g.globalCompositeOperation = 'source-atop';
  const cx = w * (.38 + .23 * phase), cy = h * (key === 'rocket' ? .8 : .28);
  const light = g.createRadialGradient(cx, cy, 0, cx, cy, w * .73);
  light.addColorStop(0, key === 'rocket' ? 'rgba(255,181,72,.44)' : 'rgba(255,253,232,.38)');
  light.addColorStop(.34, 'rgba(255,250,239,0)');
  light.addColorStop(1, 'rgba(21,12,56,.36)');
  g.fillStyle = light;
  g.fillRect(0, 0, w, h);
  g.restore();
  return lightBox;
}

function drawIcon(key, { k, t, u, x, y, width, fade, seed, put, live }) {
  const phase = Math.sin(u * Math.PI * 2 * (PATH[key]?.swings ?? 1.05) + seed);
  if (live) width *= perspective(.35 * phase * Math.sin(Math.PI * u));
  const lean = key === 'maple' ? Math.sin(u * 9) * 0.42
    : key === 'wave' ? Math.sin(u * 13) * 0.2
      : key === 'rocket' ? Math.sin(u * 5) * 0.05
        : Math.sin(u * 6.28 + seed) * 0.13;
  /** A small moon round the Earth: behind it on the way back, in front on the way over. */
  const moon = (front) => {
    const angle = t * 4.2;
    if (key !== 'earth' || (!live && (Math.sin(angle) > 0) !== front)) return;
    for (let i = 5; i >= 0; i--) {
      const b = angle - i * 0.13;
      if (live && (Math.sin(b) > 0) !== front) continue;
      const scale = live ? perspective(.72 * Math.sin(b)) : 1;
      put(spark(i ? '#bfe4ff' : '#ffffff'), x + Math.cos(b) * width * 0.72 * k * scale,
        y + Math.sin(b) * width * 0.2 * k * scale, (i ? 9 - i : 13) * scale, fade * (1 - i * 0.15), { lit: true });
    }
  };
  moon(false);
  const view = TURNS[key] && ART[`${key}-turn`] ? turned(key, t) : ART[key];
  put(live ? lightView(view, phase, key) : view, x, y, width, fade, { turn: lean });
  moon(true);
}

/** The view of a turning icon at `t`, eased between the two nearest on its sheet. */
let easel = null;
function turned(key, t) {
  const sheet = ART[`${key}-turn`];
  const cell = sheet.width / ACROSS;
  easel ??= document.createElement('canvas');
  if (easel.width !== cell) easel.width = easel.height = cell;
  const g = easel.getContext('2d');
  const { views, rate, swing, beat = 3.4 } = TURNS[key];
  const at = swing ? views + swing * Math.sin(t * beat) : t * rate;
  const paint = (n, alpha) => {
    n %= views;
    g.globalAlpha = alpha;
    g.drawImage(sheet, (n % ACROSS) * cell, Math.floor(n / ACROSS) * cell, cell, cell, 0, 0, cell, cell);
  };
  g.clearRect(0, 0, cell, cell);
  paint(Math.floor(at), 1);
  paint(Math.floor(at) + 1, at % 1);
  return easel;
}

// ---- many at once

/** The most in the air together. In a flood the oldest, already near the top, gives way. */
const MOST = 10;
const STEP_MS = 100;
const AWAY_MS = 4000;
const MAX_PIXELS = 2.2e6;
const FLIGHTS = new WeakMap();
let nth = 0;

/**
 * Sends small gift `key` up `canvas` beside any already in the air.
 * `opts.from` is the middle of the heart button in the canvas's CSS px; a
 * button that is off the picture sends it up from the picture's edge. Without
 * one it leaves from the bottom right corner, where the hearts do.
 * Returns `{ done, stop, seconds }`, like playGift.
 */
export function flySmall(canvas, key, opts = {}) {
  let finish;
  const done = new Promise((resolve) => { finish = resolve; });
  const g = COLOUR[key] && canvas.getContext ? canvas.getContext('2d') : null;
  if (!g) { finish(); return { done, stop() {}, seconds: 0 }; }
  const gift = { key, from: opts.from, seed: ++nth * 17 + 3, t: 0, finish };
  const air = FLIGHTS.get(canvas) ?? { gifts: [], frame: 0, last: 0 };
  FLIGHTS.set(canvas, air);

  const rest = () => { cancelAnimationFrame(air.frame); air.frame = 0; air.last = 0; canvas.width = canvas.height = 1; };
  const land = (one) => {
    const i = air.gifts.indexOf(one);
    if (i < 0) return;
    air.gifts.splice(i, 1);
    one.finish();
    if (!air.gifts.length) rest();
  };
  const frame = (now) => {
    const gap = air.last ? now - air.last : 0;
    air.last = now;
    // The page was put away: nobody saw the rest of these.
    if (gap > AWAY_MS) { for (const one of [...air.gifts]) land(one); return; }
    for (const one of [...air.gifts]) {
      one.t += Math.min(gap, STEP_MS) / 1000;
      if (one.t >= SMALL_SECONDS[one.key]) land(one);
    }
    if (!air.gifts.length) return;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w > 0 && h > 0) {
      const dpr = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(MAX_PIXELS / (w * h)));
      const pw = Math.round(w * dpr);
      const ph = Math.round(h * dpr);
      if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, pw, ph);
      g.setTransform(pw / w, 0, 0, ph / h, 0, 0);
      for (const one of air.gifts) drawSmall(g, one.key, one.t, { ...smallPlace(w, h, one.from), seed: one.seed });
    }
    air.frame = requestAnimationFrame(frame);
  };

  loadSmallArt().then(() => {
    if (!gift.finish) return;
    air.gifts.push(gift);
    if (air.gifts.length > MOST) land(air.gifts[0]);
    if (!air.frame) air.frame = requestAnimationFrame(frame);
  });
  return { done, seconds: SMALL_SECONDS[key], stop() { if (air.gifts.includes(gift)) land(gift); else { gift.finish = null; finish(); } } };
}

/**
 * Sends gift `key`, small or big, up from the tip button of a post and down into
 * its diamond's place. `target()` gives the diamond's box in the window, or
 * null once it is gone, and is asked on every frame so the flight stays with a
 * page that scrolls. `canvas` covers the window. `onLand` runs when it arrives.
 */
export function flyInto(canvas, key, { target, light = false, onLand }) {
  let raf = 0;
  let over = false;
  let landed = false;
  let finish;
  const done = new Promise((resolve) => { finish = resolve; });
  const g = colourOf(key) && canvas.getContext ? canvas.getContext('2d') : null;
  const land = () => { if (!landed) { landed = true; onLand?.(); } };
  const stop = () => { if (over) return; over = true; cancelAnimationFrame(raf); land(); finish(); };
  if (!g) { stop(); return { done, stop }; }
  // Slow art must not hold the tip back: the diamond is told, picture or not.
  Promise.race([loadOne(key), new Promise((r) => setTimeout(r, 2500))]).then(() => {
    if (over) return;
    if (!ART[key]) return stop();
    let t = 0;
    let last = 0;
    const seed = ++nth * 17 + 3;
    const frame = (now) => {
      if (over) return;
      const gap = last ? now - last : 0;
      last = now;
      t += Math.min(gap, STEP_MS) / 1000;
      if (gap > AWAY_MS || t >= intoSeconds(key)) return stop();
      const box = target();
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!box || !w || !h) return stop();
      const dpr = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(MAX_PIXELS / (w * h)));
      const pw = Math.round(w * dpr);
      const ph = Math.round(h * dpr);
      if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      const size = COLOUR[key] ? 60 : 74;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, pw, ph);
      g.setTransform(pw / w, 0, 0, ph / h, 0, 0);
      drawSmall(g, key, t, {
        from: { x, y }, into: { x, y, width: box.width }, size, seed, light,
        rise: clamp(y - size * 1.3, 50, 300), lean: x > w - 90 ? -34 : 34,
      });
      if (t >= landsAfter(key)) land();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  });
  return { done, stop };
}

/** Where a gift flies on a picture `w` by `h`: how big, from where and how far up. */
export function smallPlace(w, h, from) {
  // A live's small card in the feed gets a smaller icon than the whole screen.
  const size = clamp(Math.min(w, h) * 0.17, 40, 66);
  const edge = size * 0.9;
  const x = clamp(from ? from.x : w - 42, edge, Math.max(edge, w - edge * 0.6));
  const y = clamp(from ? from.y : h, h * 0.5, h + size * 0.4);
  return { from: { x, y }, size, rise: clamp(y - size * 1.4, h * 0.3, 430) };
}
