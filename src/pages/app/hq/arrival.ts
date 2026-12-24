/** Two ways into HQ: a vault door, and your own pass being scanned. */
export const arrivals = ['vault', 'pass'] as const;
export type Way = typeof arrivals[number];

const TURN = 'riftn.hqArrival';
/** The next one each time, in order, starting again after the last. */
export function nextWay(): Way {
  let turn = 0;
  try { turn = (Number(localStorage.getItem(TURN)) || 0) % arrivals.length; localStorage.setItem(TURN, String(turn + 1)); } catch { /* The first one, then. */ }
  return arrivals[turn];
}

/** How far the light moves in one step. It never runs past what has really loaded, and never jumps. */
export function advance(shown: number, loaded: number, dt: number) {
  if (loaded >= 1) return Math.min(1, shown + dt / 1.3);
  return shown + Math.max(0, loaded - shown) * (1 - Math.exp(-1.6 * dt));
}

/** Seconds from everything being ready to the way in being fully open. */
export const OPENING = 2;

export type Words = { opening: string; aboard: string; checking: string; cleared: string; name: string; handle: string };
const FONT = 'Manrope, system-ui, sans-serif';

/** A long name ends in dots before it leaves the card. */
function short(g: CanvasRenderingContext2D, text: string, room: number) {
  if (g.measureText(text).width <= room) return text;
  const letters = [...text];
  while (letters.length > 1 && g.measureText(letters.join('') + '…').width > room) letters.pop();
  return letters.join('') + '…';
}

const arm = 'M878 1412C640 1345 507 1180 507 990V504H597C640 508 667 545 667 585V980C667 1090 740 1190 840 1232C868 1250 878 1280 878 1310Z', bar = 'M882 838V300C882 262 912 238 950 238H1047V776C1047 814 1015 838 978 838Z';
function mark(g: CanvasRenderingContext2D, x: number, y: number, tall: number, fill: string) {
  const size = tall / 1175; g.fillStyle = fill;
  for (const [path, side] of [[arm, 1], [arm, -1], [bar, 1]] as const) { g.save(); g.translate(x, y); g.scale(size * side, size); g.translate(-956.5, -825); g.fill(new Path2D(path)); g.restore(); }
}

/** Everything with letters or your picture in it, drawn once: the mark or the pass on the left, the two captions on the right. */
export function artwork(way: Way, words: Words, logo?: HTMLImageElement, face?: HTMLImageElement) {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d'); canvas.width = 2048; canvas.height = 1024;
  if (!g) return canvas;
  [way === 'vault' ? words.opening : words.checking, way === 'vault' ? words.aboard : words.cleared].forEach((text, i) => {
    const middle = 1536, top = i * 256;
    if (way === 'vault' && logo) g.drawImage(logo, middle - 262, top + 18, 524, 524 * 248 / 1040);
    g.font = `700 ${way === 'vault' ? 54 : 68}px ${FONT}`; g.textAlign = 'center'; g.fillStyle = way === 'pass' && i ? '#a6ffd0' : '#e8eefb'; g.fillText(short(g, text, 960), middle, top + (way === 'vault' ? 216 : 150)); g.textAlign = 'left';
  });
  if (way === 'vault') {
    // Red holds the mark, green the same mark melted at the edges, which gives it its height.
    mark(g, 512, 512, 660, '#f00');
    g.save(); g.globalCompositeOperation = 'lighter'; g.shadowColor = '#0f0'; g.shadowOffsetX = 4096;
    g.beginPath(); g.rect(0, 0, 1024, 1024); g.clip();
    for (const blur of [10, 26]) { g.shadowBlur = blur; g.globalAlpha = 0.5; mark(g, 512 - 4096, 512, 660, '#0f0'); }
    g.restore();
    return canvas;
  }
  const x = 162, y = 12, w = 700, h = 1000, left = x + 70, inner = w - 140;
  const slab = g.createLinearGradient(x, y, x + w, y + h); slab.addColorStop(0, '#2b3854'); slab.addColorStop(0.42, '#121a2b'); slab.addColorStop(1, '#0a0f1a'); g.fillStyle = slab; g.fillRect(x, y, w, h);
  g.fillStyle = '#04060b'; g.beginPath(); g.roundRect(x + w / 2 - 62, y + 30, 124, 20, 10); g.fill();
  if (logo) g.drawImage(logo, left, y + 92, 380, 380 * 248 / 1040);
  mark(g, x + w - 112, y + 128, 84, '#ffffff');
  const size = inner, top = y + 206, room = 440;
  g.save(); g.beginPath(); g.roundRect(left, top, size, room, 44); g.clip();
  if (face) { const scale = Math.max(size / face.naturalWidth, room / face.naturalHeight), fw = face.naturalWidth * scale, fh = face.naturalHeight * scale; g.drawImage(face, left + (size - fw) / 2, top + (room - fh) / 2, fw, fh); }
  else {
    const tint = g.createLinearGradient(left, top, left + size, top + room); tint.addColorStop(0, '#7f8cff'); tint.addColorStop(0.5, '#4a63c8'); tint.addColorStop(1, '#1f7f93'); g.fillStyle = tint; g.fillRect(left, top, size, room);
    g.font = `800 270px ${FONT}`; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText((words.name.match(/[\p{L}\p{N}]/u)?.[0] ?? 'R').toUpperCase(), left + size / 2, top + 314); g.textAlign = 'left';
  }
  g.restore(); g.lineWidth = 3; g.strokeStyle = '#ffffff3d'; g.beginPath(); g.roundRect(left, top, size, room, 44); g.stroke();
  g.fillStyle = '#fff'; g.font = `800 76px ${FONT}`; g.fillText(short(g, words.name, inner), left, top + room + 100);
  g.fillStyle = '#b4c1d8'; g.font = `600 38px ${FONT}`; g.fillText(short(g, words.handle, inner), left, top + room + 164);
  return canvas;
}
