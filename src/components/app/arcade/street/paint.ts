/** The pictures the street is made of, painted once each. */
import { placeNameBadge } from '@/lib/name-badge-layout';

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

/** Who made it, the way a post says it: picture, name, badge, handle. How it is played and what it costs go under that. */
export function sign(canvas: HTMLCanvasElement, { maker: { name, handle }, by, price, ways }: { maker: { name: string; handle?: string }; by: string; price?: string; ways: string }, avatar: HTMLImageElement | null, badge: HTMLImageElement | null) {
  const scale = 112, x = pen(canvas, 6.8 * scale, 2.86 * scale), side = 1.2 * scale, top = 0.58 * scale;
  x.fillStyle = '#0a0a0e';
  x.fillRect(0, 0, canvas.width, canvas.height);
  x.save();
  x.beginPath();
  x.roundRect(0.14 * scale, top, side, side, side * 0.2);
  x.clip();
  if (avatar) {
    const grow = Math.max(side / avatar.width, side / avatar.height), w = avatar.width * grow, h = avatar.height * grow;
    x.drawImage(avatar, 0.14 * scale + (side - w) / 2, top + (side - h) / 2, w, h);
  } else {
    x.fillStyle = '#27272a';
    x.fillRect(0, 0, canvas.width, canvas.height);
    x.fillStyle = '#a1a1aa';
    x.font = `600 ${side * 0.46}px ${FACE}`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(name.replace(/^@/, '').slice(0, 1).toUpperCase(), 0.14 * scale + side / 2, top + side * 0.52);
  }
  x.restore();

  const left = 0.14 * scale + side + 0.32 * scale, letters = 0.62 * scale, baseline = handle ? top + 0.56 * scale : top + side / 2 + letters * 0.35;
  const room = canvas.width - left - 0.1 * scale - (badge ? letters * 1.25 : 0);
  const fits = (words: string, most: number) => {
    let cut = words;
    while (cut.length > 1 && x.measureText(cut === words ? cut : `${cut}…`).width > most) cut = cut.slice(0, -1);
    return cut === words ? words : `${cut.trimEnd()}…`;
  };
  x.textAlign = 'left';
  x.textBaseline = 'alphabetic';
  x.fillStyle = 'rgba(255,255,255,.8)';
  x.font = `500 ${0.36 * scale}px ${FACE}`;
  x.fillText(fits(by, canvas.width - 0.3 * scale), 0.14 * scale, 0.4 * scale);
  [ways, price].forEach((words, row) => {
    if (!words) return;
    x.fillStyle = '#fff';
    let size = 0.38 * scale;
    do x.font = `600 ${size}px ${FACE}`; while (x.measureText(words).width > canvas.width - 0.3 * scale && (size -= 2) > 0.28 * scale);
    x.fillText(fits(words, canvas.width - 0.3 * scale), 0.14 * scale, top + side + (0.48 + row * 0.5) * scale);
  });
  x.fillStyle = '#fff';
  // A long name is written a little smaller before it is cut short.
  let size = letters;
  do x.font = `600 ${size}px ${FACE}`; while (x.measureText(name).width > room && (size -= 2) > letters * 0.72);
  const shown = fits(name, room);
  x.fillText(shown, left, baseline);
  if (badge) {
    const spot = placeNameBadge({ canvas: 128, bounds: [10, 13, 118, 120] }, size * 0.72, left + x.measureText(shown).width + size * 0.26, baseline);
    x.drawImage(badge, spot.x, spot.y, spot.size, spot.size);
  }
  if (handle) {
    x.font = `400 ${0.46 * scale}px ${FACE}`;
    x.fillStyle = 'rgba(255,255,255,.86)';
    x.fillText(fits(`@${handle}`, canvas.width - left - 0.1 * scale), left, baseline + 0.58 * scale);
  }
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
  x.fillStyle = 'rgba(9,10,15,.69)';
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

/** What lies behind the portal home: the mark in a blue evening. */
export function homeward(width: number) {
  const height = width * 9 / 16, canvas = document.createElement('canvas'), x = pen(canvas, width, height);
  const sky = x.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#0b1230'); sky.addColorStop(0.62, '#2c4fae'); sky.addColorStop(1, '#8fb2ff');
  x.fillStyle = sky;
  x.fillRect(0, 0, width, height);
  const sun = x.createRadialGradient(width / 2, height * 0.56, 0, width / 2, height * 0.56, height * 0.62);
  sun.addColorStop(0, 'rgba(255,255,255,.85)'); sun.addColorStop(0.3, 'rgba(190,212,255,.4)'); sun.addColorStop(1, 'rgba(120,158,255,0)');
  x.fillStyle = sun;
  x.fillRect(0, 0, width, height);
  return canvas;
}
