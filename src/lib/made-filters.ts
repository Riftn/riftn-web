/**
 * Filters people make and share
 * =============================
 * A filter is a small recipe anyone can make, name and share by link:
 *
 *   - a colour look (the same numbers as the post composer's photo filters,
 *     so it draws the same in the app's colour matrix),
 *   - an optional colour wash and a vignette,
 *   - an optional frame picture laid over the whole Moment (an event, a
 *     brand, a birthday),
 *   - an optional face prop that follows your face on video calls.
 *
 * Filters are public. Anyone can use, share or report one; three reports hide
 * it until a moderator looks. Used in Moments (photo: everything; video: the
 * wash, vignette and frame go on the Moment's layer) and on video calls.
 *
 * Drawing order, the same everywhere: look -> wash -> vignette -> frame.
 */
import { apiCall, authedUpload } from '@/lib/api/dehub/core';
import type { FaceFilterId } from '@/lib/studio/face-filters';

export interface MadeFilterLook {
  brightness: number;
  contrast: number;
  saturation: number;
  grayscale: number;
  sepia: number;
  hueRotate: number;
}

export interface MadeFilterAuthor {
  address: string | null;
  username: string | null;
  displayName: string | null;
  avatarImageUrl: string | null;
}

export interface MadeFilterRecipe {
  name: string;
  look: MadeFilterLook;
  tint: { color: string; amount: number } | null;
  vignette: number;
  face: FaceFilterId;
}

export interface MadeFilter extends MadeFilterRecipe {
  id: string;
  frameUrl: string | null;
  uses: number;
  author: MadeFilterAuthor;
  mine: boolean;
  hidden: boolean;
  createdAt: string;
}

export const NEUTRAL_LOOK: MadeFilterLook = { brightness: 100, contrast: 100, saturation: 100, grayscale: 0, sepia: 0, hueRotate: 0 };

/** Slider ranges, as the server clamps them. */
export const LOOK_RANGES: Record<keyof MadeFilterLook, [number, number]> = {
  brightness: [50, 150],
  contrast: [50, 150],
  saturation: [0, 200],
  grayscale: [0, 100],
  sepia: [0, 100],
  hueRotate: [-180, 180],
};

/** Wash colours to pick from (one tap, no colour wheel). */
export const TINT_COLORS = ['#ff8a3d', '#ff4f8b', '#a66bff', '#3d8bff', '#2fd4a7', '#ffd84d', '#ffffff', '#000000'] as const;

export const MADE_FILTER_FACES: readonly FaceFilterId[] = ['none', 'shades', 'cat', 'crown', 'hearts'];

/** The link people share. */
export function filterLink(id: string): string {
  return `https://riftn.com/filter/${id}`;
}

export function isFilterId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);
}

/** The colour look as a CSS filter string, or undefined when it changes nothing. */
export function lookCss(look: MadeFilterLook | null | undefined): string | undefined {
  if (!look) return undefined;
  const parts: string[] = [];
  if (look.brightness !== 100) parts.push(`brightness(${look.brightness / 100})`);
  if (look.contrast !== 100) parts.push(`contrast(${look.contrast / 100})`);
  if (look.saturation !== 100) parts.push(`saturate(${look.saturation / 100})`);
  if (look.grayscale > 0) parts.push(`grayscale(${look.grayscale / 100})`);
  if (look.sepia > 0) parts.push(`sepia(${look.sepia / 100})`);
  if (look.hueRotate !== 0) parts.push(`hue-rotate(${look.hueRotate}deg)`);
  return parts.length ? parts.join(' ') : undefined;
}

