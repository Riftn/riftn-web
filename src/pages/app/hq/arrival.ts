/** Three ways into HQ, drawn on a flat canvas so they show before anything heavy has loaded. */
export const arrivals = ['airlock', 'lights', 'pass'] as const;
export type Way = typeof arrivals[number];

const TURN = 'riftn.hqArrival';
/** The next one each time, in order, starting again after the last. */
export function nextWay(): Way {
  let turn = 0;
  try { turn = (Number(localStorage.getItem(TURN)) || 0) % arrivals.length; localStorage.setItem(TURN, String(turn + 1)); } catch { /* The first one, then. */ }
  return arrivals[turn];
}

/** How far the bar moves in one step. It never runs past what has really loaded, and never jumps. */
export function advance(shown: number, loaded: number, dt: number) {
  if (loaded >= 1) return Math.min(1, shown + dt / 1.3);
  return shown + Math.max(0, loaded - shown) * (1 - Math.exp(-1.6 * dt));
}

/** Seconds from everything being ready to the door being fully open. */
export const OPENING = 2;

export type Words = { loading: string; opening: string; aboard: string; checking: string; cleared: string; name: string; handle: string };
type Moment = {
  g: CanvasRenderingContext2D; wide: number; tall: number; sharp: number;
  /** Seconds since it began, how much has loaded, and seconds since that finished. */
  time: number; loaded: number; open: number;
  words: Words; logo: HTMLImageElement; face?: HTMLImageElement;
};

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = (a: number, b: number, amount: number) => a + (b - a) * amount;
const soft = (now: number, from: number, to: number) => { const x = clamp((now - from) / (to - from)); return x * x * (3 - 2 * x); };
const settle = (now: number, from: number, to: number) => 1 - (1 - clamp((now - from) / (to - from))) ** 4;
const heave = (now: number, from: number, to: number) => { const x = clamp((now - from) / (to - from)); return x < 0.5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2; };
const FONT = 'Manrope, system-ui, sans-serif', LIGHT = '#f6f8ff', HALO = '#cfdcff';

