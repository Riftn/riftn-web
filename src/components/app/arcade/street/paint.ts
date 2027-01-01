/** The pictures the street is made of, painted once each. */
import { placeNameBadge } from '@/lib/name-badge-layout';
import { ORIGINALS } from '../originals';

export type Tint = readonly [number, number, number];
type Pen = CanvasRenderingContext2D;

const see = ([r, g, b]: Tint, strength: number) => `rgba(${r},${g},${b},${strength})`;
const pen = (canvas: HTMLCanvasElement, width: number, height: number): Pen => {
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  return canvas.getContext('2d')!;
};
const roll = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const FACE = 'Manrope, sans-serif';

/** The name of a game that has no sign of its own yet, in lit letters. */
export function title(canvas: HTMLCanvasElement, words: string, tint: Tint, civic = false) {
  const x = pen(canvas, 1024, 128);
  let size = 84;
  do x.font = `700 ${size}px ${civic ? 'Georgia, serif' : FACE}`; while (x.measureText(words).width > 960 && (size -= 4) > 28);
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const pale = tint.map((one) => Math.round(one + (255 - one) * 0.82)) as unknown as Tint;
  x.shadowColor = see(tint, 1);
  x.shadowBlur = civic ? 13 : 23;
  x.fillStyle = civic ? '#ffdf86' : see(pale, 1);
  x.fillText(words, 512, 67);
  x.fillText(words, 512, 67);
}

/** What a machine says about its game. */
export interface Plate { original?: boolean; maker: { name: string; handle?: string }; by: string; about: string; cost?: string; ways: readonly (readonly ['single' | 'multi' | 'online', string])[] }

/** One person, two, or the world, round a middle and one across. */
const WAY_MARK: Record<Plate['ways'][number][0], (x: Pen) => void> = {
  single: (x) => person(x, 0, 1),
  multi: (x) => { person(x, -0.46, 0.88); person(x, 0.56, 0.88); },
  online: (x) => {
    x.lineWidth = 0.17;
    x.beginPath(); x.arc(0, 0, 0.74, 0, 7); x.stroke();
    x.beginPath(); x.ellipse(0, 0, 0.33, 0.74, 0, 0, 7); x.stroke();
    x.beginPath(); x.moveTo(-0.74, 0); x.lineTo(0.74, 0); x.stroke();
  },
};
const person = (x: Pen, at: number, size: number) => {
  x.beginPath(); x.arc(at, -0.4 * size, 0.33 * size, 0, 7); x.fill();
  x.beginPath();
  x.moveTo(at - 0.62 * size, 0.72 * size);
  x.quadraticCurveTo(at - 0.62 * size, 0.08, at, 0.08);
  x.quadraticCurveTo(at + 0.62 * size, 0.08, at + 0.62 * size, 0.72 * size);
  x.fill();
};

