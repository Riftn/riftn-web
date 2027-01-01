/**
 * Draws the New Year fireworks and the logo's lift-off on a 2D canvas. Every
 * picture follows from the time alone, so nothing is kept between frames. The
 * app draws the same show with Skia (components/NewYear/fireworks.ts): change
 * both together.
 *
 * Bursts swell over a fifth of a second and never white out the page.
 */
const TAU = Math.PI * 2;
const { sin, cos, exp, min, max, sqrt, floor, pow } = Math;

/** Spark colours per look; the first one also lights the logo. */
const COLOURS: Record<string, string[]> = {
  system: ['#ffd27a', '#ffffff', '#ff8fa3', '#8fc7ff'],
  'system-light': ['#d98a00', '#e0355a', '#2f6fe0', '#8a45d6'],
  colourful: ['#ffd24a', '#ff5fa2', '#5fd0ff', '#9dff7a'],
  minimal: ['#ffffff', '#cfcfcf'],
  light: ['#111111', '#666666'],
  glass: ['#ffe6b0', '#ffffff', '#bff6ff'],
  cosmic: ['#b8c8ff', '#ffffff', '#ffe2ad', '#e09cff'],
  hazy: ['#f39bff', '#b9a5ff', '#ffd3a0', '#ffffff'],
  swarms: ['#5fd0ff', '#c9f3ff', '#ffd98a'],
  lavalamp: ['#ffd24a', '#fff0c8', '#ff9ab0'],
  winter: ['#ffe0a6', '#ffffff', '#9fe0ff', '#7dffd6'],
  war: ['#7dffcf', '#ffc46b', '#d8fff0'],
  osaka: ['#ff9cc8', '#7fe3e0', '#ffd79a', '#ffffff'],
  jungle: ['#ffe68a', '#d8ff6a', '#ffb0c8', '#ffffff'],
  island: ['#ffd27a', '#ff9d7b', '#7ff0e8', '#ffffff'],
  hacker: ['#39ff88', '#baffd4'],
  horror: ['#ff6a5a', '#ff9a6a', '#ffd0c8'],
};

export type Look = { colours: string[]; light: boolean };

/** `choice` is the picked look (`system-light`), `theme` what paints it (`system`). */
export function lookFor(choice: string, theme: string, light: boolean): Look {
  return { light, colours: COLOURS[choice] ?? (light ? COLOURS['system-light'] : COLOURS[theme] ?? COLOURS.system) };
}

const rand = (n: number) => {
  const x = sin(n * 127.1 + 311.7) * 43758.5453;
  return x - floor(x);
};
const ease = (from: number, to: number, x: number) => {
  const p = min(1, max(0, (x - from) / (to - from)));
  return p * p * (3 - 2 * p);
};
const channels = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
const rgba = (hex: string, alpha: number) => `rgba(${channels(hex).join(',')},${alpha})`;
const blend = (a: string, b: string, p: number) => {
  const to = channels(b);
  return `rgb(${channels(a).map((v, i) => Math.round(v + (to[i] - v) * p)).join(',')})`;
};

/** One soft round light per colour, stamped instead of drawn again for every spark. */
const glows = new Map<string, HTMLCanvasElement>();
function glow(g: CanvasRenderingContext2D, x: number, y: number, r: number, hex: string, alpha: number) {
  let stamp = glows.get(hex);
  if (!stamp) {
    stamp = document.createElement('canvas');
    stamp.width = stamp.height = 64;
    const s = stamp.getContext('2d');
    if (!s) return;
    const fill = s.createRadialGradient(32, 32, 0, 32, 32, 32);
    fill.addColorStop(0, rgba(hex, 1));
    fill.addColorStop(0.35, rgba(hex, 0.32));
    fill.addColorStop(1, rgba(hex, 0));
    s.fillStyle = fill;
    s.fillRect(0, 0, 64, 64);
    glows.set(hex, stamp);
  }
  g.globalAlpha = alpha;
  g.drawImage(stamp, x - r, y - r, r * 2, r * 2);
}

const PEONY = 0;
const WILLOW = 1;
const RING = 2;
const LIFE = 2.2;

type Burst = { x: number; y: number; radius: number; seed: number; kind: number; scale: number; };

