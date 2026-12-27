import type { TFunction } from 'i18next';
import qrcode from 'qrcode-generator';
import wordmark from '@/assets/riftn-wordmark-white.png';
import { formatCount } from '@/lib/format-count';
import { cdnImageSource, directMediaUrl } from '@/lib/media-url';
import { badgeImage } from '@/lib/staking-badges';
import { canvasBadgeRoom, drawCanvasBadge, loadCanvasBadge, type CanvasBadge } from '@/lib/name-badge-canvas';
import type { YearSlide, YearStat } from './year';
import { WORLDS } from './year-scenes';
import { markBar, markBox, markDial, markPicture, markWord, MONO, monoReady, YearWorld, type Box, type Marks } from './year-world';
import { badgeSpot, hourName, spent, yearLabels, yearWishes, yearWords, type YearVoice } from './year-words';

export const W = 1080;
const PAD = 72;
/** What a page is laid out on: a picture to post, or a frame of a video. A story puts its own buttons over the ends of a tall one, so those stay free. */
export interface Paper { h: number; top: number; foot: number }
const POST: Paper = { h: 1350, top: 0, foot: 0 };
export const FILM: Paper = { h: 1920, top: 130, foot: 190 };
const roomOf = ({ h, top, foot }: Paper) => h - top - foot;
/** Where a page starts, under the wordmark. */
const TOP = PAD + 100;

/** The dark squares of a link's QR code. */
export function qrModules(url: string) {
  const code = qrcode(0, 'M');
  code.addData(url);
  code.make();
  const n = code.getModuleCount();
  const dark: [number, number][] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (code.isDark(y, x)) dark.push([x, y]);
  return { n, dark };
}

/** The invite link the way a person reads it. */
export const inviteText = (url: string) => url.replace(/^https?:\/\//, '').replace(/[?#].*$/, '');

export function yearStatLabel(kind: YearStat['kind'], t: TFunction): string {
  switch (kind) {
    case 'hours': return t('year.cardHours', { defaultValue: 'Hours watched' });
    case 'lives': return t('year.cardLives', { defaultValue: 'Lives joined' });
    case 'ideas': return t('year.cardIdeas', { defaultValue: 'Ideas live' });
    case 'posts': return t('year.cardPosts', { defaultValue: 'Posts' });
    case 'views': return t('year.cardViews', { defaultValue: 'Top post views' });
  }
}

const TRY_MS = 6000;

/** Everywhere a picture can be read from: the small copy, the file it was made from, and that file straight from storage. */
export function pictureSources(src: string): string[] {
  const all = [...new Set([src, cdnImageSource(src), directMediaUrl(src)])];
  return all.length > 1 ? all : [src, src];
}

/** Loads what one shared picture is made of. `missed` turns true when something that may well exist didn't arrive. */
function loader() {
  const get = async (src: string | null | undefined): Promise<ImageBitmap | null> => {
    if (!src) return null;
    let unanswered = false;
    for (const [i, url] of pictureSources(src).entries()) {
      const stop = new AbortController();
      const timer = window.setTimeout(() => stop.abort(), TRY_MS);
      try {
        // Past the first try the browser's own copy is not trusted either.
        const res = await fetch(url, { signal: stop.signal, cache: i ? 'reload' : 'default' });
        if (res.ok) return await createImageBitmap(await res.blob());
        // Storage says 403 for a file that was never there: that one is simply not set.
        if (res.status !== 403 && res.status !== 404) unanswered = true;
      } catch {
        unanswered = true;
      } finally {
        window.clearTimeout(timer);
      }
    }
    if (unanswered) load.missed = true;
    return null;
  };
  const load = Object.assign(get, { missed: false });
  return load;
}

/** Pictures that went without a photo they should have had: good enough to look at, not to keep. */
const unfinished = new WeakSet<File>();

function cover(ctx: CanvasRenderingContext2D, img: ImageBitmap, x: number, y: number, w: number, h: number) {
  const k = Math.max(w / img.width, h / img.height);
  ctx.drawImage(img, (img.width - w / k) / 2, (img.height - h / k) / 2, w / k, h / k, x, y, w, h);
}

/** Someone's photo in a rounded square, or their first letter where there is none. */
function tile(ctx: CanvasRenderingContext2D, img: ImageBitmap | null, name: string, x: number, y: number, size: number, round = size * 0.2) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, round);
  ctx.clip();
  ctx.fillStyle = '#1c1c20';
  ctx.fillRect(x, y, size, size);
  if (img) cover(ctx, img, x, y, size, size);
  else {
    ctx.fillStyle = '#fff';
    ctx.font = `700 ${Math.round(size * 0.46)}px ${DIGITS}`;
    ctx.textAlign = 'center';
    ctx.fillText(([...name.replace(/^@/, '')][0] ?? '').toUpperCase(), x + size / 2, y + size * 0.53);
  }
  ctx.restore();
}

