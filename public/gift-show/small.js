/**
 * The small tip gifts, 100 to 900 Tokens: one lifelike piece that climbs out of
 * the heart button the way the live hearts do and does something on the way
 * (the rose opens, the wave rolls, the rocket waits in its smoke and lifts off),
 * with petals, water, sparks or smoke behind it.
 *
 * Applause is the odd one out: on a live a whole crowd puts its hands up along
 * the bottom and claps, with paper in the air (drawCrowd).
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
const ART_V = 4;
const COLOUR = {
  rose: '#ff2f55', wave: '#39b2ff', star: '#ffc93a', maple: '#ff6a22', earth: '#45b0ff',
  planet: '#b07bff', applause: '#ffd06a', posy: '#ff6ba4', rocket: '#ff9a3c',
};
/** The gifts from 1,000 up, as one picture each: only a post flies them. The pieces are the ones the shows are made of. */
const BIG = {
  heart: ['heart', '#ff2d55'], chocolate: ['box', '#e8a05a'], bouquet: ['bouquet', '#ff6ba4'], crown: ['crown', '#ffd36b'],
  champagne: ['bottle', '#ffe29a'], magicRing: ['ring', '#b98cff'], spartans: ['helmet', '#ff6a4a'], supercar: ['car', '#ff8a1a'],
  party: ['popper', '#b07bff'], smokeOut: ['donut', '#6be58a'], moon: ['moon', '#bcd4ff'], iceOut: ['diamond', '#7fd0ff'],
  nice: ['lips', '#ff5a9c'], gold10: ['bars', '#ffc93a'], ultimate: ['trophy', '#ffd36b'],
};
/** A gift that was replaced: an app that has not updated yet still asks for it by its old name. */
const OLD_KEYS = { clover: 'applause' };
export const smallKey = (key) => OLD_KEYS[key] ?? key;
const colourOf = (key) => COLOUR[key] ?? BIG[key]?.[1];
/** The picture of a gift on its own, on a clear background, from this folder. */
export const giftPicture = (key) => (COLOUR[key] ? `small/${key}.webp?v=${ART_V}` : BIG[key] ? `art/${BIG[key][0]}.webp?v=3` : null);
/** How far each one swings on the way up, how often, and the rocket's quick climb. */
const PATH = { rocket: { sway: 5, swings: 0.8, fast: true }, maple: { sway: 24, swings: 1.3 }, wave: { sway: 15, swings: 1.5 }, posy: { sway: 20, swings: 1.7 } };
/**
 * What each one does as it climbs, from a sheet of views 8 across: how many there
 * are and how many go by in a second. The star swings that many views either way
 * instead, because edge on it is only a block; its sheet covers half a turn, and
 * from behind it looks the same. The butterfly's sheet is its wings opening and
 * closing, and it swings through them faster, as a wing beat. The rose opens
 * once, in that many seconds, and stays open. The applause sheet is one clap.
 */
const TURNS = {
  rose: { views: 16, once: 1.5 }, wave: { views: 24, rate: 20 }, star: { views: 24, swing: 6.5 }, maple: { views: 24, rate: 16 },
  earth: { views: 24, rate: 10 }, planet: { views: 24, rate: 12 }, applause: { views: 16, rate: 44 },
  posy: { views: 16, swing: 6, beat: 9 }, rocket: { views: 40, rate: 12 },
};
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

