/**
 * No pointer here can rest over something: a phone, or a tablet with no mouse,
 * trackpad or pen. Labels and cards that open on hover never show on it, so a
 * page full of them can leave out their set-up.
 */
export function nothingHovers(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  if (window.matchMedia('(any-hover: none)').matches) return true;
  // Some phones report a mouse they do not have.
  return window.matchMedia('(pointer: coarse)').matches && Math.min(window.screen.width, window.screen.height) < 600;
}