function fit(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  const chars = [...text];
  while (chars.length && ctx.measureText(chars.join('') + '…').width > width) chars.pop();
  return chars.join('').trimEnd() + '…';
}

/** Holds a badge's place while a line is measured. */
const SEAT = '\ue000\ue000';

/** Big digits keep the round face; everything read as text is set in the mono one. */
const DIGITS = 'Manrope, system-ui, sans-serif';
const fonts = () => Promise.all([monoReady(), document.fonts?.load(`800 40px ${DIGITS}`).catch(() => null)]);

export function sheet({ h, top }: Paper): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(0, top);
  ctx.textBaseline = 'middle';
  return ctx;
}

/** Something big on a page. With `t`, the seconds the page has been open, it moves. */
type Mark = (ctx: CanvasRenderingContext2D, t?: number) => void;
/** Pictures the marks are made of, and how the scene sits behind them. */
interface Backdrop { marks: Mark[]; faces: boolean; foot?: number; quiet: number; up: number; titled?: boolean }

/** How wide the scene thinks the picture is, and its middle when moved `up`. */
const spanOf = ({ h }: Paper) => Math.min(W, h * 0.62);
const middleOf = (paper: Paper, up: number, above: number) => roomOf(paper) / 2 - (up + above) * spanOf(paper);

/** A page before it is a picture: its world, what is marked on it, and its words. */
export interface LaidPage { type: YearSlide['type']; back: Backdrop; words: HTMLCanvasElement; paper: Paper; missed: boolean }

/** Sets the engine up for a page. */
export function stagePage(world: YearWorld, { type, back: { faces, quiet, up, titled }, paper }: LaidPage) {
  const { h, top, foot } = paper;
  const room = roomOf(paper);
  const from = (y: number) => 1 - (top + y) / h;
  world.hold = { spot: [0, 0], at: [0, up + (h / 2 - top - room / 2) / spanOf(paper)] };
  world.shade = [(foot + 0.17 * room) / h, Math.max((foot + 0.3 * room) / h, from(quiet) + 0.12), titled ? from(0.26 * room) : 1.1, titled ? from(0.16 * room) : 1.2];
  world.setup(type, W, h, faces ? 9 : 10, 1);
}

/** Everything big on a page, for the engine or for a plain canvas. */
export const pageMarks = ({ back, paper }: LaidPage, t?: number): Marks => ({
  foot: back.foot === undefined ? undefined : back.foot + paper.top,
  paint: ctx => {
    ctx.save();
    ctx.translate(0, paper.top);
    back.marks.forEach(m => m(ctx, t));
    ctx.restore();
  },
});

/** The dark behind the wordmark. */
export function shadeTop(out: CanvasRenderingContext2D, { top }: Paper) {
  const dark = out.createLinearGradient(0, -top, 0, 230);
  dark.addColorStop(0, 'rgba(0,0,0,0.85)');
  dark.addColorStop(1, 'rgba(0,0,0,0)');
  out.fillStyle = dark;
  out.fillRect(0, -top, W, 230 + top);
}

