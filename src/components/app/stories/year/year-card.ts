import type { TFunction } from 'i18next';
import qrcode from 'qrcode-generator';
import wordmark from '@/assets/riftn-wordmark-white.png';
import { formatCount } from '@/lib/format-count';
import { badgeImage } from '@/lib/staking-badges';
import type { YearSlide, YearStat } from './year';
import { artStill, CUT_ART, PAGE_ART } from './year-art';
import { DIAL_HOURS, dialRays } from './year-shapes';
import { hourName, spent, yearLabels, yearWords, type YearVoice } from './year-words';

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

/** A picture that can be drawn and saved, or null: a card without it is better than no card. */
async function load(src: string | null | undefined): Promise<ImageBitmap | null> {
  if (!src) return null;
  try {
    const res = await fetch(src, { signal: AbortSignal.timeout(8000) });
    return res.ok ? await createImageBitmap(await res.blob()) : null;
  } catch {
    return null;
  }
}

function cover(ctx: CanvasRenderingContext2D, img: ImageBitmap, x: number, y: number, w: number, h: number) {
  const k = Math.max(w / img.width, h / img.height);
  ctx.drawImage(img, (img.width - w / k) / 2, (img.height - h / k) / 2, w / k, h / k, x, y, w, h);
}

function fit(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  const chars = [...text];
  while (chars.length && ctx.measureText(chars.join('') + '…').width > width) chars.pop();
  return chars.join('').trimEnd() + '…';
}

/** Letters pulled together, where the browser can. */
const tight = (ctx: CanvasRenderingContext2D, by: string) => { if ('letterSpacing' in ctx) ctx.letterSpacing = by; };

/** Text as a window onto a picture, as large as `most` and no wider than `width`. */
function cutOut(ctx: CanvasRenderingContext2D, art: ImageBitmap | null, text: string, weight: number, most: number, x: number, y: number, width: number) {
  const layer = document.createElement('canvas');
  layer.width = W;
  layer.height = H;
  const c = layer.getContext('2d')!;
  if (art) {
    const tall = (art.height / art.width) * W;
    c.drawImage(art, 0, (H - tall) / 2, W, tall);
    // Laid over itself: brighter, with no filter for Safari to lack.
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = 0.35;
    c.drawImage(art, 0, (H - tall) / 2, W, tall);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'destination-in';
  }
  c.textBaseline = 'middle';
  if (x === W / 2) c.textAlign = 'center';
  tight(c, '-0.075em');
  c.fillStyle = '#fff';
  let size = most;
  do c.font = `${weight} ${size}px Manrope, system-ui, sans-serif`; while (c.measureText(text).width > width && (size -= 10) > 60);
  c.fillText(text, x, y);
  ctx.drawImage(layer, 0, 0);
}