/** Fetches the nine still pictures once; the sheet of a gift comes with the first one sent. A picture that did not arrive is asked for again by the next gift. */
export function loadSmallArt() {
  if (loading) return loading;
  const names = [...SMALL_KEYS, 'petal'].filter((name) => !ART[name]);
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
function loadOne(key, live = false) {
  if (key === 'applause' && live) return ART.crowd ? Promise.resolve() : fetchArt('crowd', `small/applause-crowd.webp?v=${ART_V}`);
  const need = [[key, giftPicture(key)]];
  if (key === 'rose') need.push(['petal', `small/petal.webp?v=${ART_V}`]);
  if (TURNS[key]) need.push([`${key}-turn`, `small/${key}-turn.webp?v=${ART_V}`]);
  return Promise.all(need.filter(([name]) => !ART[name]).map(([name, path]) => fetchArt(name, path)));
}

/** Has the crowd ready for the applause gift. */
export const loadCrowd = () => loadOne('applause', true);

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
/** Beams of light behind an icon: uneven, soft at the sides and fading out along their length. */
const rays = (c) => sprite(`rays${c}`, 256, (g) => {
  g.translate(128, 128);
  for (let i = 0; i < 15; i++) {
    const long = 66 + 60 * random(i, 21);
    const wide = 0.05 + 0.07 * random(i, 22);
    g.rotate((Math.PI * 2) / 15 + (random(i, 23) - 0.5) * 0.12);
    // Three widths on top of each other, so the sides melt away.
    for (const part of [1, 0.66, 0.33]) {
      const beam = g.createRadialGradient(0, 0, 8, 0, 0, long);
      beam.addColorStop(0, rgba(c, 0.15)); beam.addColorStop(0.45, rgba(c, 0.07)); beam.addColorStop(1, rgba(c, 0));
      g.fillStyle = beam;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(long, -long * wide * part); g.lineTo(long, long * wide * part); g.fill();
    }
  }
});
/** The soft ring of light that runs out from the burst. */
const ripple = (c) => sprite(`ripple${c}`, 192, (g, n) => {
  round(g, 96, 96, 96, [[0, rgba(c, 0)], [0.62, rgba(c, 0)], [0.84, rgba(c, 0.55)], [0.9, rgba(c, 0.3)], [1, rgba(c, 0)]]);
  g.fillRect(0, 0, n, n);
});
const petal = (c) => ART.petal ?? sprite(`petal${c}`, 48, (g) => {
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
 * `stage` is the size of the picture it plays on, which the crowd fills from side to side.
 */
export function drawSmall(ctx, key, t, { from, rise, size, seed = 1, into = null, stage = null, lean = -16, light = false }) {
  onPaper = light;
  const colour = colourOf(key);
  if (!colour || t < 0) return;
  if (key === 'applause' && stage && !into && ART.crowd) { drawCrowd(ctx, t, stage, seed); return; }
  const climb = climbOf(key);
  const u = t / climb;
  if (u > (into ? intoSeconds(key) / climb : SETTLE)) return;
  // Everything round the icon was drawn for one 64 wide.
  const k = size / 64;
  const way = { sway: 13, swings: 1.05, ...PATH[key] };

  const at = (v) => {
    v = clamp(v);
    // The rocket stands in its own smoke for a moment, then goes.
    const go = clamp((v - 0.12) / 0.88);
    const up = way.fast ? 0.07 * soft(v / 0.12) + 0.93 * (Math.pow(go, 1.9) * 0.6 + 0.4 * soft(go)) : 1 - Math.pow(1 - v, 2.1);
    const side = lean * soft(v * 2) + Math.sin(v * Math.PI * 2 * way.swings + random(seed, 8) * 6.28) * way.sway * soft(v / 0.2);
    return [from.x + side * k, from.y - rise * up];
  };
  const put = (image, x, y, width, alpha = 1, { turn = 0, lit = false, flip = 1 } = {}) => {
    if (!image || alpha <= 0.01 || width <= 0.3) return;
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
      draw(i, age, x, y, (salt) => random(own, salt), age / life);
    }
  };
  const burst = (start, x, y, count, images, { reach, width, life, turn = 0, fall = 0, grow = false, lit = true, salt = 0, alpha = 1 }) => {
    const age = t - start;
    if (age < 0 || age > life) return;
    const p = age / life;
    for (let i = 0; i < count; i++) {
      const own = seed + salt + i;
      const angle = (i / count) * 6.283 + random(own, 3) * 0.7;
      const d = reach * k * (0.5 + 0.5 * random(own, 4)) * (1 - Math.pow(1 - p, 2.6));
      put(images[i % images.length], x + Math.cos(angle) * d, y + Math.sin(angle) * d + fall * k * age * age,
        width * (0.6 + 0.6 * random(own, 5)) * (grow ? 1 + p * 1.2 : 1 - p * 0.5), alpha * (1 - soft((p - 0.35) / 0.65)), { lit, turn });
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
  if (key === 'rocket') {
    burst(0, from.x, foot, 12, [puff('#eef0f5'), puff('#c9ceda')], { alpha: 0.6, reach: 84, width: 46, life: 1.5, grow: true, lit: false, salt: 5 });
    burst(0.2, from.x, foot, 9, [puff('#ffffff'), puff('#d5d9e3')], { alpha: 0.55, reach: 50, width: 34, life: 1.2, grow: true, lit: false, salt: 31 });
  } else burst(0, from.x, foot, 14, [spark(colour), glint(colour)], { reach: 44, width: 16, life: 0.7, salt: 5 });
  if (flying) {
    put(halo(colour), x, y, width * 3.6, glow);
    const shimmer = 0.75 + 0.25 * Math.sin(t * 5);
    put(rays(colour), x, y, width * (2.3 + 0.2 * Math.sin(t * 3.3)), glow * shimmer * soft(u / 0.18), { turn: t * 0.7, lit: true });
  }

  (EFFECT[key] ?? shine(colour))({ ctx, k, t, x, y, fade: glow, put, trail, from, foot });

  if (flying) {
    drawIcon(key, { k, t, u, x, y, width, fade, seed, put });
    // Light catches it, now here, now there.
    for (let i = 0; i < 2; i++) {
      const beat = t / 0.62 + i * 0.5;
      const which = seed + Math.floor(beat) * 5.1 + i;
      put(glint('#fff3c4'), x + (random(which, 11) - 0.5) * width * 0.62 * k, y + (random(which, 12) - 0.55) * width * 0.62 * k,
        30 * Math.sin((beat % 1) * Math.PI), glow, { lit: true, turn: beat * 0.6 });
    }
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
  put(halo(colour), ex, ey, 170 + age * 200, 1.5 * (1 - soft(age / 0.55)));
  put(rays(colour), ex, ey, 120 + 220 * soft(age / 0.4), 1.4 * (1 - soft(age / 0.55)), { turn: age * 1.2, lit: true });
  const wide = clamp(age / 0.55);
  put(ripple(colour), ex, ey, 40 + 190 * (1 - (1 - wide) ** 3), 1 - wide, { lit: true });
  burst(top, ex, ey, 24, [spark(colour), glint(colour), spark('#ffffff')], { reach: 84, width: 20, life: 0.8, salt: 90 });
  const bits = FINALE[key];
  if (bits) scatter(bits, { k, age, seed, put, x: ex, y: ey, life: Math.min(1.25, (SETTLE - 0.9) * climb) });
}

/** What a gift bursts into: how many bits, how big, how hard they are thrown and how fast they fall. */
const FINALE = {
  rose: { count: 22, width: 19, speed: 150, fall: 95, spin: 3, flip: 6, image: (i) => petal(['#f0264b', '#ff7d98', '#c9103a'][i % 3]) },
  wave: { count: 30, width: 14, speed: 185, fall: 270, spin: 1, image: () => drop() },
  star: { count: 11, width: 25, speed: 160, fall: 60, spin: 2.4, image: () => ART.star },
  maple: { count: 12, width: 25, speed: 135, fall: 70, spin: 2.2, flip: 4, image: () => ART.maple },
  earth: { count: 26, width: 13, speed: 175, fall: 10, lit: true, image: (i) => spark(['#7fd0ff', '#8dffb0', '#ffffff'][i % 3]) },
  planet: { count: 22, width: 12, speed: 180, fall: 0, flat: 0.32, lit: true, image: (i) => spark(['#ffcf6b', '#c79bff'][i % 2]) },
  applause: { count: 30, width: 11, speed: 185, fall: 120, spin: 3, flip: 8, image: (i) => paper(PAPER[i % PAPER.length]) },
  posy: { count: 6, width: 30, speed: 115, fall: -45, flip: 24, image: () => ART.posy },
  rocket: { count: 44, width: 15, speed: 215, fall: 75, lit: true, image: (i) => [spark('#ffd36b'), spark('#ff6a5a'), glint('#ffffff'), spark('#6bc7ff')][i % 4] },
};
/** Throws those bits out from (x, y): fast at first, then they drift down and go. */
function scatter({ count, width, speed, fall, spin = 0, flip = 0, flat = 1, lit = false, image }, { k, age, seed, put, x, y, life }) {
  for (let i = 0; i < count; i++) {
    const own = seed + i * 3.7;
    const p = age / (life * (0.7 + 0.3 * random(own, 1)));
    if (p >= 1) continue;
    const angle = (i / count) * 6.283 + (random(own, 2) - 0.5) * 0.6;
    const d = (speed * (0.45 + 0.55 * random(own, 3)) * (1 - Math.exp(-3.4 * age))) / 3.4 * 1.35;
    put(image(i), x + Math.cos(angle) * d * k, y + (Math.sin(angle) * d * flat + fall * age * age) * k,
      width * (0.65 + 0.6 * random(own, 4)) * Math.min(1, age / 0.08), GONE(p, 0.55),
      { lit, turn: angle * (spin ? 1 : 0) + age * spin * (i % 2 ? 1 : -1), flip: flip ? Math.cos(age * flip + i) : 1 });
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

/** The icon itself: it leans into its swing, and the round ones turn. */
function drawIcon(key, { k, t, u, x, y, width, fade, seed, put }) {
  const lean = key === 'maple' ? Math.sin(u * 9) * 0.42
    : key === 'wave' ? Math.sin(u * 9) * 0.1
      : key === 'rocket' ? Math.sin(u * 5) * 0.05
        : Math.sin(u * 6.28 + seed) * 0.13;
  /** A small moon round the Earth: behind it on the way back, in front on the way over. */
  const moon = (front) => {
    const angle = t * 4.2;
    if (key !== 'earth' || Math.sin(angle) > 0 !== front) return;
    for (let i = 5; i >= 0; i--) {
      const b = angle - i * 0.13;
      put(spark(i ? '#bfe4ff' : '#ffffff'), x + Math.cos(b) * width * 0.72 * k, y + Math.sin(b) * width * 0.2 * k, i ? 9 - i : 13, fade * (1 - i * 0.15), { lit: true });
    }
  };
  moon(false);
  const view = TURNS[key] && ART[`${key}-turn`] ? turned(key, t) : ART[key];
  put(view, x, y, width, fade, { turn: lean });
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
  const { views, rate, swing, once, beat = 3.4 } = TURNS[key];
  const at = once ? (views - 1.001) * soft(t / once) : swing ? views + swing * Math.sin(t * beat) : t * rate;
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

// ---- the crowd

const PAPER = ['#ff4d67', '#ffd05a', '#4db8ff', '#57dd93', '#b98aff', '#ffffff'];
/** One piece of paper with the light on its upper half. */
const paper = (c) => sprite(`paper${c}`, 24, (g) => {
  const fill = g.createLinearGradient(0, 0, 24, 24);
  fill.addColorStop(0, '#fff'); fill.addColorStop(0.3, c); fill.addColorStop(1, rgba(c, 0.82));
  g.fillStyle = fill;
  g.beginPath(); g.moveTo(6, 1); g.lineTo(18, 1); g.lineTo(18, 23); g.lineTo(6, 23); g.fill();
});

const CROWD_S = climbOf('applause') * SETTLE;
/** The crowd's sheet: eight views of a clap across, palms together first, and one pair of sleeves a row. */
const ARM_ROWS = 4;
/** The sheet ready to draw: the arms melt away downwards, and the row at the back stands in less light. */
let crowd = null;
function crowdSheets() {
  if (crowd?.from === ART.crowd) return crowd;
  const { width, height } = ART.crowd;
  const cell = height / ARM_ROWS;
  const paint = (shade) => {
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const g = canvas.getContext('2d');
    g.drawImage(ART.crowd, 0, 0);
    if (shade) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = shade; g.fillRect(0, 0, width, height); }
    g.globalCompositeOperation = 'destination-in';
    // Four rows, four fades: one long gradient, so nothing is wiped twice.
    const fade = g.createLinearGradient(0, 0, 0, height);
    for (let i = 0; i < ARM_ROWS; i++) {
      fade.addColorStop(i / ARM_ROWS, '#000');
      fade.addColorStop((i + 0.7) / ARM_ROWS, '#000');
      fade.addColorStop((i + 0.99) / ARM_ROWS, 'rgba(0,0,0,0)');
      fade.addColorStop((i + 1) / ARM_ROWS, 'rgba(0,0,0,0)');
    }
    g.fillStyle = fade;
    g.fillRect(0, 0, width, height);
    return canvas;
  };
  return (crowd = { from: ART.crowd, front: paint(null), back: paint('rgba(38,16,66,.27)'), cw: width / ACROSS, ch: cell });
}

/**
 * Two rows of hands come up along the bottom, fall into one clap, and sink
 * again, while paper is thrown in from both sides and drifts down over them.
 */
function drawCrowd(ctx, t, { w, h }, seed) {
  if (t > CROWD_S) return;
  const sheets = crowdSheets();
  const tall = h > w;
  const out = 1 - soft((t - (CROWD_S - 0.55)) / 0.5);
  // A pair of arms, sleeves included, and how high the front row reaches.
  const arm = clamp(Math.min(w * 0.5, h * 0.42), 84, 250);
  const top = h * (tall ? 0.74 : 0.99) - arm * (tall ? 0.72 : 0.8);
  const k = arm / 200;

  // Warm light coming up from under them.
  const warm = halo('#ffc25a');
  ctx.save();
  ctx.globalAlpha *= out * soft(t / 0.5);
  for (let i = 0; i < 2; i++) ctx.drawImage(warm, -w * 0.25, top - arm * 0.35, w * 1.5, arm * 1.9);
  ctx.restore();

  const row = (sheet, count, size, y, salt, near) => {
    for (let n = 0; n < count; n++) {
      // From the middle outwards, so the ones in front overlap evenly.
      const i = n % 2 ? count - 1 - (n >> 1) : n >> 1;
      const own = seed + salt + i * 3.31;
      const late = 0.1 + 0.32 * random(own, 1) + (near ? 0 : 0.12);
      const up = clamp((t - late) / 0.55);
      if (up <= 0) continue;
      const rise = 1 - Math.pow(1 - up, 3) + 0.09 * Math.sin(up * Math.PI);
      const down = soft((t - (CROWD_S - 0.62) - 0.14 * random(own, 2)) / 0.42);
      // Each starts in its own time; within a second they clap as one.
      const apart = (random(own, 3) - 0.5) * (1 - 0.82 * soft((t - 0.5) / 0.9));
      const beat = Math.max(0, t - 0.2) * 3.1 + apart;
      const phase = beat % 1;
      // Quick together, slower apart. 0 is palms together.
      const open = phase < 0.36 ? Math.pow(1 - phase / 0.36, 1.5) : soft((phase - 0.42) / 0.5);
      const since = (phase + 1 - 0.36) % 1;
      const knock = Math.exp(-since * 9);
      const x = ((i + 0.5 + (random(own, 4) - 0.5) * 0.36) / count) * (w + size * 0.24) - size * 0.12;
      const y0 = y + (random(own, 5) - 0.5) * size * 0.16 + (1 - rise + down) * size * 0.85 - knock * size * 0.025;
      const tilt = (x / w - 0.5) * 0.26 + Math.sin(t * 1.9 + own) * 0.045;
      const wide = (size * sheets.cw) / sheets.ch;
      // One gold pair in five, the rest in turn.
      const place = i + Math.floor(random(seed + salt, 6) * 5);
      const kind = place % 5 === 2 ? 3 : place % 3;
      ctx.save();
      ctx.globalAlpha *= clamp(up * 3) * (1 - down);
      ctx.translate(x, y0 + size);
      ctx.rotate(tilt);
      if (random(own, 8) > 0.5) ctx.scale(-1, 1);
      const view = open * (ACROSS - 1);
      const first = Math.min(ACROSS - 1, Math.round(view));
      ctx.drawImage(sheet, first * sheets.cw, kind * sheets.ch, sheets.cw, sheets.ch, -wide / 2, -size, wide, size);
      // The clap itself: a few short strokes of light off the fingertips.
      if (near && since < 0.34 && up >= 1 && down <= 0) {
        const p = since / 0.34;
        ctx.globalAlpha *= (1 - p) * 0.95;
        ctx.strokeStyle = kind === 3 ? '#ffdf8a' : '#ffffff';
        ctx.lineCap = 'round';
        ctx.lineWidth = 2.4 * k * (1 - p * 0.5);
        ctx.beginPath();
        for (let j = -2; j <= 2; j++) {
          const a = -Math.PI / 2 + j * 0.42;
          const r0 = (62 + 16 * Math.sqrt(p)) * k;
          const r1 = r0 + (15 - Math.abs(j) * 2) * k * (1 - p * 0.6);
          ctx.moveTo(Math.cos(a) * r0, -size * 0.72 + Math.sin(a) * r0);
          ctx.lineTo(Math.cos(a) * r1, -size * 0.72 + Math.sin(a) * r1);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
  };
  const front = clamp(Math.round(w / (arm * 0.44)), 4, 14);
  row(sheets.back, front + 1, arm * 0.8, top - arm * 0.17, 50, false);
  throwPaper(ctx, t, w, h, top, k, seed, 0);
  row(sheets.front, front, arm, top, 0, true);
  throwPaper(ctx, t, w, h, top, k, seed, 1);
}

/** Paper and gold thrown in from both sides. `layer` 0 falls behind the front row and 1 in front of it. */
function throwPaper(ctx, t, w, h, top, k, seed, layer) {
  const count = Math.round(clamp(w / 6, 60, 130));
  for (let i = layer; i < count; i += 2) {
    const own = seed + i * 1.77;
    const age = t - 0.25 - 0.9 * random(own, 1) ** 2;
    const life = CROWD_S - 0.35 - 0.5 * random(own, 2);
    if (age < 0 || t > life) continue;
    const side = i % 4 < 2 ? -1 : 1;
    // Thrown hard, stopped by the air, then it only sinks and swings.
    const reach = w * (0.08 + 0.62 * random(own, 3));
    const high = (top * 0.5 + h * 0.36 * random(own, 4)) * 0.95;
    const slow = 1 - Math.exp(-3.1 * age);
    const x = (side < 0 ? -10 : w + 10) - side * reach * slow + Math.sin(age * 2.6 + own) * 13 * k * slow;
    const y = top + 60 * k - high * slow + (26 + 44 * random(own, 5)) * k * age * age * 0.62;
    const flip = Math.cos(age * (5 + 6 * random(own, 6)) + own);
    const gold = i % 7 === 0;
    const size = (gold ? 20 : 10 + 9 * random(own, 7)) * Math.max(0.8, k);
    ctx.save();
    ctx.globalAlpha *= clamp(age / 0.1) * (1 - soft((t - life + 0.45) / 0.45));
    ctx.translate(x, y);
    ctx.rotate(own + age * (random(own, 8) - 0.5) * 5);
    if (gold) {
      ctx.globalAlpha *= 0.55 + 0.45 * flip;
      ctx.globalCompositeOperation = 'lighter';
    } else ctx.scale(1, 0.14 + 0.86 * Math.abs(flip));
    ctx.drawImage(gold ? glint('#ffd36b') : paper(PAPER[i % PAPER.length]), -size / 2, -size / 2, size, size);
    ctx.restore();
  }
}

// ---- many at once

/** The most in the air together. In a flood the oldest, already near the top, gives way. */
const MOST = 10;
/** Two crowds are a full house: with more, the hands would only pile up. */
const MOST_CROWDS = 2;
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
  key = smallKey(key);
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
      for (const one of air.gifts) drawSmall(g, one.key, one.t, { ...smallPlace(w, h, one.from), seed: one.seed, stage: { w, h } });
    }
    air.frame = requestAnimationFrame(frame);
  };

  // The still picture stands in when the sheet is slow.
  Promise.all([loadSmallArt(), Promise.race([loadOne(key, true), new Promise((r) => setTimeout(r, 900))])]).then(() => {
    if (!gift.finish) return;
    air.gifts.push(gift);
    if (key === 'applause') {
      const crowds = air.gifts.filter((one) => one.key === key);
      if (crowds.length > MOST_CROWDS) land(crowds[0]);
    }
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
  key = smallKey(key);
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
  const size = clamp(Math.min(w, h) * 0.22, 46, 86);
  const edge = size * 0.9;
  const x = clamp(from ? from.x : w - 42, edge, Math.max(edge, w - edge * 0.6));
  const y = clamp(from ? from.y : h, h * 0.5, h + size * 0.4);
  return { from: { x, y }, size, rise: clamp(y - size * 1.4, h * 0.3, 430) };
}
