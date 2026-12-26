/**
 * Text on a post video. The composer shows the words over the preview; when
 * the post goes, they are painted on a see-through picture the size of the
 * finished frame and the server lays it over the whole video
 * (user_mint `videoOverlay`). Positions and sizes are fractions of the
 * finished (turned + cropped) frame, so the preview and the bake agree.
 */
export type VideoTextStyle = 'clean' | 'bold' | 'serif' | 'mono';

export interface VideoTextItem {
  id: string;
  text: string;
  /** Centre of the words, 0..1 across and down the frame. */
  x: number;
  y: number;
  /** Letter height as a fraction of the frame's width. */
  size: number;
  color: string;
  style: VideoTextStyle;
  /** A soft box behind the words. */
  box?: boolean;
}

export const VIDEO_TEXT_STYLES: VideoTextStyle[] = ['clean', 'bold', 'serif', 'mono'];
export const VIDEO_TEXT_COLORS = ['#FFFFFF', '#111114', '#FFD60A', '#FF453A', '#FF9F0A', '#30D158', '#64D2FF', '#BF5AF2'];
export const VIDEO_TEXT_MIN = 0.03;
export const VIDEO_TEXT_MAX = 0.22;
export const VIDEO_TEXT_DEFAULT = 0.075;
const MAX_TEXTS = 8;
const MAX_CHARS = 140;

export const LINE_HEIGHT = 1.2;
/** Box padding, in ems. */
export const BOX_PAD_X = 0.35;
export const BOX_PAD_Y = 0.15;
export const BOX_RADIUS = 0.25;

export function videoTextFont(style: VideoTextStyle): { family: string; weight: number; italic?: boolean } {
  switch (style) {
    case 'bold': return { family: 'Manrope, "Manrope Fallback", sans-serif', weight: 800 };
    case 'serif': return { family: 'Georgia, "Times New Roman", serif', weight: 700, italic: true };
    case 'mono': return { family: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', weight: 600 };
    default: return { family: 'Manrope, "Manrope Fallback", sans-serif', weight: 600 };
  }
}

/** The text colour that reads on a box filled with `color`. */
export function boxInk(color: string): string {
  const hex = color.replace('#', '');
  const n = parseInt(hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex, 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#111114' : '#FFFFFF';
}

export function clampTextSize(s: number): number {
  return Math.min(VIDEO_TEXT_MAX, Math.max(VIDEO_TEXT_MIN, s));
}

export function newVideoText(existing: VideoTextItem[]): VideoTextItem | null {
  if (existing.length >= MAX_TEXTS) return null;
  const n = existing.length;
  return {
    id: `t${Date.now().toString(36)}${n}`,
    text: '',
    x: 0.5,
    y: Math.min(0.8, 0.45 + n * 0.08),
    size: VIDEO_TEXT_DEFAULT,
    color: '#FFFFFF',
    style: 'bold',
  };
}

/** Only the texts with words in them, tidied for saving. */
export function cleanVideoTexts(texts?: VideoTextItem[] | null): VideoTextItem[] | undefined {
  const out = (texts ?? [])
    .map((t) => ({ ...t, text: t.text.slice(0, MAX_CHARS).replace(/\s+$/g, '') }))
    .filter((t) => t.text.trim().length > 0)
    .slice(0, MAX_TEXTS);
  return out.length ? out : undefined;
}

/**
 * The finished frame's width / height: the video's own size, turned, then
 * the crop's share of it.
 */
export function finishedAspect(videoW: number, videoH: number, rotate?: number, crop?: { w: number; h: number } | null): number {
  const side = rotate === 90 || rotate === 270;
  const w = (side ? videoH : videoW) * (crop?.w ?? 1);
  const h = (side ? videoW : videoH) * (crop?.h ?? 1);
  return w > 0 && h > 0 ? w / h : 9 / 16;
}

/** Canvas size for the text picture: long side 1920, same shape as the frame. */
export function overlaySize(aspect: number): { w: number; h: number } {
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 9 / 16;
  return a >= 1 ? { w: 1920, h: Math.max(2, Math.round(1920 / a)) } : { w: Math.max(2, Math.round(1920 * a)), h: 1920 };
}

type Ctx = Pick<CanvasRenderingContext2D,
  'font' | 'fillStyle' | 'textAlign' | 'textBaseline' | 'measureText' | 'fillText' | 'beginPath' | 'fill' | 'save' | 'restore'
  | 'moveTo' | 'lineTo' | 'quadraticCurveTo' | 'closePath' | 'shadowColor' | 'shadowBlur' | 'shadowOffsetY'>;

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

/** Paints the texts on a W x H canvas the way the preview shows them. */
export function paintVideoTexts(ctx: Ctx, W: number, texts: VideoTextItem[], H: number) {
  for (const t of texts) {
    const px = t.size * W;
    const f = videoTextFont(t.style);
    ctx.save();
    ctx.font = `${f.italic ? 'italic ' : ''}${f.weight} ${px}px ${f.family}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lines = t.text.split('\n');
    const lineH = px * LINE_HEIGHT;
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const blockH = lineH * lines.length;
    const cx = t.x * W;
    const cy = t.y * H;
    if (t.box) {
      ctx.fillStyle = t.color;
      roundRect(ctx, cx - widest / 2 - px * BOX_PAD_X, cy - blockH / 2 - px * BOX_PAD_Y, widest + px * BOX_PAD_X * 2, blockH + px * BOX_PAD_Y * 2, px * BOX_RADIUS);
      ctx.fill();
      ctx.fillStyle = boxInk(t.color);
    } else {
      ctx.fillStyle = t.color;
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = px * 0.12;
      ctx.shadowOffsetY = px * 0.03;
    }
    lines.forEach((l, i) => ctx.fillText(l, cx, cy - blockH / 2 + lineH * (i + 0.5)));
    ctx.restore();
  }
}

/** The see-through PNG the server lays over the video, or null when there are no words. */
export async function renderVideoTextOverlay(texts: VideoTextItem[] | undefined, aspect: number): Promise<File | null> {
  const list = cleanVideoTexts(texts);
  if (!list || typeof document === 'undefined') return null;
  const { w, h } = overlaySize(aspect);
  try {
    await Promise.all(list.map((t) => {
      const f = videoTextFont(t.style);
      return document.fonts?.load?.(`${f.italic ? 'italic ' : ''}${f.weight} 48px ${f.family}`).catch(() => undefined);
    }));
  } catch { /* draw with what is there */ }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  paintVideoTexts(ctx, w, list, h);
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
  return blob ? new File([blob], 'video-text.png', { type: 'image/png' }) : null;
}