function burst(g: CanvasRenderingContext2D, look: Look, b: Burst, u: number) {
  if (u < 0 || u > LIFE) return;
  const { colours, light } = look;
  const colour = colours[b.seed % colours.length];
  const swell = ease(0, 0.22, u);
  const fade = 1 - ease(LIFE * 0.35, LIFE, u);
  const count = b.kind === RING ? 32 : b.kind === WILLOW ? 40 : 52;
  const drop = (b.kind === WILLOW ? 22 : 13) * b.scale;
  const trail = b.kind === WILLOW ? 0.44 : 0.34;
  glow(g, b.x, b.y, b.radius * 1.1, colour, (light ? 0.1 : 0.28) * swell * (1 - ease(0.1, 1.3, u)));
  g.lineCap = 'round';
  g.lineWidth = (light ? 2 : 1.9) * b.scale * (1 - (0.45 * u) / LIFE);
  const before = max(0, u - trail);
  for (let i = 0; i < count; i++) {
    const n = b.seed * 91 + i;
    const angle = (i / count) * TAU + (b.kind === RING ? 0 : rand(n) * 0.5);
    const speed = b.radius * (b.kind === RING ? 0.92 : sqrt(0.12 + 0.88 * rand(n + 7)));
    const out = (1 - exp(-2 * u)) * speed;
    const was = (1 - exp(-2 * before)) * speed;
    const x = b.x + cos(angle) * out;
    const y = b.y + sin(angle) * out + drop * u * u;
    const px = b.x + cos(angle) * was;
    const py = b.y + sin(angle) * was + drop * before * before;
    const own = i % 5 === 0 ? colours[(b.seed + 1) % colours.length] : colour;
    const alpha = swell * fade * (0.72 + 0.28 * sin(u * 9 + i * 2.4)) * (light ? 0.8 : 0.95);
    g.strokeStyle = own;
    g.globalAlpha = alpha * 0.4;
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(x, y);
    g.stroke();
    g.globalAlpha = alpha;
    g.beginPath();
    g.moveTo((px + x) / 2, (py + y) / 2);
    g.lineTo(x, y);
    g.stroke();
    if (!light && i % 2 === 0) glow(g, x, y, 5 * b.scale, own, alpha * 0.5);
  }
}

const RISE = 1.15;

/** The sky at `t` seconds: one rocket every `gap` seconds, placed by its number. All of it bursts below `top`, where the bars end. */
export function drawSky(g: CanvasRenderingContext2D, w: number, h: number, t: number, look: Look, gap: number, top: number) {
  const wide = w >= 1024;
  const newest = floor(t / gap);
  for (let n = newest; n >= 0 && t - n * gap < RISE + LIFE; n--) {
    const u = t - n * gap;
    // Wide screens keep most of them beside the page. On phones every other one goes
    // up around the stories, where no post or glass covers it; the rest keep to the sides.
    const side = n % 2 ? 0.88 + 0.1 * rand(n) : 0.02 + 0.1 * rand(n);
    const x = w * (wide ? (n % 4 === 3 ? 0.2 + 0.6 * rand(n + 5) : side) : n % 2 === 0 ? 0.12 + 0.76 * rand(n + 5) : n % 4 === 1 ? 0.76 + 0.18 * rand(n) : 0.06 + 0.18 * rand(n));
    const radius = (wide ? 190 : n % 2 ? 130 : 90) * (0.8 + 0.5 * rand(n + 3));
    const y = max(top + radius * 1.1, h * (!wide && n % 2 === 0 ? 0.1 + 0.12 * rand(n + 60) : 0.08 + 0.62 * rand(n + 60)));
    const seed = n % 997;
    if (u < RISE) {
      const p = 1 - pow(1 - u / RISE, 2.2);
      const from = min(h + 20, y + h * 0.42);
      const head = from + (y - from) * p;
      const tail = 46 * (1 - u / RISE) + 8;
      g.globalAlpha = 0.6 * ease(0, 0.25, u) * (1 - ease(0.85, 1, u / RISE));
      g.strokeStyle = look.colours[seed % look.colours.length];
      g.lineWidth = 1.6;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x, head + tail);
      g.lineTo(x, head);
      g.stroke();
    }
    burst(g, look, { x, y, radius, seed, kind: [PEONY, WILLOW, RING][n % 3], scale: 1 }, u - RISE + 0.06);
  }
  g.globalAlpha = 1;
}

/** Seconds the logo takes from the first spark until it is whole again. */
export const LOGO_SECONDS = 4.4;
const LIFT = 1;
const POP = 1.62;
const BACK = 2.7;