let shapes: { arm: Path2D; bar: Path2D } | undefined;
/** The Riftn mark, in the pieces its two doors carry. */
function mark(g: CanvasRenderingContext2D, x: number, y: number, tall: number, fill: string, glow = 0, drop = 0) {
  shapes ??= {
    arm: new Path2D('M878 1412C640 1345 507 1180 507 990V504H597C640 508 667 545 667 585V980C667 1090 740 1190 840 1232C868 1250 878 1280 878 1310Z'),
    bar: new Path2D('M882 838V300C882 262 912 238 950 238H1047V776C1047 814 1015 838 978 838Z'),
  };
  const size = tall / 1175;
  g.fillStyle = fill; g.shadowColor = HALO; g.shadowBlur = glow;
  for (const [path, side, lift] of [[shapes.arm, 1, 0], [shapes.arm, -1, 0], [shapes.bar, 1, drop]] as const) {
    g.save(); g.translate(x, y + lift); g.scale(size * side, size); g.translate(-956.5, -825); g.fill(path); g.restore();
  }
  g.shadowBlur = 0;
}
/** The dome's outline, right-hand half from the floor up, as in station.ts. */
const dome = [[0.89, 1], [1, 0.67], [1, 0.09], [0.91, -0.4], [0.65, -0.8], [0.26, -1]];
/** One of the dome's frames. */
function frame(x: number, y: number, w: number, h: number) {
  const path = new Path2D();
  [...dome.map(([a, b]) => [-a, b]), ...[...dome].reverse()].forEach(([a, b], i) => path[i ? 'lineTo' : 'moveTo'](x + a * w, y + b * h));
  path.closePath();
  return path;
}
/** Night over the glass: the same stars every time. */
function stars({ g, wide, tall, time }: Moment, strength: number, foot = 0.6) {
  g.fillStyle = '#e1ecff';
  const before = g.globalAlpha;
  for (let i = 0; i < 90; i++) {
    const a = Math.sin(i * 91.7) * 43758.5453, b = Math.sin(i * 47.3) * 24634.6345, x = a - Math.floor(a), y = b - Math.floor(b);
    g.globalAlpha = before * strength * (0.25 + 0.55 * ((i * 7) % 10) / 10) * (0.8 + 0.2 * Math.sin(time * 1.4 + i)) * (1 - y * 0.75);
    g.beginPath(); g.arc(x * wide, y * tall * foot, 0.7 + (i % 4) * 0.36, 0, 7); g.fill();
  }
  g.globalAlpha = before;
}
/** The curved screen at the back of the room. */
function screen(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, on: number, sharp: number) {
  const path = new Path2D(), top = h * 0.86, r = h * 0.12;
  path.moveTo(x - w + r, y - h); path.quadraticCurveTo(x, y - top + h * 0.12, x + w - r, y - h); path.quadraticCurveTo(x + w, y - h, x + w, y - h + r);
  path.lineTo(x + w, y + h - r); path.quadraticCurveTo(x + w, y + h, x + w - r, y + h); path.quadraticCurveTo(x, y + top - h * 0.12, x - w + r, y + h);
  path.quadraticCurveTo(x - w, y + h, x - w, y + h - r); path.lineTo(x - w, y - h + r); path.quadraticCurveTo(x - w, y - h, x - w + r, y - h); path.closePath();
  const glass = g.createLinearGradient(x - w, y - h, x + w, y + h);
  glass.addColorStop(0, `rgba(38,92,112,${0.18 + 0.5 * on})`); glass.addColorStop(0.55, `rgba(18,28,48,${0.3 + 0.55 * on})`); glass.addColorStop(1, `rgba(74,54,120,${0.18 + 0.5 * on})`);
  g.fillStyle = glass; g.fill(path);
  g.lineWidth = Math.max(1, h * 0.014); g.strokeStyle = `rgba(150,226,255,${0.18 + 0.75 * on})`; g.shadowColor = '#7fdcff'; g.shadowBlur = 18 * on * sharp; g.stroke(path); g.shadowBlur = 0;
}
function brand({ g, logo }: Moment, x: number, y: number, w: number) {
  if (logo.complete && logo.naturalWidth) g.drawImage(logo, x, y, w, w * 213 / 976);
}
function say({ g, wide }: Moment, text: string, y: number, size: number, color = '#dfe7f7') {
  g.font = `600 ${size}px ${FONT}`; g.textAlign = 'center'; g.fillStyle = color; g.fillText(text, wide / 2, y, wide * 0.86); g.textAlign = 'left';
}

