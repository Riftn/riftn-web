import type { TFunction } from 'i18next';
import qrcode from 'qrcode-generator';
import wordmark from '@/assets/riftn-wordmark-white.png';
import { formatCount } from '@/lib/format-count';
import { cdnImageSource, directMediaUrl } from '@/lib/media-url';
import { badgeImage } from '@/lib/staking-badges';
import type { YearSlide, YearStat } from './year';
import { WORLDS } from './year-scenes';
import { markBox, markDial, markPicture, markWord, MONO, monoReady, YearWorld, type Box, type Marks } from './year-world';
import { badgeSpot, hourName, spent, yearLabels, yearWishes, yearWords, type YearVoice } from './year-words';

const W = 1080;
const H = 1350;
const PAD = 72;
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

/** A badge beside words: as tall as they are, with a little air before it. */
const besideWords = (size: number, badge: ImageBitmap | null) => (badge ? size * 1.36 : 0);
function drawBadge(ctx: CanvasRenderingContext2D, badge: ImageBitmap | null, x: number, y: number, size: number) {
  if (!badge) return;
  const k = (size * 1.1) / Math.max(badge.width, badge.height);
  ctx.drawImage(badge, x + size * 0.26, y - (badge.height * k) / 2, badge.width * k, badge.height * k);
}
/** Holds a badge's place while a line is measured. */
const SEAT = '\ue000\ue000';

/** Big digits keep the round face; everything read as text is set in the mono one. */
const DIGITS = 'Manrope, system-ui, sans-serif';
const fonts = () => Promise.all([monoReady(), document.fonts?.load(`800 40px ${DIGITS}`).catch(() => null)]);

function sheet(): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.textBaseline = 'middle';
  return ctx;
}

/** Pictures the marks are made of, and how the scene sits behind them. */
interface Backdrop { marks: Marks['paint'][]; faces: boolean; foot?: number; quiet: number; up: number; titled?: boolean }

/** How wide the scene thinks the picture is, and its middle when moved `up`. */
const SPAN = Math.min(W, H * 0.62);
const middle = (up: number, above: number) => H / 2 - (up + above) * SPAN;

let engine: YearWorld | null | undefined;
/** The page's world with its marks, and the words on top. Without the engine the marks are plain shapes on black. */
async function press(type: YearSlide['type'], { marks, faces, foot, quiet, up, titled }: Backdrop, words: CanvasRenderingContext2D, name: string): Promise<File> {
  const out = sheet();
  out.fillStyle = '#000';
  out.fillRect(0, 0, W, H);
  const paint = (ctx: CanvasRenderingContext2D) => marks.forEach(m => m(ctx));
  try {
    engine ??= YearWorld.make();
    if (!engine) throw new Error('No scene');
    engine.hold = { spot: [0, 0], at: [0, up] };
    engine.shade = [0.17, Math.max(0.3, 1 - quiet / H + 0.12), titled ? 0.74 : 1.1, titled ? 0.84 : 1.2];
    engine.setup(type, W, H, faces ? 9 : 10, 1);
    engine.mark({ paint, foot });
    engine.draw(0.3);
    out.drawImage(engine.canvas, 0, 0);
  } catch {
    engine = null;
    paint(out);
  }
  const top = out.createLinearGradient(0, 0, 0, 230);
  top.addColorStop(0, 'rgba(0,0,0,0.85)');
  top.addColorStop(1, 'rgba(0,0,0,0)');
  out.fillStyle = top;
  out.fillRect(0, 0, W, 230);
  out.drawImage(words.canvas, 0, 0);
  const blob = await new Promise<Blob | null>(done => out.canvas.toBlob(done, 'image/png'));
  if (!blob) throw new Error('Picture not drawn');
  return new File([blob], name, { type: 'image/png' });
}

