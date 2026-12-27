/**
 * Which measured shapes stand for a page on this screen, in this theme.
 * Shared by the app's placeholder (PageBones) and the one drawn before the app
 * is there (src/boot/page-start.ts).
 */
import { isCanvasTheme } from '@/lib/canvas-themes';
import type { BonesEntry, BonesLook, BonesPicture, BonesSize, BonesWords, PageShapes } from '../data/page-bones-types';

export type { BonesEntry, BonesLook, BonesPicture, BonesSize, BonesWords, PageShapes };

export const SIZE_QUERIES: [BonesSize, string][] = [
  ['phone', '(max-width: 600px)'],
  ['tablet', '(max-width: 1023px)'],
  ['desktop', '(max-width: 1500px)'],
];

export function currentSize(): BonesSize {
  if (typeof window === 'undefined') return 'desktop';
  for (const [size, query] of SIZE_QUERIES) if (window.matchMedia(query).matches) return size;
  return 'wide';
}

/**
 * Immersive lays its pages out its own way, and a theme with a picture behind
 * the page sets each section in a glass pane. Every other theme shares one layout.
 */
export const lookFor = (size: BonesSize, theme: string | undefined): BonesLook =>
  theme === 'immersive' ? `immersive-${size}` : isCanvasTheme(theme) ? `scene-${size}` : size;

/**
 * Pages that are a sign-in prompt to a visitor and, to a member, depend on
 * what they have made so far: nothing measured once stands for them.
 */
const VISITOR_ONLY = new Set<string>(['week', 'wrapup', 'live-studio', 'planned', 'command-centre']);

/** A visitor meets the sign-in window on these (src/data/list-bones.ts). */
const MEMBERS_ONLY = new Set<string>(['messages', 'notifications', 'bookmarks']);

/**
 * Creator has the run being made (PaintingStage) and a row of your latest work
 * (RecentGenerationsStrip) under the prompt box, once there is any. How tall
 * they were last time is kept on the device, so the measured shape opens up by
 * that much and nothing below them moves when the page takes over. Its boxes
 * stay in every theme, System too (`k`).
 */
function withOwnRow(entry: BonesEntry): BonesEntry {
  const stage = Number(localStorage.getItem('riftn.shape.creatorStage')) || 0;
  const below = Number(localStorage.getItem('riftn.shape.creatorRow')) || 0;
  const room = stage + below;
  const [width, height, pill, raw] = entry;
  const bones = raw.split(';').map((bone) => bone.split(','));
  const box = bones.find(([, y, w, h]) => +y > 100 && +w > 600 && +h > 150);
  if (!box) return entry;
  const end = +box[1] + +box[3];
  const kept = bones.map(([x, y, w, h, r, kind]) => [x, room > 0 && +y >= end ? +y + room : y, w, h, r, kind === 's' && +y > 0 ? 's k' : kind].join());
  if (!(room > 0)) return [width, height, pill, kept.join(';')];
  const row: string[] = stage > 0 ? [[box[0], end + 12, box[2], stage - 12, 16, 'b m'].join()] : [];
  const tile = below - 16;
  const wide = ((tile * 16) / 9 / width) * 1000;
  const right = width < 640 ? 1000 : +box[0] + +box[2];
  for (let x = +box[0]; tile > 0 && x < right; x += wide + 8000 / width) row.push([Math.round(x), end + stage + 12, Math.round(Math.min(wide, right - x)), tile, 12, 'b m'].join());
  // At the end: headings that are words are counted from the start.
  return [width, height + room, pill, [...kept, ...row].join(';')];
}

/** A page only members can open has just the one shape. */
export function entryFor(data: PageShapes, page: string, signedIn: boolean): BonesEntry | undefined {
  if ((signedIn ? VISITOR_ONLY : MEMBERS_ONLY).has(page)) return undefined;
  const entry = (signedIn && data[`${page}@in`]) || data[page] || data[`${page}@in`];
  return entry && page === 'creator' ? withOwnRow(entry) : entry;
}

/** A heading in place of its grey bar, as an inline style: the early page has no stylesheet of the app yet. */
export const wordStyle = ([, type, left, top, more]: NonNullable<BonesWords[number]>): string =>
  `position:absolute;top:${top}px;${left === 'center' ? 'left:0;right:0;text-align:center' : `left:${left}`};white-space:nowrap;font:${type} Manrope,'Manrope Fallback',sans-serif;color:var(--boot-fg,#fff)${more ? `;${more}` : ''}`;