export type LogoArt = { parts: Path2D[]; rocket: number; box: { x: number; y: number; w: number; h: number }; rocketBox: { x: number; y: number; w: number; h: number } };
type Place = { x: number; y: number; w: number; h: number };

/** The logo at `u` seconds: its bar (or the I) lifts off, bursts, and sparks build it again. `roof` is the room above it. */
export function drawLogo(g: CanvasRenderingContext2D, art: LogoArt, at: Place, ink: string, u: number, look: Look, roof: number) {
  const { light, colours } = look;
  const colour = colours[0];
  const s = at.w / art.box.w;
  const bar = {
    x: at.x + (art.rocketBox.x + art.rocketBox.w / 2 - art.box.x) * s,
    y: at.y + (art.rocketBox.y - art.box.y) * s,
    w: art.rocketBox.w * s,
    h: art.rocketBox.h * s,
  };
  const scale = max(0.8, at.h / 40);
  const part = (i: number, fill: string, dx = 0, dy = 0, alpha = 1) => {
    g.save();
    g.globalAlpha = alpha;
    g.translate(at.x + dx, at.y + dy);
    g.scale(s, s);
    g.translate(-art.box.x, -art.box.y);
    g.fillStyle = fill;
    g.fill(art.parts[i]);
    g.restore();
  };

  const lit = ease(POP, POP + 0.25, u) * (1 - ease(POP + 0.4, POP + 2.2, u));
  art.parts.forEach((_, i) => { if (i !== art.rocket) part(i, blend(ink, colour, lit * 0.75)); });

  const lift = u < LIFT ? 0 : pow(min(1, (u - LIFT) / (POP - LIFT)), 2);
  const ceiling = at.y - roof;
  const dy = -lift * min(bar.h * 0.6, bar.y - ceiling);
  const gone = ease(POP - 0.12, POP + 0.06, u);
  if (gone < 1) {
    const shake = u > 0.4 && u < LIFT ? sin(u * 60) * 0.35 * scale * ease(0.4, 0.9, u) : 0;
    part(art.rocket, blend(ink, colour, ease(0.3, LIFT, u) * 0.8), shake, dy, 1 - gone);
  }
  const built = ease(BACK, BACK + 1, u);
  if (built > 0) {
    g.save();
    g.beginPath();
    g.rect(bar.x - bar.w, bar.y + bar.h * (1 - built), bar.w * 2, bar.h * built + 1);
    g.clip();
    part(art.rocket, blend(colour, ink, ease(BACK + 0.7, BACK + 1.6, u)));
    g.restore();
  }

  if (!light) g.globalCompositeOperation = 'lighter';
  const dot = (x: number, y: number, r: number, hex: string, alpha: number) => {
    g.globalAlpha = alpha;
    g.fillStyle = hex;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  };
  const flame = ease(0.25, 0.7, u) * (1 - gone);
  if (flame > 0) {
    const foot = bar.y + bar.h + dy;
    glow(g, bar.x, foot, 9 * scale, colour, 0.5 * flame);
    for (let i = 0; i < 24; i++) {
      const f = (rand(i) + u * 2.6) % 1;
      const angle = TAU / 4 + (rand(i + 5) - 0.5) * 1.9;
      const d = f * (7 + 7 * rand(i + 9)) * scale;
      dot(bar.x + cos(angle) * d * 0.8, foot + sin(angle) * d, 0.75 * scale * (1 - f * 0.5), i % 3 ? colour : colours[1 % colours.length], (1 - f) * flame);
    }
  }
  if (built > 0 && built < 1) {
    for (let i = 0; i < 16; i++) {
      const f = (rand(i) + u * 2) % 1;
      const angle = rand(i + 3) * TAU;
      const d = (1 - f) * 9 * scale;
      dot(bar.x + cos(angle) * d, bar.y + bar.h * (1 - built) + sin(angle) * d, 0.7 * scale, colour, f * (1 - built * 0.5));
    }
  }
  // Under a low ceiling it opens further down and smaller, so no spark is cut.
  const reach = 30 * scale;
  const y = max(bar.y + dy + bar.h * 0.45, min(at.y + at.h / 2, ceiling + reach));
  burst(g, look, { x: bar.x, y, radius: min(reach, y - ceiling), seed: 0, kind: PEONY, scale: 0.62 * scale }, u - POP + 0.04);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
}