let engine: YearWorld | null | undefined;
/** The page's world with its marks, and the words on top. Without the engine the marks are plain shapes on black. */
async function pressed(page: LaidPage): Promise<HTMLCanvasElement> {
  const { paper } = page;
  engine ??= YearWorld.make();
  await engine?.prepare(page.type);
  const out = sheet(paper);
  out.fillStyle = '#000';
  out.fillRect(0, -paper.top, W, paper.h);
  try {
    if (!engine) throw new Error('No scene');
    stagePage(engine, page);
    engine.mark(pageMarks(page));
    engine.draw(0.3);
    // Copied once it is finished, or the whole app would stand still until it is.
    await engine.finished();
    out.drawImage(engine.canvas, 0, -paper.top);
  } catch {
    engine = null;
    page.back.marks.forEach(m => m(out));
  }
  shadeTop(out, paper);
  out.drawImage(page.words, 0, -paper.top);
  return out.canvas;
}

/** One at a time: they share the engine. */
let line: Promise<unknown> = Promise.resolve();
const press = (page: LaidPage) => {
  const picture = line.then(() => pressed(page));
  line = picture.catch(() => null);
  return picture;
};

async function toFile(page: LaidPage, name: string): Promise<File> {
  const canvas = await press(page);
  const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/png'));
  if (!blob) throw new Error('Picture not drawn');
  const file = new File([blob], name, { type: 'image/png' });
  if (page.missed) unfinished.add(file);
  return file;
}

/** The last page. */
async function layCard(card: Extract<YearSlide, { type: 'card' }>, who: YearFrame, paper: Paper): Promise<LaidPage> {
  const { t } = who;
  const ctx = sheet(paper);
  const font = (weight: number, size: number) => { ctx.font = `${weight} ${size}px ${MONO}`; };
  const load = loader();
  const [face, mark, badge] = await Promise.all([load(who.face), load(wordmark), loadCanvasBadge(who.badge ?? badgeImage(card.tier), load), fonts()]);
  const colour = WORLDS.card.tones[1];
  if (mark) ctx.drawImage(mark, PAD, PAD, (mark.width / mark.height) * 60, 60);
  // Everything else keeps its distances and sits in the middle of a taller page.
  const down = (roomOf(paper) - POST.h) / 2;
  ctx.translate(0, down);

  const row = 830;
  tile(ctx, face, who.name, PAD, row - 56, 112);
  ctx.fillStyle = '#fff';
  font(800, 54);
  const name = fit(ctx, who.name, W - PAD * 2 - 112 - 32 - canvasBadgeRoom(ctx, badge));
  ctx.fillText(name, PAD + 144, row);
  drawCanvasBadge(ctx, badge, PAD + 144 + ctx.measureText(name).width, row);

  const column = (W - PAD * 2) / 3;
  card.stats.forEach((s, i) => {
    ctx.fillStyle = '#fff';
    font(700, 68);
    ctx.fillText(formatCount(s.value), PAD + column * i, 970);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    font(500, 29);
    ctx.fillText(fit(ctx, yearStatLabel(s.kind, t), column - 24), PAD + column * i, 1032);
  });

  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(PAD, 1080, W - PAD * 2, 2);
  const { n, dark } = qrModules(card.invite);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.rect(PAD, 1114, 172, 172);
  ctx.fill();
  ctx.fillStyle = '#0b0b0c';
  const unit = 172 / (n + 4);
  for (const [x, y] of dark) ctx.fillRect(PAD + (x + 2) * unit, 1114 + (y + 2) * unit, unit + 0.4, unit + 0.4);
  ctx.fillStyle = '#fff';
  font(700, 40);
  const beside = PAD + 172 + 36;
  ctx.fillText(fit(ctx, t('year.join', { defaultValue: 'Join me on Riftn' }), W - beside - PAD), beside, 1172);
  ctx.fillStyle = colour;
  font(700, 32);
  ctx.fillText(fit(ctx, inviteText(card.invite), W - beside - PAD), beside, 1232);

  return {
    type: 'card', words: ctx.canvas, paper, missed: load.missed,
    back: {
      marks: [(c, at) => markWord(c, who.year, W / 2, 470 + down, `800 440px ${DIGITS}`, 'center', '-0.06em', at)],
      faces: false, quiet: 740 + down, up: 0.08,
    },
  };
}

