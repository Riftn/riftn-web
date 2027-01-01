/** Scoreboard artwork and picking share the same coordinates, including in the reflected scene. */
export type Sight = '' | 'near' | 'far';
export interface MarqueeRow { rank: number; name: string; value: string; avatar?: string; badge?: string }
/** One game's page. */
export interface Marquee {
  id: string;
  title: string;
  /** The game's own logo stands where the title would. */
  logo?: string;
  /** From far away, or on a phone, only the top 3 fit in letters big enough to read. */
  big?: boolean;
  /** More pages to turn to. */
  turns?: boolean;
  rows: MarqueeRow[];
}
/** What a click on an arrow picks, in place of a game. */
export const PREVIOUS = '<', NEXT = '>';
export type Pictures = (src: string | undefined) => HTMLImageElement | null | undefined;

export const panelWidth = 2048, panelHeight = 464;
const top = 150, rowsHeight = 240, left = 210, right = panelWidth - left;
const TOP = 3;
const amber = '#ffaa34', gold = '#ffca28', cream = '#fff0d6';
const PLACES = ['#ffca28', '#d6dbe6', '#e0935a'];
type Pen = CanvasRenderingContext2D;

export function pickedScore(sign: Marquee, u: number) {
  const x = u * panelWidth;
  return !sign.turns ? sign.id : x < left ? PREVIOUS : x > right ? NEXT : sign.id;
}

function tube(p: Pen, x: number, y: number, w: number, h: number) {
  p.save();
  p.shadowBlur = 16;
  p.shadowColor = '#ff7900';
  p.fillStyle = amber;
  p.fillRect(x - 2, y - 2, w + 4, h + 4);
  p.fillStyle = '#fff5cc';
  p.fillRect(x, y, w, h);
  p.restore();
}

function casing(p: Pen) {
  const outline = new Path2D('M92 88 H309 L385 12 H1663 L1739 88 H1956 L2040 160 V376 L1960 456 H88 L8 376 V160 Z');
  const steel = p.createLinearGradient(0, 0, 0, panelHeight);
  ['#ffd4ae','#50515f','#181827','#8b6246','#292333','#100e15','#be8551'].forEach((colour, i) => steel.addColorStop(i / 6, colour));
  p.lineJoin = 'round';
  p.fillStyle = '#100d12';
  p.fill(outline);
  for (const [width, ink] of [[15, steel], [5, '#251921'], [2, '#ffc586']] as const) {
    p.strokeStyle = ink; p.lineWidth = width; p.stroke(outline);
  }
  p.fillStyle = '#08070b';
  p.fillRect(76, top, panelWidth - 152, rowsHeight);
  tube(p, 96, 423, 1856, 6);
  for (const right of [false, true]) {
    p.save();
    if (right) { p.translate(panelWidth, 0); p.scale(-1, 1); }
    tube(p, 96, 115, 214, 5);
    tube(p, 33, 217, 14, 111);
    for (const y of [190, 348]) {
      p.fillStyle = steel;
      p.fillRect(22, y, 35, 18);
    }
    for (const [x,y] of [[54,146],[62,394],[334,96],[395,39]]) {
      p.fillStyle = '#d59968'; p.beginPath(); p.arc(x,y,6,0,Math.PI*2); p.fill();
      p.fillStyle = '#16131b'; p.fillRect(x-4,y-2,8,4);
    }
    p.restore();
  }
}

function trophy(p: Pen) {
  const rows = ['...#########...','.#############.','##.#++#####+.##','##.#++#####+.##','.###++#####.##.','..###########..','...#######.#...','....#######....','......###......','.......#.......','.....#####.....','....#######....'];
  rows.forEach((s,y) => Array.from(s).forEach((v,x) => {
    if (v !== '.') {
      p.fillStyle = v === '+' ? '#ffface' : x < 8 ? '#ffdb35' : '#ff9d14';
      p.fillRect(497 + x * 7, 37 + y * 7, 7, 7);
    }
  }));
}

const letters = (p: Pen, size: number) => { p.font = `${size}px "Arcade score", Manrope, monospace`; };
/** Cut to the room there is rather than squeezed into it. */
function fitted(p: Pen, words: string, room: number) {
  if (p.measureText(words).width <= room) return words;
  const all = Array.from(words);
  while (all.length > 1 && p.measureText(all.join('').trimEnd() + '…').width > room) all.pop();
  return all.join('').trimEnd() + '…';
}