/** A. The doors of the dome, with the mark for a lock. A ring of light closes round it, and they slide apart. */
function airlock(moment: Moment) {
  const { g, wide, tall, sharp, time, loaded, open, words } = moment;
  const phone = wide < tall, middle = wide / 2, y = tall * 0.47, lock = phone ? Math.min(150, wide * 0.38) : Math.min(190, tall * 0.26);
  const apart = heave(open, 0.5, 1.75) * (middle + 70), knock = open > 0.1 ? Math.exp(-(open - 0.1) * 9) * 3 : 0;
  for (const side of [-1, 1]) {
    g.save(); g.translate(side * (apart + knock), 0);
    g.beginPath(); g.rect(side < 0 ? -80 : middle, 0, middle + 80, tall); g.clip();
    const metal = g.createLinearGradient(side < 0 ? 0 : wide, 0, middle, 0);
    metal.addColorStop(0, '#0b1019'); metal.addColorStop(1, '#222b3b'); g.fillStyle = metal; g.fillRect(-80, 0, wide + 160, tall);
    const cut = phone ? 70 : 120, edge = phone ? 26 : 54;
    [[0.045, 0.27], [0.3, 0.71], [0.74, 0.955]].forEach(([from, to], i) => {
      const top = tall * from, foot = tall * to, outer = side < 0 ? edge : wide - edge, inner = middle + side * (i === 1 ? lock * 0.8 : phone ? 34 : 70);
      const plate = new Path2D();
      plate.moveTo(outer, top); plate.lineTo(inner, top); plate.lineTo(inner, foot - cut / 2); plate.lineTo(inner + side * cut / 2, foot); plate.lineTo(outer, foot); plate.closePath();
      const shine = g.createLinearGradient(0, top, 0, foot);
      shine.addColorStop(0, '#36425a'); shine.addColorStop(0.07, '#1d2636'); shine.addColorStop(1, '#121927');
      g.fillStyle = shine; g.fill(plate); g.lineWidth = 1.5; g.strokeStyle = '#4a576f'; g.stroke(plate);
      const slot = outer - side * 30, height = (foot - top) * 0.52, base = (top + foot) / 2 + height / 2, full = height * clamp(loaded * 3 - (2 - i));
      g.fillStyle = '#0a0f18'; g.fillRect(slot - 3, base - height, 6, height);
      g.fillStyle = LIGHT; g.shadowColor = HALO; g.shadowBlur = 14 * sharp; g.fillRect(slot - 1.5, base - full, 3, full); g.shadowBlur = 0;
    });
    g.fillStyle = '#03050a'; g.fillRect(middle - 2.5, 0, 5, tall);
    // The lock is cut in two with the doors.
    g.beginPath(); g.arc(middle, y, lock * 1.06, 0, 7); g.fillStyle = '#0a0f19'; g.fill(); g.lineWidth = 10; g.strokeStyle = '#39455b'; g.stroke();
    const turned = heave(open, 0.05, 0.55) * Math.PI / 4;
    g.lineWidth = 16; g.strokeStyle = '#64728c';
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + turned; g.beginPath(); g.arc(middle, y, lock * 1.06, a - 0.09, a + 0.09); g.stroke(); }
    g.lineWidth = 4; g.strokeStyle = '#1d2636'; g.beginPath(); g.arc(middle, y, lock * 0.9, 0, 7); g.stroke();
    if (loaded > 0.002) {
      g.strokeStyle = LIGHT; g.shadowColor = HALO; g.shadowBlur = 16 * sharp;
      g.beginPath(); g.arc(middle, y, lock * 0.9, Math.PI / 2 - Math.PI * loaded, Math.PI / 2 + Math.PI * loaded); g.stroke(); g.shadowBlur = 0;
    }
    const lit = soft(open, 0, 0.2), drop = mix(-lock * 0.16, 0, soft(loaded, 0.94, 1)), breath = 0.5 + 0.5 * Math.sin(time * 2.6);
    mark(g, middle, y, lock * 0.95, `rgb(${mix(120, 158, breath)},${mix(132, 171, breath)},${mix(156, 196, breath)})`, 0, drop);
    if (lit) { g.globalAlpha = lit; mark(g, middle, y, lock * 0.95, '#fff', 22 * sharp, drop); g.globalAlpha = 1; }
    g.restore();
  }
  // The arch the doors stand in, with the night above it. You walk through it as they open.
  const step = 1 + heave(open, 0.6, 1.8) * 1.1, w = (phone ? 0.74 : 0.485) * wide * step, h = tall * 0.5 * step, cy = tall * 0.53, arch = 1 - soft(open, 1.1, 1.7);
  if (arch) {
    g.globalAlpha = arch;
    const outside = new Path2D(); outside.rect(0, 0, wide, tall); outside.addPath(frame(middle, cy, w, h));
    g.save(); g.clip(outside, 'evenodd');
    const night = g.createLinearGradient(0, 0, 0, tall); night.addColorStop(0, '#04080f'); night.addColorStop(1, '#0a2230'); g.fillStyle = night; g.fillRect(0, 0, wide, tall);
    stars(moment, 1); g.restore();
    g.lineJoin = 'round';
    for (const [thick, color, shrink] of [[phone ? 20 : 30, '#1d2636', 1], [phone ? 9 : 13, '#9aa6ba', 0.985]] as const) { g.lineWidth = thick; g.strokeStyle = color; g.stroke(frame(middle, cy, w * shrink, h * shrink)); }
    g.lineWidth = 3; g.strokeStyle = LIGHT; g.shadowColor = HALO; g.shadowBlur = 16 * sharp; g.stroke(frame(middle, cy, w * 0.965, h * 0.965)); g.shadowBlur = 0;
    g.globalAlpha = 1;
  }
  const spill = soft(open, 0.15, 0.55) * (1 - soft(open, 1, 1.6));
  if (spill) {
    const light = g.createLinearGradient(middle - apart - 90, 0, middle + apart + 90, 0);
    light.addColorStop(0, '#ebf2ff00'); light.addColorStop(0.5, `rgba(235,242,255,${0.6 * spill})`); light.addColorStop(1, '#ebf2ff00');
    g.globalCompositeOperation = 'lighter'; g.fillStyle = light; g.fillRect(middle - apart - 90, 0, 2 * apart + 180, tall); g.globalCompositeOperation = 'source-over';
  }
  const width = phone ? 150 : 180, below = y + lock * 1.06 + (phone ? 34 : 30);
  g.globalAlpha = 1 - soft(open, 0.3, 0.6);
  brand(moment, middle - width / 2, below, width);
  say(moment, loaded < 1 ? words.opening : words.aboard, below + width * 0.22 + 28, phone ? 14 : 15);
  g.globalAlpha = 1;
}