/** Words over up to `most` lines, the last one cut short. */
function lines(ctx: CanvasRenderingContext2D, text: string, width: number, most: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const longer = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(longer).width > width) {
      out.push(line);
      line = word;
    } else line = longer;
  }
  if (line) out.push(line);
  if (out.length > most) out.splice(most - 1, out.length, out.slice(most - 1).join(' '));
  return out.map(l => fit(ctx, l, width));
}

/** Everyone or everything a page lists, for the picture of it. Chat counts stay private. */
function slideRows(slide: YearSlide, t: TFunction): { name: string; avatar: string | null; badge?: string | null; value: string; share: number }[] {
  switch (slide.type) {
    case 'people': return slide.people.map(p => ({ ...p, value: spent(p.minutes, t), share: 1 }));
    case 'likers': return slide.people.map(p => ({ ...p, value: formatCount(p.likes), share: p.likes / Math.max(1, slide.people[0].likes) }));
    case 'friends': return slide.people.map(p => ({ ...p, value: '', share: 1 }));
    case 'builds': return slide.ideas.map(i => ({ name: i.title, avatar: null, value: '', share: 1 }));
    default: return [];
  }
}

/** The small numbers under a page's words. Token amounts never go on a picture. */
function slideTotals(slide: YearSlide, t: TFunction): [string, string][] {
  const label = yearLabels(t);
  const all: [number | string, string][] = slide.type === 'hosted' ? [[slide.lives, label.lives], [spent(slide.minutes, t), label.onAir], [spent(slide.longest, t), label.longest]]
    : slide.type === 'reach' ? [[slide.views ? slide.likes : 0, label.likes], [slide.comments, label.comments], [slide.followers, label.followers]]
      : slide.type === 'fan' ? [[slide.likes, label.likes], [slide.comments, label.comments], [slide.lives, label.lives]]
        : slide.type === 'post' ? [[slide.likes, label.likes], [slide.comments, label.comments]]
          : [];
  return all.filter(([v]) => v !== 0).map(([v, l]) => [typeof v === 'number' ? formatCount(v) : v, l]);
}

export interface YearFrame extends YearVoice { face: string | null; badge?: string | null }