/** The last page as a picture to post anywhere. */
export async function drawYearCard(card: Extract<YearSlide, { type: 'card' }>, who: { name: string; face: string | null; year: number }, t: TFunction): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const font = (weight: number, size: number) => { ctx.font = `${weight} ${size}px Manrope, system-ui, sans-serif`; };
  const [art, face, mark, badge] = await Promise.all([
    load(artStill('silk')), load(who.face), load(wordmark), load(card.tier ? badgeImage(card.tier) : null),
    Promise.all([600, 700, 800].map(w => document.fonts?.load(`${w} 40px Manrope`).catch(() => null))),
  ]);

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'middle';
  if (mark) ctx.drawImage(mark, PAD, PAD, (mark.width / mark.height) * 64, 64);
  tight(ctx, '-0.075em');
  cutOut(ctx, art, String(who.year), 800, 430, PAD - 20, 540, W - PAD * 2 + 30);
  tight(ctx, '0em');

  const row = 830;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(PAD, row - 56, 112, 112, 24);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(PAD, row - 56, 112, 112);
  if (face) cover(ctx, face, PAD, row - 56, 112, 112);
  ctx.restore();
  ctx.fillStyle = '#fff';
  font(700, 56);
  const name = fit(ctx, who.name, W - PAD * 2 - 112 - 32 - (badge ? 96 : 0));
  ctx.fillText(name, PAD + 144, row);
  if (badge) {
    const size = 72 / Math.max(badge.width, badge.height);
    ctx.drawImage(badge, PAD + 144 + ctx.measureText(name).width + 24, row - (badge.height * size) / 2, badge.width * size, badge.height * size);
  }

  const column = (W - PAD * 2) / 3;
  card.stats.forEach((s, i) => {
    ctx.fillStyle = '#fff';
    font(800, 80);
    ctx.fillText(formatCount(s.value), PAD + column * i, 970);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    font(600, 34);
    ctx.fillText(fit(ctx, yearStatLabel(s.kind, t), column - 24), PAD + column * i, 1032);
  });

  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(PAD, 1080, W - PAD * 2, 2);
  const { n, dark } = qrModules(card.invite);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.roundRect(PAD, 1114, 172, 172, 24);
  ctx.fill();
  ctx.fillStyle = '#0b0b0c';
  const unit = 172 / (n + 4);
  for (const [x, y] of dark) ctx.fillRect(PAD + (x + 2) * unit, 1114 + (y + 2) * unit, unit + 0.4, unit + 0.4);
  ctx.fillStyle = '#fff';
  font(700, 46);
  const beside = PAD + 172 + 36;
  ctx.fillText(fit(ctx, t('year.join', { defaultValue: 'Join me on Riftn' }), W - beside - PAD), beside, 1172);
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  font(600, 36);
  ctx.fillText(fit(ctx, inviteText(card.invite), W - beside - PAD), beside, 1232);

  const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/png'));
  if (!blob) throw new Error('Card not drawn');
  return new File([blob], `riftn-${who.year}.png`, { type: 'image/png' });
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
function slideRows(slide: YearSlide, t: TFunction): { name: string; avatar: string | null; value: string; share: number }[] {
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

export interface YearFrame extends YearVoice { face: string | null }

/** Any page but the last as a picture to post, laid out like the page. */
export async function drawYearSlide(slide: YearSlide, frame: YearFrame): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const font = (weight: number, size: number) => { ctx.font = `${weight} ${size}px Manrope, system-ui, sans-serif`; };
  const words = yearWords(slide, frame);
  const rows = slideRows(slide, frame.t).slice(0, slide.type === 'builds' ? 3 : 5);
  const totals = slideTotals(slide, frame.t);
  const cut = CUT_ART[slide.type];
  const page = PAGE_ART[slide.type];
  const lead = slide.type === 'fan' || slide.type === 'stayed' ? slide.avatar
    : slide.type === 'people' || slide.type === 'friends' ? slide.people[0].avatar
      : slide.type === 'post' ? slide.picture
        : slide.type === 'badge' ? badgeImage(slide.steps[slide.steps.length - 1].tier)
          : slide.type === 'games' ? slide.games[0]?.cover ?? null : null;
  const [art, silk, face, mark, hero, ...faces] = await Promise.all([
    load(page && artStill(page)), load(cut && artStill(cut)), load(frame.face), load(wordmark), load(lead), ...rows.map(p => load(p.avatar)),
    Promise.all([600, 700, 800].map(w => document.fonts?.load(`${w} 40px Manrope`).catch(() => null))).then(() => null),
  ]);

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  // The picture is as wide as the page, its middle raised where the page raises it too.
  const middle = slide.type === 'hosted' ? 430 : slide.type === 'badge' ? 400 : slide.type === 'kind' ? 560 : slide.type === 'clock' ? 700 : slide.type === 'stayed' ? 650 : 600;
  if (art) ctx.drawImage(art, 0, middle - 960, W, 1920);
  const fade = (from: number, to: number, a: number, b: number) => {
    const g = ctx.createLinearGradient(0, from, 0, to);
    g.addColorStop(0, `rgba(0,0,0,${a})`);
    g.addColorStop(1, `rgba(0,0,0,${b})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, Math.min(from, to), W, Math.abs(to - from));
  };
  const tile = (img: ImageBitmap | null, x: number, y: number, size: number, round = size * 0.2) => {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, size, size, round);
    ctx.clip();
    ctx.fillStyle = '#1c1c20';
    ctx.fillRect(x, y, size, size);
    if (img) cover(ctx, img, x, y, size, size);
    ctx.restore();
  };
  const right = (text: string, y: number) => { ctx.textAlign = 'right'; ctx.fillText(text, W - PAD, y); ctx.textAlign = 'left'; };
  if (slide.type === 'fan' && hero) cover(ctx, hero, 0, 0, W, 940);
  if (art || slide.type === 'fan') {
    const [end, dark] = slide.type === 'fan' ? [940, 1] : [1000, 0.86];
    fade(420, end, 0, dark);
    ctx.fillStyle = `rgba(0,0,0,${dark})`;
    ctx.fillRect(0, end, W, H - end);
    fade(0, 240, 0.6, 0);
  }

  // From the bottom up, so the words sit where they do on the page.
  const foot = H - PAD - 32;
  ctx.textBaseline = 'middle';
  tile(face, PAD, foot - 36, 72);
  ctx.fillStyle = '#fff';
  font(700, 36);
  ctx.fillText(fit(ctx, frame.name, 480), PAD + 96, foot);
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  font(600, 34);
  right('riftn.com', foot);

  let y = foot - 104;
  if (totals.length) {
    totals.forEach(([value, name], i) => {
      const x = PAD + ((W - PAD * 2) / 3) * i;
      ctx.fillStyle = '#fff';
      font(800, 66);
      ctx.fillText(value, x, y - 54);
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      font(600, 32);
      ctx.fillText(fit(ctx, name, (W - PAD * 2) / 3 - 20), x, y);
    });
    y -= 164;
  }
  const say = (big = words.big as number | string | null | undefined) => {
    if (words.detail) {
      font(600, 38);
      ctx.fillStyle = 'rgba(255,255,255,0.84)';
      for (const l of lines(ctx, words.detail, W - PAD * 2, 2).reverse()) { ctx.fillText(l, PAD, y); y -= 52; }
      y -= 14;
    }
    ctx.fillStyle = '#fff';
    font(700, 60);
    for (const l of lines(ctx, words.title, W - PAD * 2, 2).reverse()) { ctx.fillText(l, PAD, y); y -= 74; }
    if (big === undefined || big === null) return;
    const text = typeof big === 'number' ? formatCount(big) : big;
    let size = slide.type === 'post' ? 200 : 320;
    tight(ctx, '-0.05em');
    font(800, size);
    while (size > 90 && ctx.measureText(text).width > W - PAD * 2) font(800, (size -= 10));
    y -= size * 0.36;
    ctx.fillText(fit(ctx, text, W - PAD * 2), PAD - size * 0.03, y);
    tight(ctx, '0em');
    y -= size * 0.5;
  };
  /** A list under the first of them. */
  const list = (from: number, plain = false) => {
    const rest = rows.slice(from);
    y -= rest.length * 96;
    rest.forEach((p, i) => {
      const mid = y + 96 * i + 60;
      if (!plain) tile(faces[i + from] as ImageBitmap | null, PAD, mid - 38, 76);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(PAD, mid - 48, W - PAD * 2, 2);
      ctx.fillStyle = '#fff';
      font(700, 40);
      ctx.fillText(fit(ctx, p.name, plain ? W - PAD * 2 : 600), PAD + (plain ? 0 : 104), mid);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      font(600, 38);
      right(p.value, mid);
    });
    if (rest.length) y -= 30;
  };
  const first = () => {
    ctx.fillStyle = '#fff';
    font(700, 52);
    right(rows[0].value, y - 24);
    const room = W - PAD * 2 - ctx.measureText(rows[0].value).width - 40;
    font(800, 110);
    tight(ctx, '-0.04em');
    ctx.fillText(fit(ctx, rows[0].name, room), PAD, y - 34);
    tight(ctx, '0em');
    y -= 130;
  };
  /** The words at the top of the page, for the ones that start with them. */
  const headline = () => {
    font(700, 60);
    ctx.fillStyle = '#fff';
    const said = lines(ctx, words.title, W - PAD * 2, 2);
    said.forEach((l, i) => ctx.fillText(l, PAD, TOP + 52 + i * 72));
    return TOP + 52 + said.length * 72;
  };

  switch (slide.type) {
    case 'cover': {
      say(null);
      const middleOf = (TOP + y) / 2;
      cutOut(ctx, silk, frame.year.slice(0, 2), 800, 530, W / 2, middleOf - 190, W);
      cutOut(ctx, silk, frame.year.slice(2), 800, 530, W / 2, middleOf + 220, W);
      break;
    }
    case 'hours': {
      const most = Math.max(1, ...slide.months);
      const wide = (W - PAD * 2 - 11 * 14) / 12;
      const base = y;
      slide.months.forEach((v, i) => {
        const h = Math.max(8, 400 * (v / most));
        const x = PAD + i * (wide + 14);
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, base - h, wide, h, 14);
        ctx.clip();
        ctx.fillStyle = '#000';
        ctx.fillRect(x, base - h, wide, h);
        ctx.globalAlpha = v === most ? 1 : 0.55;
        if (silk) ctx.drawImage(silk, PAD, base - 1200, W - PAD * 2, 1664);
        ctx.restore();
      });
      y -= 480;
      say();
      break;
    }
    case 'clock': {
      say(null);
      const [cx, cy, k] = [W / 2, middle - W * 0.17, (W * 0.86) / 400];
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(k, k);
      ctx.lineCap = 'round';
      for (const ray of dialRays(slide.hours, slide.peak)) {
        ctx.strokeStyle = ray.peak ? '#fff' : 'rgba(255,255,255,0.62)';
        ctx.lineWidth = ray.peak ? 9 : 5;
        ctx.stroke(new Path2D(ray.d));
      }
      ctx.restore();
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      font(600, 26);
      for (const h of DIAL_HOURS) ctx.fillText(hourName(h.hour, frame.locale), cx + h.x * k, cy + (h.y - 4) * k);
      ctx.fillStyle = '#fff';
      font(800, 140);
      tight(ctx, '-0.05em');
      ctx.fillText(String(words.big), cx, cy);
      tight(ctx, '0em');
      ctx.textAlign = 'left';
      break;
    }
    case 'streak': {
      const across = 18;
      const step = (W - PAD * 2 + 10) / across;
      const days = Math.min(slide.days, across * 3);
      const deep = Math.ceil(days / across);
      y -= deep * step;
      ctx.fillStyle = '#fff';
      for (let i = 0; i < days; i++) {
        ctx.beginPath();
        ctx.roundRect(PAD + (i % across) * step, y + 20 + Math.floor(i / across) * step, step - 10, step - 10, 12);
        ctx.fill();
      }
      y -= 36;
      say();
      break;
    }
    case 'people': {
      list(1);
      first();
      const top = headline();
      const size = Math.min(W - PAD * 2, y - top);
      if (size > 160) tile(hero, (W - size) / 2, top, size, 44);
      break;
    }
    case 'friends': {
      list(1);
      first();
      const top = headline();
      const size = Math.min(430, y - top - 60);
      if (size > 140) {
        const mid = (top + y) / 2;
        for (const [img, x, turn] of [[face, W / 2 - size * 0.46, -6], [hero, W / 2 + size * 0.46, 5]] as const) {
          ctx.save();
          ctx.translate(x, mid + (turn > 0 ? 24 : -10));
          ctx.rotate((turn * Math.PI) / 180);
          ctx.fillStyle = '#000';
          ctx.beginPath();
          ctx.roundRect(-size / 2 - 10, -size / 2 - 10, size + 20, size + 20, size * 0.2 + 10);
          ctx.fill();
          tile(img, -size / 2, -size / 2, size);
          ctx.restore();
        }
      }
      break;
    }
    case 'likers': {
      const top = headline() + 10;
      const each = Math.min(230, (y + 30 - top) / rows.length);
      const from = top + (y + 30 - top - each * rows.length) / 2;
      rows.forEach((p, i) => {
        const at = from + each * i;
        const tall = each - 84;
        const wide = Math.max(tall, (W - PAD * 2) * p.share);
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(PAD, at, wide, tall, tall * 0.2);
        ctx.clip();
        if (silk) ctx.drawImage(silk, -i * 160, at - 300 - i * 260, 1400, 2489);
        ctx.fillStyle = '#000';
        ctx.fillRect(PAD + wide - tall - 8, at, tall + 8, tall);
        ctx.restore();
        tile(faces[i] as ImageBitmap | null, PAD + wide - tall, at, tall);
        ctx.fillStyle = '#fff';
        font(700, 36);
        ctx.fillText(fit(ctx, p.name, 640), PAD, at + tall + 36);
        right(p.value, at + tall + 36);
      });
      break;
    }
    case 'builds':
      list(0, true);
      say();
      break;
    default:
      say();
  }

  const room = y - TOP - 40;
  if ((slide.type === 'post' || slide.type === 'games') && hero && room > 200) {
    const k = Math.min((W - PAD * 2) / hero.width, room / hero.height);
    const [w, h] = [hero.width * k, hero.height * k];
    ctx.save();
    ctx.beginPath();
    ctx.roundRect((W - w) / 2, TOP + (room - h) / 2, w, h, 32);
    ctx.clip();
    ctx.drawImage(hero, (W - w) / 2, TOP + (room - h) / 2, w, h);
    ctx.restore();
  } else if (slide.type === 'badge' && hero) {
    const size = 470;
    const k = size / Math.max(hero.width, hero.height);
    ctx.drawImage(hero, (W - hero.width * k) / 2, middle + W * 0.19 - hero.height * k, hero.width * k, hero.height * k);
  } else if (slide.type === 'stayed') {
    const size = 360;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.roundRect((W - size) / 2 - 8, middle - W * 0.19 - size / 2 - 8, size + 16, size + 16, size * 0.2 + 8);
    ctx.fill();
    tile(hero, (W - size) / 2, middle - W * 0.19 - size / 2, size);
  }

  if (mark) ctx.drawImage(mark, PAD, PAD, (mark.width / mark.height) * 60, 60);
  ctx.fillStyle = '#fff';
  font(700, 48);
  right(frame.year, PAD + 30);

  const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/png'));
  if (!blob) throw new Error('Slide not drawn');
  return new File([blob], `riftn-${frame.year}-${slide.type}.png`, { type: 'image/png' });
}

const drawn = new WeakMap<YearSlide, Promise<File | null>>();

/** A page's picture, drawn once and kept for as long as the page is. */
export function prepareYearSlide(slide: YearSlide, frame: YearFrame): Promise<File | null> {
  const had = drawn.get(slide);
  if (had) return had;
  const work = (slide.type === 'card'
    ? drawYearCard(slide, { name: frame.name, face: frame.face, year: Number(frame.year) }, frame.t)
    : drawYearSlide(slide, frame)
  ).catch(() => {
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
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return 'saved';
}