/** Printed on the machine: who made it, the way a post says it, over a line in the game's light. What the game is, how it is played and what it costs go under that. */
export function sign(canvas: HTMLCanvasElement, { original, maker: { name, handle }, by, about, cost, ways }: Plate, tint: Tint, avatar: HTMLImageElement | null, badge: HTMLImageElement | null) {
  // Metres on the machine. The arch of the portal begins where the words end.
  const scale = 176, x = pen(canvas, 6.8 * scale, 2.86 * scale), left = 0.2, right = 6.1, side = 0.94, top = 0.14, start = left + side + 0.26;
  const room = right - start;
  const px = (metres: number) => metres * scale;
  const pale = tint.map((one) => Math.round(one + (255 - one) * 0.35)) as unknown as Tint;
  const set = (weight: number, size: number) => { x.font = `${weight} ${px(size)}px ${FACE}`; };
  /** Writes words that fit: a little smaller first, then cut short. Says how wide and how large they came out. */
  const write = (words: string, at: number, line: number, weight: number, size: number, room: number, end = false) => {
    let fit = size;
    set(weight, fit);
    while (x.measureText(words).width > px(room) && fit > size * 0.74) set(weight, fit -= 0.01);
    let cut = words;
    while (cut.length > 1 && x.measureText(cut === words ? cut : `${cut}…`).width > px(room)) cut = cut.slice(0, -1);
    const shown = cut === words ? words : `${cut.trimEnd()}…`, width = x.measureText(shown).width / scale;
    x.fillText(shown, px(end ? at - width : at), px(line));
    return { width, size: fit };
  };
  x.fillStyle = '#0a0a0e';
  x.fillRect(0, 0, canvas.width, canvas.height);
  x.textAlign = 'left';
  x.textBaseline = 'alphabetic';

  if (original) {
    // Our own games carry the Riftn Originals line where another maker's face and name stand.
    const long = 4.2, size = long / ORIGINALS.width;
    x.save();
    x.translate(px(left), px(top + (side - ORIGINALS.height * size) / 2));
    x.scale(px(size), px(size));
    x.fillStyle = '#fff';
    x.fill(new Path2D(ORIGINALS.path), 'evenodd');
    x.restore();
  } else {
    x.save();
    x.beginPath();
    x.roundRect(px(left), px(top), px(side), px(side), px(side * 0.2));
    x.clip();
    if (avatar) {
      const grow = Math.max(px(side) / avatar.width, px(side) / avatar.height), w = avatar.width * grow, h = avatar.height * grow;
      x.imageSmoothingQuality = 'high';
      x.drawImage(avatar, px(left) + (px(side) - w) / 2, px(top) + (px(side) - h) / 2, w, h);
    } else {
      x.fillStyle = '#27272a';
      x.fillRect(0, 0, canvas.width, canvas.height);
      x.fillStyle = '#a1a1aa';
      set(600, side * 0.46);
      x.textAlign = 'center';
      x.fillText(name.replace(/^@/, '').slice(0, 1).toUpperCase(), px(left + side / 2), px(top + side * 0.66));
    }
    x.restore();

    x.fillStyle = 'rgba(255,255,255,.76)';
    write(by, start, handle ? 0.36 : 0.5, 500, 0.28, room);
    if (handle) write(`@${handle}`, start, 1.2, 500, 0.33, room);
    x.fillStyle = '#fff';
    const line = handle ? 0.84 : 0.98, letters = write(name, start, line, 600, 0.5, room - (badge ? 0.64 : 0));
    if (badge) {
      const spot = placeNameBadge({ canvas: 128, bounds: [10, 13, 118, 120] }, px(letters.size * 0.72), px(start + letters.width + letters.size * 0.26), px(line));
      x.drawImage(badge, spot.x, spot.y, spot.size, spot.size);
    }
  }

  const fade = x.createLinearGradient(px(left), 0, px(right), 0);
  fade.addColorStop(0, see(pale, 1)); fade.addColorStop(1, 'rgba(255,255,255,.1)');
  x.fillStyle = fade;
  x.fillRect(px(left), px(1.32), px(right - left), px(0.024));

  x.fillStyle = '#fff';
  write(about, left, 1.78, 500, 0.36, right - left);

  // A price in a few words stands beside the ways to play, a longer one under them.
  set(700, 0.35);
  const price = cost ? x.measureText(cost).width / scale : 0, beside = price < 1.5;
  x.fillStyle = see(pale, 1);
  if (cost) write(cost, beside ? right : left, beside ? 2.37 : 2.76, 700, 0.35, right - left, beside);
  const most = right - left - (beside && cost ? price + 0.28 : 0);
  set(500, 0.32);
  const whole = ways.reduce((sum, [, words]) => sum + 0.42 + x.measureText(words).width / scale, 0) + (ways.length - 1) * 0.26, fit = Math.min(1, most / whole);
  x.fillStyle = x.strokeStyle = 'rgba(255,255,255,.94)';
  let at = left;
  for (const [way, words] of ways) {
    x.save();
    x.translate(px(at + 0.15 * fit), px(2.26));
    x.scale(px(0.165 * fit), px(0.165 * fit));
    WAY_MARK[way](x);
    x.restore();
    at += 0.42 * fit;
    set(500, 0.32 * fit);
    x.fillText(words, px(at), px(2.37));
    at += x.measureText(words).width / scale + 0.26 * fit;
  }
}

/** The memory a computer needs for a game, in the corner of its screen. Bright when that is more than most have. */
export function memory(words: string, heavy: boolean) {
  const canvas = document.createElement('canvas'), font = `700 50px ${FACE}`;
  let x = canvas.getContext('2d')!;
  x.font = font;
  x = pen(canvas, x.measureText(words).width + 48, 84);
  x.font = font;
  x.textBaseline = 'middle';
  x.fillStyle = heavy ? '#ffc83d' : 'rgba(0,0,0,.8)';
  x.beginPath();
  x.roundRect(0, 0, canvas.width, canvas.height, 16);
  x.fill();
  x.fillStyle = heavy ? '#0a0a0e' : '#fff';
  x.fillText(words, 24, 45);
  return canvas;
}

/** A soft round light. */
export function glow(core = '#ffffff', ring = 'rgba(255,255,255,.35)') {
  const canvas = document.createElement('canvas'), x = pen(canvas, 128, 128), soft = x.createRadialGradient(64, 64, 2, 64, 64, 64);
  soft.addColorStop(0, core); soft.addColorStop(0.24, ring); soft.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = soft;
  x.fillRect(0, 0, 128, 128);
  return canvas;
}

/** The light an open door throws on the ground: bright at the step, wider and weaker further out. */
export function spill() {
  const canvas = document.createElement('canvas'), x = pen(canvas, 128, 256);
  x.filter = 'blur(5px)';
  const fade = x.createLinearGradient(0, 0, 0, 240);
  fade.addColorStop(0, 'rgba(255,255,255,.95)'); fade.addColorStop(0.35, 'rgba(255,255,255,.4)'); fade.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = fade;
  x.beginPath();
  x.moveTo(34, 0); x.lineTo(94, 0); x.lineTo(120, 250); x.lineTo(8, 250);
  x.fill();
  return canvas;
}