/** Lays a page out the way the viewer shows it. */
export async function layYearPage(slide: YearSlide, frame: YearFrame, paper: Paper = POST): Promise<LaidPage> {
  if (slide.type === 'card') return layCard(slide, frame, paper);
  const ctx = sheet(paper);
  const H = roomOf(paper);
  const SPAN = spanOf(paper);
  const font = (weight: number, size: number) => { ctx.font = `${weight} ${size}px ${MONO}`; };
  const colour = WORLDS[slide.type].tones[1];
  const words = yearWords(slide, frame);
  const rows = slideRows(slide, frame.t).slice(0, slide.type === 'builds' ? 3 : 5);
  const totals = slideTotals(slide, frame.t);
  const lead = slide.type === 'fan' || slide.type === 'stayed' ? slide.avatar
    : slide.type === 'people' || slide.type === 'friends' ? slide.people[0].avatar
      : slide.type === 'post' ? slide.picture
        : slide.type === 'badge' ? badgeImage(slide.steps[slide.steps.length - 1].tier)
          : slide.type === 'games' ? slide.games[0]?.cover ?? null : null;
  const named = slide.type === 'stayed' ? { name: slide.host, badge: slide.badge } : frame;
  const load = loader();
  const [[face, mark, hero, own, inTitle], faces, badges] = await Promise.all([
    Promise.all([load(frame.face), load(wordmark), load(lead), loadCanvasBadge(frame.badge, load), loadCanvasBadge(slide.type === 'fan' ? slide.badge : named.badge, load)]),
    Promise.all(rows.map(p => load(p.avatar))),
    Promise.all(rows.map(p => loadCanvasBadge(p.badge, load))),
    fonts(),
  ]);

  const back: Backdrop = { marks: [], faces: false, quiet: 0, up: slide.type === 'badge' ? 0.15 : 0.07 };
  const photo = (img: ImageBitmap | null, box: Box, tilt = 0) => {
    if (!img) return;
    back.faces = true;
    if (box[2] >= W) back.foot = box[1] + box[3];
    const side = back.marks.length % 2 ? -1 : 1;
    // Hangs loose and sways; one as wide as the page breathes instead.
    back.marks.push((c, t) => {
      if (t === undefined) return markPicture(c, img, box, tilt, 10);
      const [x, y, w, h] = box;
      const sway = Math.sin(t * 1.1 + side);
      const grow = w >= W ? 0.03 + 0.03 * Math.sin(t * 0.8) : 0;
      if (w >= W) markPicture(c, img, [x - (w * grow) / 2, y, w * (1 + grow), h], 0, 10);
      else markPicture(c, img, [x, y + sway * h * 0.012, w, h], tilt + side * sway * 0.012, 10);
    });
  };
  const right = (text: string, y: number) => { ctx.textAlign = 'right'; ctx.fillText(text, W - PAD, y); ctx.textAlign = 'left'; };

  // From the bottom up, so the words sit where they do on the page.
  const foot = H - PAD - 32;
  tile(ctx, face, frame.name, PAD, foot - 36, 72);
  ctx.fillStyle = '#fff';
  font(700, 34);
  const signed = fit(ctx, frame.name, 480);
  ctx.fillText(signed, PAD + 96, foot);
  drawCanvasBadge(ctx, own, PAD + 96 + ctx.measureText(signed).width, foot);
  ctx.fillStyle = colour;
  font(700, 32);
  right('riftn.com', foot);

  let y = foot - 104;
  if (totals.length) {
    totals.forEach(([value, name], i) => {
      const x = PAD + ((W - PAD * 2) / 3) * i;
      ctx.fillStyle = '#fff';
      font(700, 58);
      ctx.fillText(value, x, y - 50);
      ctx.fillStyle = 'rgba(255,255,255,0.84)';
      font(500, 28);
      ctx.fillText(fit(ctx, name, (W - PAD * 2) / 3 - 20), x, y);
    });
    y -= 150;
  }
  /** The big one, in characters as long as that can be read. */
  const loud = (text: string, most: number, badge: CanvasBadge | null = null) => {
    let size = most;
    const count = /^\d/.test(text);
    // A name keeps the face it has on its page.
    const least = slide.type === 'fan' ? 190 : 120;
    ctx.save();
    if ('letterSpacing' in ctx) ctx.letterSpacing = '-0.05em';
    const set = () => { ctx.font = `800 ${size}px ${count || size >= least ? DIGITS : MONO}`; };
    set();
    while (size > 80 && ctx.measureText(text).width + canvasBadgeRoom(ctx, badge) > W - PAD * 2) { size -= 10; set(); }
    // Arabic letters and long tails reach well past a capital's height, so the word makes room for its own.
    ctx.textBaseline = 'alphabetic';
    const half = ctx.measureText('0').actualBoundingBoxAscent / 2;
    const reach = ctx.measureText(text);
    ctx.textBaseline = 'middle';
    y -= Math.max(size * 0.36, half + reach.actualBoundingBoxDescent - 36);
    if (size >= least) {
      const at = y;
      back.marks.push((c, t) => markWord(c, text, PAD - size * 0.03, at, `800 ${size}px ${DIGITS}`, 'left', '-0.05em', t));
    } else {
      ctx.fillStyle = '#fff';
      const said = fit(ctx, text, W - PAD * 2 - canvasBadgeRoom(ctx, badge));
      ctx.fillText(said, PAD, y);
      drawCanvasBadge(ctx, badge, PAD + ctx.measureText(said).width, y);
    }
    ctx.restore();
    y -= Math.max(size * 0.36 + 40, reach.actualBoundingBoxAscent - half + 10);
  };
  const say = (big = words.big as number | string | null | undefined) => {
    if (words.detail) {
      font(500, 32);
      ctx.fillStyle = 'rgba(255,255,255,0.86)';
      for (const l of lines(ctx, words.detail, W - PAD * 2, 2).reverse()) { ctx.fillText(l, PAD, y); y -= 46; }
      y -= 14;
    }
    ctx.fillStyle = '#fff';
    font(700, 50);
    const spot = inTitle && slide.type !== 'fan' ? badgeSpot(words.title, named.name) : null;
    for (const l of lines(ctx, spot ? spot.join(SEAT) : words.title, W - PAD * 2, 2).reverse()) {
      const [before, after] = l.split(SEAT);
      ctx.fillText(before, PAD, y);
      if (after !== undefined) {
        const to = PAD + ctx.measureText(before).width;
        drawCanvasBadge(ctx, inTitle, to, y);
        ctx.fillText(after, to + canvasBadgeRoom(ctx, inTitle), y);
      }
      y -= 64;
    }
    back.quiet = y;
    if (big === undefined || big === null) return;
    const said = typeof big === 'number' ? [formatCount(big)] : big.length > 7 && big.split(' ').length === 2 ? big.split(' ').reverse() : [big];
    y -= 10;
    for (const l of said) loud(l, slide.type === 'post' ? 240 : said.length > 1 ? 300 : 430);
  };
  /** A list under the first of them. */
  const list = (from: number, plain = false) => {
    const rest = rows.slice(from);
    y -= rest.length * 96;
    if (rest.length) {
      ctx.fillStyle = 'rgba(0,0,0,0.78)';
      ctx.fillRect(PAD - 24, y + 12, W - PAD * 2 + 48, rest.length * 96);
    }
    rest.forEach((p, i) => {
      const mid = y + 96 * i + 60;
      if (!plain) tile(ctx, faces[i + from], p.name, PAD, mid - 38, 76);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      if (i) ctx.fillRect(PAD, mid - 48, W - PAD * 2, 2);
      ctx.fillStyle = '#fff';
      font(700, 34);
      const badge = badges[i + from];
      const called = fit(ctx, p.name, plain ? W - PAD * 2 : 600 - canvasBadgeRoom(ctx, badge));
      const x = PAD + (plain ? 0 : 104);
      ctx.fillText(called, x, mid);
      drawCanvasBadge(ctx, badge, x + ctx.measureText(called).width, mid);
      ctx.fillStyle = 'rgba(255,255,255,0.86)';
      font(600, 32);
      right(p.value, mid);
    });
    if (rest.length) y -= 30;
  };
  const first = () => {
    ctx.fillStyle = colour;
    font(700, 46);
    const beside = ctx.measureText(rows[0].value).width;
    ctx.fillStyle = '#fff';
    font(800, 92);
    const badge = canvasBadgeRoom(ctx, badges[0]);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '-0.05em';
    const called = fit(ctx, rows[0].name, W - PAD * 2 - beside - 40 - badge);
    ctx.fillText(called, PAD, y - 34);
    const end = PAD + ctx.measureText(called).width;
    drawCanvasBadge(ctx, badges[0], end, y - 34);
    const next = end + badge + 32;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0em';
    ctx.fillStyle = colour;
    font(700, 46);
    ctx.fillText(rows[0].value, next, y - 24);
    y -= 120;
    back.quiet = y;
  };
  /** The words at the top of the page, for the ones that start with them. */
  const headline = () => {
    back.titled = true;
    font(700, 50);
    ctx.fillStyle = '#fff';
    const said = lines(ctx, words.title, W - PAD * 2, 2);
    said.forEach((l, i) => ctx.fillText(l, PAD, TOP + 40 + i * 64));
    return TOP + 40 + said.length * 64;
  };

  switch (slide.type) {
    case 'cover': {
      say(null);
      const size = 510;
      const mid = (PAD + 60 + y) / 2;
      [frame.year.slice(0, 2), frame.year.slice(2)].forEach((half, i) => back.marks.push((c, t) => markWord(c, half, W / 2, mid + (i ? 1 : -1) * size * 0.4, `800 ${size}px ${DIGITS}`, 'center', '-0.06em', t)));
      break;
    }
    case 'wishes': {
      say();
      // An ordinary space all but closes when the letters stand this tight.
      const said = yearWishes(frame.t).flat().map(l => l.replace(/ /g, '\u2002'));
      let size = 170;
      ctx.save();
      if ('letterSpacing' in ctx) ctx.letterSpacing = '-0.05em';
      const widest = () => { ctx.font = `800 ${size}px ${DIGITS}`; return Math.max(...said.map(l => ctx.measureText(l).width)); };
      while (size > 80 && widest() > W - PAD * 2) size -= 10;
      ctx.restore();
      let at = TOP + size * 0.55;
      for (const l of said) {
        const line = at;
        back.marks.push((c, t) => markWord(c, l, W / 2, line, `800 ${size}px ${DIGITS}`, 'center', '-0.05em', t));
        at += size * 0.98;
      }
      break;
    }
    case 'hours': {
      say(null);
      const most = Math.max(1, ...slide.months);
      const wide = (W - PAD * 2 - 11 * 16) / 12;
      const base = y - 6;
      slide.months.forEach((v, i) => {
        const h = Math.max(12, 440 * (v / most));
        back.marks.push((c, t) => markBar(c, [PAD + i * (wide + 16), base - h, wide, h], v === most, i, t));
      });
      back.marks.push((c, t) => markWord(c, formatCount(slide.total), PAD - 10, 330, `800 380px ${DIGITS}`, 'left', '-0.05em', t));
      break;
    }
    case 'clock': {
      say(null);
      const [cx, cy, r] = [W / 2, middleOf(paper, back.up, 0.17), SPAN * 0.3];
      const text = String(words.big);
      back.marks.push((c, t) => markDial(c, cx, cy, r, slide.hours, slide.peak, t));
      back.marks.push((c, t) => markWord(c, text, cx, cy, `800 ${Math.max(100, (SPAN * 0.82) / text.length)}px ${DIGITS}`, 'center', '-0.05em', t));
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,0.84)';
      font(600, 26);
      for (const h of [0, 12]) ctx.fillText(hourName(h, frame.locale), cx, cy + (h ? 1 : -1) * r * 0.76);
      ctx.textAlign = 'left';
      break;
    }
    case 'streak': {
      say(null);
      const across = 20;
      const step = (W - PAD * 2 + 16) / across;
      const days = Math.min(slide.days, across * 3);
      const deep = Math.ceil(days / across);
      y -= deep * step - 20;
      const from = y;
      for (let i = 0; i < days; i++) back.marks.push((c, t) => markBar(c, [PAD + (i % across) * step, from + Math.floor(i / across) * step, step - 18, step - 18], true, i / 4, t));
      y -= 40;
      loud(formatCount(slide.days), 430);
      break;
    }
    case 'people': {
      list(1);
      first();
      const top = headline();
      const size = Math.min(W - PAD * 2, y - top);
      if (size > 160) photo(hero, [(W - size) / 2, top, size, size]);
      break;
    }
    case 'friends': {
      list(1);
      first();
      const top = headline();
      const room = y - top;
      const size = Math.min(490, room * 0.84);
      if (size > 140) {
        const from = top + (room - size * 1.1) / 2;
        const left = W / 2 - size * 0.92;
        photo(face, [left, from, size, size], -0.05);
        photo(hero, [left + size * 0.84, from + size * 0.1, size, size], 0.04);
      }
      break;
    }
    case 'likers': {
      const top = headline() + 10;
      const each = Math.min(230, (y + 30 - top) / rows.length);
      const from = top + (y + 30 - top - each * rows.length) / 2;
      back.quiet = y;
      rows.forEach((p, i) => {
        const at = from + each * i;
        const tall = each - 84;
        const wide = Math.max(tall, (W - PAD * 2) * p.share);
        back.marks.push(c => markBox(c, [PAD, at, wide - tall, tall], i === 0));
        tile(ctx, faces[i], p.name, PAD + wide - tall, at, tall, 0);
        ctx.fillStyle = 'rgba(0,0,0,0.72)';
        ctx.fillRect(PAD, at + tall + 8, W - PAD * 2, 56);
        ctx.fillStyle = '#fff';
        font(700, 34);
        const called = fit(ctx, p.name, 640);
        const end = PAD + ctx.measureText(called).width;
        ctx.fillText(called, PAD, at + tall + 38);
        drawCanvasBadge(ctx, badges[i], end, at + tall + 38);
        ctx.fillStyle = colour;
        ctx.fillText(p.value, end + canvasBadgeRoom(ctx, badges[i]) + 28, at + tall + 38);
      });
      break;
    }
    case 'fan': {
      say(null);
      loud(slide.name, 180, inTitle);
      photo(hero, [0, -paper.top, W, y + paper.top]);
      break;
    }
    case 'builds':
      list(0, true);
      say();
      break;
    default:
      say();
  }

  const room = y - TOP - 30;
  if ((slide.type === 'post' || slide.type === 'games') && hero && room > 200) {
    const k = Math.min((W - PAD * 2) / hero.width, room / hero.height);
    const [w, h] = [hero.width * k, hero.height * k];
    const [x, top] = [(W - w) / 2, TOP + (room - h) / 2];
    ctx.fillStyle = '#000';
    ctx.fillRect(x - 20, top - 20, w + 40, h + 40);
    ctx.drawImage(hero, x, top, w, h);
  } else if (slide.type === 'badge' && hero) {
    const k = (SPAN * 0.6) / Math.max(hero.width, hero.height);
    ctx.drawImage(hero, (W - hero.width * k) / 2, middleOf(paper, back.up, -0.16) - hero.height * k * 0.94, hero.width * k, hero.height * k);
  } else if (slide.type === 'stayed') {
    const size = SPAN * 0.34;
    const top = middleOf(paper, back.up, 0.19) - size / 2;
    ctx.beginPath();
    ctx.roundRect((W - size) / 2 - 22, top - 22, size + 44, size + 44, size * 0.2 + 22);
    ctx.fillStyle = '#000';
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect((W - size) / 2 - 7, top - 7, size + 14, size + 14, size * 0.2 + 7);
    ctx.fillStyle = colour;
    ctx.fill();
    tile(ctx, hero, named.name, (W - size) / 2, top, size);
  }

  if (mark) ctx.drawImage(mark, PAD, PAD, (mark.width / mark.height) * 60, 60);
  ctx.fillStyle = '#fff';
  font(700, 44);
  right(frame.year, PAD + 30);

  return { type: slide.type, back, words: ctx.canvas, paper, missed: load.missed };
}

