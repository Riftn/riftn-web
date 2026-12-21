import type { TFunction } from 'i18next';
import qrcode from 'qrcode-generator';
import wordmark from '@/assets/riftn-wordmark-white.png';
import { formatCount } from '@/lib/format-count';
import { badgeImage } from '@/lib/staking-badges';
import type { YearSlide, YearStat } from './year';

const W = 1080;
const H = 1350;
const PAD = 72;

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

/** The last page as a picture to post anywhere. */
export async function drawYearCard(card: Extract<YearSlide, { type: 'card' }>, who: { name: string; face: string | null; year: number }, t: TFunction): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const font = (weight: number, size: number) => { ctx.font = `${weight} ${size}px Manrope, system-ui, sans-serif`; };
  const [art, face, mark, badge] = await Promise.all([
    load(card.picture), load(who.face), load(wordmark), load(card.tier ? badgeImage(card.tier) : null),
    Promise.all([600, 700].map(w => document.fonts?.load(`${w} 40px Manrope`).catch(() => null))),
  ]);

  ctx.fillStyle = '#16161a';
  ctx.fillRect(0, 0, W, H);
  if (art) cover(ctx, art, 0, 0, W, 720);
  const shade = ctx.createLinearGradient(0, 0, 0, 720);
  shade.addColorStop(0, 'rgba(0,0,0,0.5)');
  shade.addColorStop(0.4, 'rgba(0,0,0,0)');
  shade.addColorStop(0.6, 'rgba(22,22,26,0)');
  shade.addColorStop(1, '#16161a');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, 721);

  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  if (mark) ctx.drawImage(mark, PAD, PAD, (mark.width / mark.height) * 60, 60);
  font(700, 48);
  ctx.textAlign = 'right';
  ctx.fillText(String(who.year), W - PAD, PAD + 30);
  ctx.textAlign = 'left';

  const row = 780;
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
    font(700, 76);
    ctx.fillText(formatCount(s.value), PAD + column * i, 935);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    font(600, 34);
    ctx.fillText(fit(ctx, yearStatLabel(s.kind, t), column - 24), PAD + column * i, 1000);
  });

  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(0, 1070, W, 2);
  const { n, dark } = qrModules(card.invite);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.roundRect(PAD, 1106, 172, 172, 24);
  ctx.fill();
  ctx.fillStyle = '#0b0b0c';
  const unit = 172 / (n + 4);
  for (const [x, y] of dark) ctx.fillRect(PAD + (x + 2) * unit, 1106 + (y + 2) * unit, unit + 0.4, unit + 0.4);
  ctx.fillStyle = '#fff';
  font(700, 46);
  const beside = PAD + 172 + 36;
  ctx.fillText(fit(ctx, t('year.join', { defaultValue: 'Join me on Riftn' }), W - beside - PAD), beside, 1164);
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  font(600, 36);
  ctx.fillText(fit(ctx, inviteText(card.invite), W - beside - PAD), beside, 1224);

  const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/png'));
  if (!blob) throw new Error('Card not drawn');
  return new File([blob], `riftn-${who.year}.png`, { type: 'image/png' });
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