/** Wet paving: dark, with puddles that let the reflection through. */
export function ground() {
  const canvas = document.createElement('canvas'), x = pen(canvas, 1024, 1024), next = roll(5);
  x.fillStyle = 'rgba(9,10,15,.75)';
  x.fillRect(0, 0, 1024, 1024);
  for (let row = 0; row < 20; row++) for (let col = -1; col < 16; col++) {
    const left = col * 64 + (row % 2) * 32, y = row * 51.2;
    x.fillStyle = 'rgba(2,3,7,.82)';
    x.fillRect(left, y, 64, 1.8);
    x.fillRect(left, y, 1.3, 51.2);
    x.fillStyle = 'rgba(235,202,162,.12)';
    x.fillRect(left + 2, y + 2, 60, .85);
    x.fillStyle = `rgba(12,14,24,${next() * .28})`;
    x.fillRect(left + 2, y + 3, 62, 48);
  }
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 26; i++) {
    // Whole puddles only, or the paving shows its seams.
    const size = 60 + next() * 150, left = size + next() * (1024 - size * 2), top = size + next() * (1024 - size * 2);
    const wet = x.createRadialGradient(left, top, size * 0.2, left, top, size);
    wet.addColorStop(0, 'rgba(0,0,0,.42)'); wet.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = wet;
    x.fillRect(left - size, top - size, size * 2, size * 2);
  }
  x.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 9000; i++) {
    x.fillStyle = `rgba(${next() > 0.5 ? '190,200,220' : '0,0,0'},${next() * 0.09})`;
    x.fillRect(next() * 1024, next() * 1024, 2, 2);
  }
  return canvas;
}

/** The town hall's double doors, with the lamps on behind the glass. */
export function hallDoors() {
  const canvas = document.createElement('canvas'), x = pen(canvas, 640, 360), lit = x.createRadialGradient(320, 170, 8, 320, 180, 170);
  lit.addColorStop(0, '#ffe27a'); lit.addColorStop(0.4, '#ffbe3a'); lit.addColorStop(1, '#d9760f');
  x.fillStyle = '#5a2a0c';
  x.fillRect(0, 0, 640, 360);
  x.fillStyle = lit;
  x.beginPath();
  x.arc(320, 168, 96, Math.PI, 0);
  x.fill();
  x.strokeStyle = '#6b3410';
  x.lineWidth = 5;
  for (const turn of [0.25, 0.5, 0.75]) { x.beginPath(); x.moveTo(320, 168); x.lineTo(320 - Math.cos(turn * Math.PI) * 98, 168 - Math.sin(turn * Math.PI) * 98); x.stroke(); }
  x.beginPath(); x.arc(320, 168, 44, Math.PI, 0); x.stroke();
  for (const way of [-1, 1]) for (const across of [0, 1]) for (const row of [0, 1, 2]) {
    x.fillStyle = lit;
    x.fillRect(320 + way * (28 + across * 38) - 15, 180 + row * 27, 30, 22);
    x.fillStyle = '#8a4715';
    if (row === 2) x.fillRect(320 + way * (28 + across * 38) - 15, 266, 30, 40);
  }
  x.fillStyle = '#ffdf8a';
  for (const way of [-1, 1]) x.fillRect(320 + way * 8 - 2, 226, 4, 22);
  return canvas;
}

/** What lies behind the portal home: the mark in a blue evening. */
export function homeward(width: number) {
  const height = width * 9 / 16, canvas = document.createElement('canvas'), x = pen(canvas, width, height);
  const sky = x.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#08090c'); sky.addColorStop(.44, '#1a1c22');
  sky.addColorStop(.72, '#4b4f59'); sky.addColorStop(.87, '#c3c9d3'); sky.addColorStop(1, '#2f323a');
  x.fillStyle = sky;
  x.fillRect(0, 0, width, height);
  const horizon = x.createRadialGradient(width / 2, height * .84, 0, width / 2, height * .84, height * .58);
  horizon.addColorStop(0, 'rgba(250,252,255,.7)'); horizon.addColorStop(1, 'rgba(160,166,178,0)');
  x.fillStyle = horizon;
  x.fillRect(0, 0, width, height);
  let seed = 391;
  const next = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  x.fillStyle = '#ffffff';
  for (let i = 0; i < 360; i++) {
    const u = next(), v = next() * .81;
    if (Math.abs(u - .5) < .14 && Math.abs(v - .5) < .25) continue;
    const size = width * (.0007 + .0023 * next() ** 5);
    x.globalAlpha = (.4 + .6 * next()) * (1 - v);
    x.fillRect(u * width, v * height, size, size);
  }
  x.globalAlpha = 1;
  return canvas;
}