/** The last page as a picture to post anywhere. */
export async function drawYearCard(card: Extract<YearSlide, { type: 'card' }>, who: { name: string; face: string | null; badge?: string | null; year: number }, t: TFunction): Promise<File> {
  const ctx = sheet();
  const font = (weight: number, size: number) => { ctx.font = `${weight} ${size}px ${MONO}`; };
  const load = loader();
  const [face, mark, badge] = await Promise.all([load(who.face), load(wordmark), load(card.tier ? who.badge ?? badgeImage(card.tier) : null), fonts()]);
  const colour = WORLDS.card.tones[1];
  if (mark) ctx.drawImage(mark, PAD, PAD, (mark.width / mark.height) * 60, 60);

  const row = 830;
  tile(ctx, face, who.name, PAD, row - 56, 112);
  ctx.fillStyle = '#fff';
  font(800, 54);
  const name = fit(ctx, who.name, W - PAD * 2 - 112 - 32 - (badge ? 96 : 0));
  ctx.fillText(name, PAD + 144, row);
  if (badge) {
    const size = 72 / Math.max(badge.width, badge.height);
    ctx.drawImage(badge, PAD + 144 + ctx.measureText(name).width + 24, row - (badge.height * size) / 2, badge.width * size, badge.height * size);
  }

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

  const file = await press('card', {
    marks: [c => markWord(c, String(who.year), W / 2, 470, `800 440px ${DIGITS}`, 'center', '-0.06em')],
    faces: false, quiet: 740, up: 0.08,
  }, ctx, `riftn-${who.year}.png`);
  if (load.missed) unfinished.add(file);
  return file;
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

/** Any page but the last as a picture to post, laid out like the page. */
export async function drawYearSlide(slide: YearSlide, frame: YearFrame): Promise<File> {
  const ctx = sheet();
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
    Promise.all([load(frame.face), load(wordmark), load(lead), load(frame.badge), load(slide.type === 'fan' ? slide.badge : named.badge)]),
    Promise.all(rows.map(p => load(p.avatar))),
    Promise.all(rows.map(p => load(p.badge))),
    fonts(),
  ]);

  const back: Backdrop = { marks: [], faces: false, quiet: 0, up: slide.type === 'badge' ? 0.15 : 0.07 };
  const photo = (img: ImageBitmap | null, box: Box, tilt = 0) => {
    if (!img) return;
    back.faces = true;
    if (box[2] >= W) back.foot = box[1] + box[3];
    back.marks.push(c => markPicture(c, img, box, tilt, 10));
  };
  const right = (text: string, y: number) => { ctx.textAlign = 'right'; ctx.fillText(text, W - PAD, y); ctx.textAlign = 'left'; };

  // From the bottom up, so the words sit where they do on the page.
  const foot = H - PAD - 32;
  tile(ctx, face, frame.name, PAD, foot - 36, 72);
  ctx.fillStyle = '#fff';
  font(700, 34);
  const signed = fit(ctx, frame.name, 480);
  ctx.fillText(signed, PAD + 96, foot);
  drawBadge(ctx, own, PAD + 96 + ctx.measureText(signed).width, foot, 34);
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
  const loud = (text: string, most: number, badge: ImageBitmap | null = null) => {
    let size = most;
    const count = /^\d/.test(text);
    // A name keeps the face it has on its page.
    const least = slide.type === 'fan' ? 190 : 120;
    ctx.save();
    if ('letterSpacing' in ctx) ctx.letterSpacing = '-0.05em';
    const set = () => { ctx.font = `800 ${size}px ${count || size >= least ? DIGITS : MONO}`; };
    set();
    while (size > 80 && ctx.measureText(text).width + besideWords(size, badge) > W - PAD * 2) { size -= 10; set(); }
    // Arabic letters and long tails reach well past a capital's height, so the word makes room for its own.
    ctx.textBaseline = 'alphabetic';
    const half = ctx.measureText('0').actualBoundingBoxAscent / 2;
    const reach = ctx.measureText(text);
    ctx.textBaseline = 'middle';
    y -= Math.max(size * 0.36, half + reach.actualBoundingBoxDescent - 36);
    if (size >= least) {
      const at = y;
      back.marks.push(c => markWord(c, text, PAD - size * 0.03, at, `800 ${size}px ${DIGITS}`));
    } else {
      ctx.fillStyle = '#fff';
      const said = fit(ctx, text, W - PAD * 2 - besideWords(size, badge));
      ctx.fillText(said, PAD, y);
      drawBadge(ctx, badge, PAD + ctx.measureText(said).width, y, size);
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
        drawBadge(ctx, inTitle, to, y, 50);
        ctx.fillText(after, to + besideWords(50, inTitle), y);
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
      const called = fit(ctx, p.name, plain ? W - PAD * 2 : 600 - besideWords(34, badge));
      const x = PAD + (plain ? 0 : 104);
      ctx.fillText(called, x, mid);
      drawBadge(ctx, badge, x + ctx.measureText(called).width, mid, 34);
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
    const room = W - PAD * 2 - beside - 40 - besideWords(84, badges[0]);
    ctx.fillStyle = '#fff';
    font(800, 92);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '-0.05em';
    const called = fit(ctx, rows[0].name, room);
    ctx.fillText(called, PAD, y - 34);
    const end = PAD + ctx.measureText(called).width;
    drawBadge(ctx, badges[0], end, y - 34, 84);
    const next = end + besideWords(84, badges[0]) + 32;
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
      [frame.year.slice(0, 2), frame.year.slice(2)].forEach((half, i) => back.marks.push(c => markWord(c, half, W / 2, mid + (i ? 1 : -1) * size * 0.4, `800 ${size}px ${DIGITS}`, 'center', '-0.06em')));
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
        back.marks.push(c => markWord(c, l, W / 2, line, `800 ${size}px ${DIGITS}`, 'center'));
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
        back.marks.push(c => markBox(c, [PAD + i * (wide + 16), base - h, wide, h], v === most));
      });
      back.marks.push(c => markWord(c, formatCount(slide.total), PAD - 10, 330, `800 380px ${DIGITS}`));
      break;
    }
    case 'clock': {
      say(null);
      const [cx, cy, r] = [W / 2, middle(back.up, 0.17), SPAN * 0.3];
      const text = String(words.big);
      back.marks.push(c => markDial(c, cx, cy, r, slide.hours, slide.peak));
      back.marks.push(c => markWord(c, text, cx, cy, `800 ${Math.max(100, (SPAN * 0.82) / text.length)}px ${DIGITS}`, 'center'));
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
      for (let i = 0; i < days; i++) back.marks.push(c => markBox(c, [PAD + (i % across) * step, from + Math.floor(i / across) * step, step - 18, step - 18], true));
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
        drawBadge(ctx, badges[i], end, at + tall + 38, 34);
        ctx.fillStyle = colour;
        ctx.fillText(p.value, end + besideWords(34, badges[i]) + 28, at + tall + 38);
      });
      break;
    }
    case 'fan': {
      say(null);
      loud(slide.name, 180, inTitle);
      photo(hero, [0, 0, W, y]);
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
    ctx.drawImage(hero, (W - hero.width * k) / 2, middle(back.up, -0.16) - hero.height * k * 0.94, hero.width * k, hero.height * k);
  } else if (slide.type === 'stayed') {
    const size = SPAN * 0.34;
    const top = middle(back.up, 0.19) - size / 2;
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

  const file = await press(slide.type, back, ctx, `riftn-${frame.year}-${slide.type}.png`);
  if (load.missed) unfinished.add(file);
  return file;
}

const drawn = new WeakMap<YearSlide, Promise<File | null>>();

/** A page's picture, drawn once and kept for as long as the page is. One missing a photo is drawn again the next time it is asked for. */
export function prepareYearSlide(slide: YearSlide, frame: YearFrame): Promise<File | null> {
  const had = drawn.get(slide);
  if (had) return had;
  const work = (slide.type === 'card'
    ? drawYearCard(slide, { name: frame.name, face: frame.face, badge: frame.badge, year: Number(frame.year) }, frame.t)
    : drawYearSlide(slide, frame)
  ).then(file => {
    if (unfinished.has(file)) drawn.delete(slide);
    return file;
  }).catch(() => {
    drawn.delete(slide);
    return null;
  });
  drawn.set(slide, work);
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
