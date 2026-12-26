/**
 * Which measured shapes stand for a page on this screen, in this theme.
 * Shared by the app's placeholder (PageBones) and the one drawn before the app
 * is there (src/boot/page-start.ts).
 */
import { isCanvasTheme } from '@/lib/canvas-themes';
import type { BonesEntry, BonesLook, BonesSize, PageShapes } from '../data/page-bones-types';

export type { BonesEntry, BonesLook, BonesSize, PageShapes };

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

/** A page only members can open has just the one shape. */
export function entryFor(data: PageShapes, page: string, signedIn: boolean): BonesEntry | undefined {
  if ((signedIn ? VISITOR_ONLY : MEMBERS_ONLY).has(page)) return undefined;
  return (signedIn && data[`${page}@in`]) || data[page] || data[`${page}@in`];
}