/** B. The dome lights up frame by frame down to the screen at the back, and then you fly through it. */
function lights(moment: Moment) {
  const { g, wide, tall, sharp, time, loaded, open, words } = moment;
  const phone = wide < tall, x = wide / 2, y = tall * (phone ? 0.47 : 0.5), count = 5, fly = clamp((open - 0.15) / 1.35) ** 2.4, gone = 1 - soft(open, 0.9, 1.45);
  g.globalAlpha = gone; g.fillStyle = '#04060b'; g.fillRect(0, 0, wide, tall);
  const haze = g.createRadialGradient(x, y, 0, x, y, Math.max(wide, tall) / 2);
  haze.addColorStop(0, `rgba(40,86,110,${0.1 + 0.5 * loaded})`); haze.addColorStop(1, 'rgba(4,6,11,0)'); g.fillStyle = haze; g.fillRect(0, 0, wide, tall);
  stars(moment, 0.35 + 0.65 * loaded);
  const travelled = Math.sin(time * 0.6) * 0.05 + fly * 2.95, base = phone ? 0.5 * tall : 0.6 * wide, gap = 0.45;
  // The screen stands behind the last frame and fits inside it, so no frame ever crosses it.
  const far = 1 + (count - 1) * gap, closer = far / (far + 0.12 - travelled), sw = base / far * 0.8, lit = soft(loaded, 0, 0.5);
  screen(g, x, y + sw * 0.05 * closer, sw * closer, sw * 0.42 * closer, lit, sharp);
  g.lineJoin = 'round';
  for (let i = count - 1; i >= 0; i--) {
    const away = i * gap + 1 - travelled;
    if (away < 0.06) continue;
    const near = 1.02 / away, w = (phone ? 0.5 * tall : 0.6 * wide) * near, h = tall * 0.6 * near, start = 0.08 + (count - 1 - i) / count * 0.84;
    const on = soft(loaded, start, start + 0.08), glow = on * (on < 1 ? 0.75 + 0.25 * Math.sin(time * 14 + i) : 1);
    g.globalAlpha = clamp((away - 0.06) / 0.4) * gone;
    g.lineWidth = 30 * near; g.strokeStyle = `rgb(${mix(9, 38, on)},${mix(13, 47, on)},${mix(21, 64, on)})`; g.stroke(frame(x, y, w, h));
    g.lineWidth = Math.max(0.6, 12 * near); g.strokeStyle = `rgb(${mix(16, 150, glow)},${mix(22, 162, glow)},${mix(32, 182, glow)})`; g.stroke(frame(x, y, w * 0.965, h * 0.965));
    if (on) {
      g.lineWidth = Math.max(0.8, 3.6 * near); g.strokeStyle = `rgba(246,248,255,${glow})`; g.shadowColor = HALO; g.shadowBlur = Math.min(40, 18 * near) * sharp;
      g.stroke(frame(x, y, w * 0.94, h * 0.94)); g.shadowBlur = 0;
    }
  }
  const width = Math.min(phone ? 170 : 270, sw * 1.15) * closer;
  g.globalAlpha = settle(time, 0.1, 0.7) * (1 - soft(open, 0.2, 0.55)) * mix(0.5, 1, loaded);
  brand(moment, x - width / 2, y - width * 0.13, width);
  say(moment, words.loading, y + width * 0.17 + 12, phone ? 13 : 15);
  g.globalAlpha = 1;
}