function arrow(p: Pen, x: number, way: number) {
  const y = top + rowsHeight / 2;
  p.save();
  p.lineWidth = 16; p.lineCap = p.lineJoin = 'round';
  p.strokeStyle = amber; p.shadowBlur = 16; p.shadowColor = '#ff7900';
  p.beginPath(); p.moveTo(x - 18 * way, y - 44); p.lineTo(x + 18 * way, y); p.lineTo(x - 18 * way, y + 44); p.stroke();
  p.restore();
}

/** The top 3: place, face, name, badge, score. */
function leader(p: Pen, row: MarqueeRow, index: number, big: boolean, end: number, pictures: Pictures) {
  const high = rowsHeight / TOP, y = top + high * (index + .5), side = 70, size = big ? 58 : 40;
  letters(p, size);
  p.textAlign = 'center'; p.fillStyle = PLACES[index];
  p.fillText(String(row.rank), left + 22, y + 4);
  const x = left + (big ? 72 : 62);
  p.save();
  p.beginPath(); p.roundRect(x, y - side / 2, side, side, side * .2); p.clip();
  p.fillStyle = '#2a2433'; p.fillRect(x, y - side / 2, side, side);
  const face = pictures(row.avatar);
  if (face) {
    const grow = Math.max(side / face.width, side / face.height), w = face.width * grow, h = face.height * grow;
    p.drawImage(face, x + (side - w) / 2, y - h / 2, w, h);
  } else {
    p.fillStyle = cream; letters(p, 36);
    p.fillText((Array.from(row.name)[0] ?? '').toUpperCase(), x + side / 2, y + 4);
  }
  p.restore();
  letters(p, size);
  p.textAlign = 'right'; p.fillStyle = cream;
  p.fillText(row.value, end, y + 4);
  const start = x + side + 24, mark = size * 1.05, badge = pictures(row.badge);
  const name = fitted(p, row.name.toUpperCase(), end - p.measureText(row.value).width - 30 - start - (badge ? mark + 14 : 0));
  p.textAlign = 'left'; p.fillStyle = gold;
  p.fillText(name, start, y + 4);
  if (badge) {
    const grow = mark / Math.max(badge.width, badge.height), w = badge.width * grow, h = badge.height * grow;
    p.drawImage(badge, start + p.measureText(name).width + 14, y - h / 2, w, h);
  }
}

export function paintMarquee(p: Pen, sign: Marquee, pictures: Pictures = () => null) {
  p.clearRect(0, 0, panelWidth, panelHeight);
  casing(p);
  p.textBaseline = 'middle';
  const logo = pictures(sign.logo);
  if (logo) {
    const grow = Math.min(124 / logo.height, 1080 / logo.width), w = logo.width * grow, h = logo.height * grow;
    p.drawImage(logo, (panelWidth - w) / 2, 82 - h / 2, w, h);
  } else if (!sign.logo || logo === null) {
    if (!sign.logo) trophy(p);
    p.fillStyle = cream;
    p.textAlign = 'center';
    letters(p, 82);
    p.fillText(sign.title.toUpperCase(), sign.logo ? 1024 : 1084, 87, 906);
  }
  if (sign.turns) { arrow(p, 140, -1); arrow(p, panelWidth - 140, 1); }
  if (!sign.rows.length) {
    p.fillStyle = '#ffffff19';
    for (let i = 0; i < TOP; i++) p.fillRect(left + 62, top + 24 + i * 80, 640, 32);
  }
  const rest = sign.big ? [] : sign.rows.slice(TOP, 13);
  const end = rest.length ? 1130 : right - 10;
  sign.rows.slice(0, TOP).forEach((row, i) => leader(p, row, i, !!sign.big || !rest.length, end, pictures));
  if (rest.length) {
    p.fillStyle = '#ce986680';
    p.fillRect(1164, top + 10, 2, rowsHeight - 20);
    // The pixel letters are too wide for ten names here.
    p.font = '600 32px Manrope, sans-serif';
    rest.forEach((row, i) => {
      const x = 1196 + (i > 4 ? 330 : 0), y = top + rowsHeight / 5 * (i % 5 + .5);
      p.textAlign = 'right'; p.fillStyle = '#b9a58c';
      p.fillText(String(row.rank), x + 34, y + 3);
      p.textAlign = 'left'; p.fillStyle = cream;
      p.fillText(fitted(p, row.name, 262), x + 50, y + 3);
    });
  }
  p.fillStyle = 'rgba(0,0,0,.14)';
  for (let y = top; y < top + rowsHeight; y += 4) p.fillRect(78, y, panelWidth - 156, 1);
}
