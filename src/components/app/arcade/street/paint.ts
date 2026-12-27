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

interface Wall {
  width: number; height: number; sill: number; screen: readonly [number, number];
  hole: { x: number; width: number; height: number };
  tint: Tint; seed: number; sharp: number;
  /** The colour of the sign on the roof, whose light runs down the bricks. */
  lamp?: Tint | null;
}

/** A brick front with the screen's light on it, and an open doorway cut out of it. */
export function facade(canvas: HTMLCanvasElement, { width, height, sill, screen: [wide, tall], hole, tint, seed, sharp: p, lamp }: Wall) {
  const x = pen(canvas, width * p, height * p), next = roll(seed), up = (metres: number) => canvas.height - metres * p, middle = canvas.width / 2;
  x.fillStyle = ['#15161d', '#1a1518', '#12181b', '#181620', '#17181a'][seed % 5];
  x.fillRect(0, 0, canvas.width, canvas.height);
  const high = 0.13 * p, long = 0.42 * p;
  for (let y = 0, row = 0; y < canvas.height; y += high, row++) for (let at = -(row % 2) * long / 2; at < canvas.width; at += long) {
    x.fillStyle = `rgba(255,240,225,${0.012 + next() * 0.035})`;
    x.fillRect(at + 1, y + 1, long - 2, high - 2);
  }
  const centre = up(sill + tall / 2), light = x.createRadialGradient(middle, centre, tall * p * 0.3, middle, centre, wide * p * 0.78);
  light.addColorStop(0, see(tint, 0.6)); light.addColorStop(0.6, see(tint, 0.2)); light.addColorStop(1, see(tint, 0));
  x.globalCompositeOperation = 'screen';
  x.fillStyle = light;
  x.fillRect(0, 0, canvas.width, canvas.height);
  if (lamp) {
    const wash = x.createLinearGradient(0, 0, 0, 1.5 * p);
    wash.addColorStop(0, see(lamp, 0.5)); wash.addColorStop(0.5, see(lamp, 0.16)); wash.addColorStop(1, see(lamp, 0));
    x.fillStyle = wash;
    x.fillRect(0, 0, canvas.width, 1.5 * p);
  }
  x.globalCompositeOperation = 'source-over';
  // Shop front.
  x.fillStyle = '#0a0a0e';
  x.fillRect(middle - (wide / 2 + 0.14) * p, up(sill - 0.2), (wide + 0.28) * p, (sill - 0.2) * p);
  // An arch, a little wider than the opening: the portal's stones cover the cut.
  const half = (hole.width / 2 + 0.12) * p, at = middle + hole.x * p, spring = up(hole.height - hole.width / 2);
  x.globalCompositeOperation = 'destination-out';
  x.beginPath();
  x.moveTo(at - half, canvas.height); x.lineTo(at - half, spring);
  x.arc(at, spring, half, Math.PI, 0);
  x.lineTo(at + half, canvas.height);
  x.fill();
  x.globalCompositeOperation = 'source-over';
}

const FACE = 'Manrope, sans-serif';

/** The name of a game that has no sign of its own yet, in lit letters. */
export function title(canvas: HTMLCanvasElement, words: string, tint: Tint) {
  const x = pen(canvas, 1024, 128);
  let size = 84;
  do x.font = `700 ${size}px ${FACE}`; while (x.measureText(words).width > 960 && (size -= 4) > 28);
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const pale = tint.map((one) => Math.round(one + (255 - one) * 0.82)) as unknown as Tint;
  x.shadowColor = see(tint, 1);
  x.shadowBlur = 23;
  x.fillStyle = see(pale, 1);
  x.fillText(words, 512, 67);
  x.fillText(words, 512, 67);
}

/** Who made it, the way a post says it: picture, name, badge, handle. What it costs goes under that. */
export function sign(canvas: HTMLCanvasElement, { maker: { name, handle }, by, price }: { maker: { name: string; handle?: string }; by: string; price?: string }, avatar: HTMLImageElement | null, badge: HTMLImageElement | null) {
  const scale = 112, x = pen(canvas, 6.8 * scale, 2.6 * scale), side = 1.24 * scale, top = 0.64 * scale;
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
  x.fillText(fits(by, canvas.width - 0.3 * scale), 0.14 * scale, 0.44 * scale);
  if (price) {
    x.fillStyle = '#fff';
    let size = 0.4 * scale;
    do x.font = `600 ${size}px ${FACE}`; while (x.measureText(price).width > canvas.width - 0.3 * scale && (size -= 2) > 0.28 * scale);
    x.fillText(fits(price, canvas.width - 0.3 * scale), 0.14 * scale, top + side + 0.52 * scale);
  }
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
  x.fillStyle = 'rgba(9,10,15,.8)';
  x.fillRect(0, 0, 1024, 1024);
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