const drawn = new WeakMap<YearSlide, Promise<File | null>>();

/** A page's picture, drawn once and kept for as long as the page is. One missing a photo is drawn again the next time it is asked for. */
export function prepareYearSlide(slide: YearSlide, frame: YearFrame): Promise<File | null> {
  const had = drawn.get(slide);
  if (had) return had;
  const work = layYearPage(slide, frame).then(page => toFile(page, slide.type === 'card' ? `riftn-${frame.year}.png` : `riftn-${frame.year}-${slide.type}.png`)).then(file => {
    if (unfinished.has(file)) drawn.delete(slide);
    return file;
  }).catch(() => {
    drawn.delete(slide);
    return null;
  });
  drawn.set(slide, work);
  return work;
}

const small = new WeakMap<YearSlide, Promise<string | null>>();

/** A page small enough to choose from. */
export function yearThumb(slide: YearSlide, frame: YearFrame): Promise<string | null> {
  const had = small.get(slide);
  if (had) return had;
  const work = layYearPage(slide, frame).then(async page => {
    const picture = await press(page);
    const ctx = document.createElement('canvas').getContext('2d')!;
    Object.assign(ctx.canvas, { width: 288, height: 360 });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(picture, 0, 0, 288, 360);
    if (page.missed) small.delete(slide);
    return ctx.canvas.toDataURL('image/jpeg', 0.86);
  }).catch(() => {
    small.delete(slide);
    return null;
  });
  small.set(slide, work);
  return work;
}

/** Share sheet with the picture where there is one, a saved file everywhere else. */
export async function shareYearCard(file: File, text: string): Promise<'shared' | 'saved' | 'cancelled'> {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
    }
  }
  saveYearCard(file);
  return 'saved';
}

/** The picture as a file on their device. */
export function saveYearCard(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
