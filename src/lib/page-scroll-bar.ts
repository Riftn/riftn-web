/**
 * "Page scroll bar" (Settings > Appearance > Layout). Off by default.
 *
 * The slim bar at the right edge of the feed and other pages, for dragging up
 * and down with a mouse. Computers only: phones and touch screens never show
 * it. Saved per device and mirrored onto <html data-page-scroll-bar>, which
 * the rules in index.css follow. index.html sets it before the first paint.
 *
 * @module lib/page-scroll-bar
 */

const KEY = 'riftn.pageScrollBar';

/** Screens that can show the bar: wide, with a mouse. Same test as index.css. */
export const PAGE_SCROLL_BAR_QUERY = '(min-width: 1024px) and (pointer: fine)';

/** Accounts that asked for the bar (Build board). On for them until they switch it off. */
const ASKED_FOR_IT = new Set(['0xd627ad6a37e91985b9413a721a000feed9d9125f']);

const listeners = new Set<() => void>();

function stored(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function pageScrollBarOn(): boolean {
  return typeof document !== 'undefined' && document.documentElement.dataset.pageScrollBar !== undefined;
}

export function setPageScrollBar(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // Storage blocked: the choice lasts for this page only.
  }
  if (on) document.documentElement.dataset.pageScrollBar = '';
  else delete document.documentElement.dataset.pageScrollBar;
  listeners.forEach((listener) => listener());
}

/** Turns the bar on once for an account that asked for it. A saved choice always wins. */
export function keepPageScrollBarFor(wallet: string | null | undefined): void {
  if (wallet && stored() === null && ASKED_FOR_IT.has(wallet.toLowerCase())) setPageScrollBar(true);
}

export function subscribePageScrollBar(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
