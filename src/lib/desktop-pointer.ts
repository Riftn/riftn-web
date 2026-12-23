/**
 * Desktop-only speed-ups (hover prefetch and the like) check this, so phones
 * and tablets in touch mode keep exactly the behaviour they had.
 */
export function isDesktopPointer(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)').matches;
}

/** How long the mouse rests on a profile link before its reads start. */
export const PROFILE_HOVER_WARM_MS = 120;