/** C. Your own pass drops in, is scanned while everything loads, and lets you in. */
function pass(moment: Moment) {
  const { g, wide, tall, sharp, time, loaded, open, words, face } = moment;
  const phone = wide < tall, x = wide / 2, w = Math.min(phone ? 248 : 290, tall * 0.42), h = w * 1.46, top = tall * (phone ? 0.2 : 0.13);
  const ok = soft(open, 0, 0.2), leave = heave(open, 0.8, 1.55), gone = 1 - soft(open, 0.9, 1.45), green = (from: number, to: number) => mix(from, to, ok);
  g.globalAlpha = gone;
  const wall = g.createRadialGradient(x, tall / 2, 0, x, tall / 2, Math.max(wide, tall) * 0.7);
  wall.addColorStop(0, '#16303f'); wall.addColorStop(1, '#04080f'); g.fillStyle = wall; g.fillRect(0, 0, wide, tall);
  stars(moment, 0.9 * gone);
  g.lineJoin = 'round';
  ['#151d2b', '#2c374a', `rgba(${green(246, 120)},${green(248, 255)},${green(255, 190)},${green(0.3, 0.9)})`].forEach((color, i) => {
    g.lineWidth = [16, 8, 2][i]; g.strokeStyle = color; g.stroke(frame(x, tall * 0.53, wide * (phone ? 0.62 : 0.4) - i * 7, tall * 0.47 - i * 7));
  });
  g.globalAlpha = 1;
  g.save(); g.translate(x, -40); g.rotate(Math.sin(time * 3.1) * 0.11 * Math.exp(-time * 0.75)); g.translate(0, 40 - tall * (1 - settle(time, 0, 0.9)) - leave * tall * 1.15);
  g.strokeStyle = '#e9eefb'; g.lineWidth = 11;
  g.beginPath(); for (const side of [-46, 46]) { g.moveTo(side, -60 - tall); g.lineTo(0, top - 14); } g.stroke();
  const slab = (left: number, up: number, width: number, height: number, round: number) => { g.beginPath(); g.roundRect(left, up, width, height, round); };
  g.fillStyle = '#c4cad3'; slab(-15, top - 24, 30, 30, 6); g.fill(); g.fillStyle = '#7d889c'; slab(-9, top - 6, 18, 14, 4); g.fill();
  const card = g.createLinearGradient(-w / 2, top, w / 2, top + h);
  card.addColorStop(0, '#39445a'); card.addColorStop(0.45, '#1a2232'); card.addColorStop(1, '#101622');
  g.shadowColor = '#000b'; g.shadowBlur = 40 * sharp; g.shadowOffsetY = 16 * sharp; g.fillStyle = card; slab(-w / 2, top, w, h, 22); g.fill(); g.shadowBlur = g.shadowOffsetY = 0;
  g.lineWidth = 1.5; g.strokeStyle = '#8c9ab4'; g.stroke(); g.fillStyle = '#070a11'; slab(-24, top + 12, 48, 8, 4); g.fill();
  g.save(); slab(-w / 2, top, w, h, 22); g.clip();
  const left = -w * 0.4, size = w * 0.56, y = top + w * 0.34;
  brand(moment, left, top + w * 0.13, w * 0.527);
  g.save(); slab(left, y, size, size, 18); g.clip();
  if (face?.complete && face.naturalWidth) {
    const side = Math.min(face.naturalWidth, face.naturalHeight);
    g.drawImage(face, (face.naturalWidth - side) / 2, (face.naturalHeight - side) / 2, side, side, left, y, size, size);
  } else {
    const tint = g.createLinearGradient(left, y, left + size, y + size);
    tint.addColorStop(0, '#6f7ff0'); tint.addColorStop(1, '#2b5f86'); g.fillStyle = tint; g.fillRect(left, y, size, size);
    g.font = `800 ${size * 0.5}px ${FONT}`; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText((words.name.match(/[\p{L}\p{N}]/u)?.[0] ?? 'R').toUpperCase(), left + size / 2, y + size * 0.68); g.textAlign = 'left';
  }
  g.restore();
  mark(g, w * 0.3, y + size / 2, size * 0.52, '#ffffff20');
  g.fillStyle = '#fff'; g.font = `800 ${w * 0.105}px ${FONT}`; g.fillText(short(g, words.name, w * 0.8), left, y + size + w * 0.155);
  g.fillStyle = '#a9b6cd'; g.font = `600 ${w * 0.056}px ${FONT}`; g.fillText(short(g, words.handle, w * 0.8), left, y + size + w * 0.245);
  const line = top + h - w * 0.13;
  g.fillStyle = '#ffffff18'; slab(left, line, w * 0.8, 7, 4); g.fill();
  if (loaded > 0.01) {
    g.fillStyle = `rgb(${green(246, 93)},${green(248, 255)},${green(255, 168)})`; g.shadowColor = ok ? '#5dffa8' : HALO; g.shadowBlur = 14 * sharp;
    slab(left, line, w * 0.8 * loaded, 7, 4); g.fill(); g.shadowBlur = 0;
  }
  if (time > 0.8 && loaded < 1) {
    const at = top + h * (0.5 + 0.5 * Math.sin((time - 0.8) * 3.6 - 1.57)), beam = g.createLinearGradient(0, at - 46, 0, at + 46);
    beam.addColorStop(0, '#bcd2ff00'); beam.addColorStop(0.5, '#dbe7ff66'); beam.addColorStop(1, '#bcd2ff00');
    g.fillStyle = beam; g.fillRect(-w / 2, at - 46, w, 92); g.fillStyle = '#fff'; g.fillRect(-w / 2, at - 1, w, 2);
  }
  const wash = ok * (1 - soft(open, 0.2, 0.6));
  if (wash) { g.fillStyle = `rgba(93,255,168,${0.26 * wash})`; g.fillRect(-w / 2, top, w, h); }
  g.restore(); g.restore();
  g.globalAlpha = soft(time, 0.6, 1) * (1 - soft(open, 0.75, 0.95));
  say(moment, loaded < 1 ? words.checking : words.cleared, top + h + (phone ? 60 : 56), phone ? 17 : 18, ok > 0.5 ? '#9dffcb' : undefined);
  g.globalAlpha = 1;
}
/** A long name ends in dots before it leaves the card. */
function short(g: CanvasRenderingContext2D, text: string, room: number) {
  if (g.measureText(text).width <= room) return text;
  const letters = [...text];
  while (letters.length > 1 && g.measureText(letters.join('') + '…').width > room) letters.pop();
  return letters.join('') + '…';
}

const ways: Record<Way, (moment: Moment) => void> = { airlock, lights, pass };
export function draw(way: Way, moment: Moment) {
  const { g, wide, tall, sharp } = moment;
  g.setTransform(sharp, 0, 0, sharp, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, wide, tall);
  ways[way](moment);
}