/** The wash as a CSS colour with its strength, or null. */
export function tintCss(tint: MadeFilterRecipe['tint']): string | null {
  if (!tint || !(tint.amount > 0) || !/^#[0-9a-f]{6}$/i.test(tint.color)) return null;
  const n = parseInt(tint.color.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.min(0.6, tint.amount / 100)})`;
}

/** The vignette as a CSS background, or null. */
export function vignetteCss(vignette: number): string | null {
  if (!(vignette > 0)) return null;
  return `radial-gradient(ellipse at center, rgba(0,0,0,0) 45%, rgba(0,0,0,${Math.min(1, vignette / 100) * 0.85}) 100%)`;
}

/** True when the filter only works as a colour change (no wash, vignette or frame to lay on a video). */
export function hasOverlay(filter: Pick<MadeFilter, 'tint' | 'vignette' | 'frameUrl'> | null | undefined): boolean {
  return !!filter && (!!tintCss(filter.tint) || filter.vignette > 0 || !!filter.frameUrl);
}

/** Load a frame into an image the canvas can read (the CDN answers with CORS). */
export async function loadFrameImage(url: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { mode: 'cors', cache: 'no-store' });
    if (!res.ok) return null;
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.src = objectUrl;
    await img.decode();
    return img;
  } catch {
    return null;
  }
}

/** Draw a picture to fill a box, cropping the overflow (CSS object-fit: cover). */
export function drawCover(ctx: CanvasRenderingContext2D, img: CanvasImageSource & { width: number; height: number }, w: number, h: number) {
  const iw = (img as HTMLImageElement).naturalWidth || img.width;
  const ih = (img as HTMLImageElement).naturalHeight || img.height;
  if (!iw || !ih) return;
  const scale = Math.max(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

/**
 * Lays the wash, vignette and frame over a canvas that already holds the
 * picture (the look is applied while drawing the picture, with `lookCss`).
 */
export function drawFilterOverlay(ctx: CanvasRenderingContext2D, filter: Pick<MadeFilter, 'tint' | 'vignette'>, frame: HTMLImageElement | null, w: number, h: number) {
  ctx.save();
  const tint = tintCss(filter.tint);
  if (tint) {
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, w, h);
  }
  if (filter.vignette > 0) {
    const r = Math.hypot(w, h) / 2;
    const g = ctx.createRadialGradient(w / 2, h / 2, r * 0.45, w / 2, h / 2, r);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${Math.min(1, filter.vignette / 100) * 0.85})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  if (frame) drawCover(ctx, frame, w, h);
  ctx.restore();
}

// ── API ──────────────────────────────────────────────────────────────

export function listFilters(opts: { sort?: 'popular' | 'new'; q?: string; page?: number } = {}, signedIn = false): Promise<{ items: MadeFilter[]; nextPage: number | null }> {
  return apiCall('/api/filters', { params: { sort: opts.sort, q: opts.q || undefined, page: opts.page || undefined }, requiresAuth: signedIn });
}

export function myFilters(): Promise<{ items: MadeFilter[] }> {
  return apiCall('/api/filters/mine', { requiresAuth: true });
}

export function getFilter(id: string, signedIn = false): Promise<{ filter: MadeFilter }> {
  return apiCall(`/api/filters/${encodeURIComponent(id)}`, { requiresAuth: signedIn });
}

export function createFilter(recipe: MadeFilterRecipe, frame?: Blob | null): Promise<{ filter: MadeFilter }> {
  const form = new FormData();
  form.append('spec', JSON.stringify(recipe));
  if (frame) form.append('frame', frame, 'frame.png');
  return authedUpload('/api/filters', form, { timeoutMs: 2 * 60 * 1000 });
}

export function deleteFilter(id: string): Promise<{ ok: boolean }> {
  return apiCall(`/api/filters/${encodeURIComponent(id)}`, { method: 'DELETE', requiresAuth: true });
}

export function countFilterUse(id: string): Promise<{ uses: number }> {
  return apiCall(`/api/filters/${encodeURIComponent(id)}/use`, { method: 'POST', requiresAuth: true });
}

export function reportFilter(id: string, reason: string, additionalInfo?: string): Promise<{ ok: boolean }> {
  return apiCall(`/api/filters/${encodeURIComponent(id)}/report`, { method: 'POST', body: { reason, additionalInfo }, requiresAuth: true });
}

// ── The filter waiting for the Moment creator ─────────────────────────

const PENDING_KEY = 'riftn.filters.pending';

/** "Use in a Moment" on a filter page: the creator opens with it picked. */
export function setPendingFilter(filter: MadeFilter | null) {
  try {
    if (filter) sessionStorage.setItem(PENDING_KEY, JSON.stringify(filter));
    else sessionStorage.removeItem(PENDING_KEY);
  } catch { /* private mode */ }
}

export function takePendingFilter(): MadeFilter | null {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    sessionStorage.removeItem(PENDING_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && isFilterId(parsed.id) && parsed.look ? parsed as MadeFilter : null;
  } catch {
    return null;
  }
}
