import { useCallback, useRef } from 'react';
import { feedRowSlide, type Row } from './feed-row-slide';
import { skipScrollForNav } from './use-scroll-direction';

/** A post with less than this left on screen has been read: hold the next one. */
const LEFT_BEHIND = 24;
/** This long without the page moving, and it is at rest. */
const STILL_MS = 150;
/** What changes this soon after a tap is the answer to it: it shows at once. */
const TAP_ANSWER_MS = 500;

const TOUCHES = ['touchstart', 'touchend', 'touchcancel'] as const;

const canHold = () => typeof ResizeObserver === 'function' && typeof CSS !== 'undefined' && !!CSS.supports;
/** On iPhones moving the page ends the glide, and the browser never holds a place itself. */
export const glideStops = () => !CSS.supports('overflow-anchor', 'auto') || CSS.supports('-webkit-touch-callout', 'none');

/**
 * Keeps the post on screen where it is when a post above it changes height or
 * a row joins above it, also in the middle of a glide.
 *
 * Browsers do this themselves, but give up as long as anything around the posts
 * is being moved by a transform. The cut under the feed's pill moves with every
 * frame of a scroll (use-feed-swallow-clip), so on phones they gave up through
 * the whole glide and the posts jumped under the reader. This does it for them:
 * after the browser has laid the posts out, before it paints them.
 *
 * With `later`, a page on the move is not touched: the list itself is shifted
 * by the same amount, and the page takes that over once it is at rest.
 *
 * At the top of the list there is no place to hold: a new post comes in there,
 * and the ones under it slide down for it (feed-row-slide). Without `hold` that
 * is all this does, and the browser holds the place further down.
 */
export function holdFeedPlace(column: HTMLElement, later = false, hold = true): () => void {
  // One or the other: both would move the page twice.
  const area = column.closest<HTMLElement>('[data-feed-root]') ?? column;
  const browsers = area.style.overflowAnchor;
  if (hold) area.style.overflowAnchor = 'none';

  let rows: Row[] = [];
  // What stands before the list (your own new post, a boosted one), and how far down the list starts.
  let ahead: Row[] = [];
  let lead = 0;
  const frame = column.parentElement ?? column;
  const slides = feedRowSlide();
  // The page on its way to the top after a tap: moving it would stop it there.
  let tapped = false;
  let tapAt = -Infinity;
  let movedAt = -Infinity;
  let ours = false;
  let touched = false;
  // How far the list is shifted, for the page to take over at rest.
  let owed = 0;
  let ownMargin = 0;
  let timer = 0;
  const moving = () => touched || performance.now() - movedAt < STILL_MS;

  const movePage = (by: number) => {
    ours = true;
    skipScrollForNav(by);
    window.scrollBy({ top: by, behavior: 'instant' });
  };
  const settle = () => {
    window.clearTimeout(timer);
    if (!owed) return;
    // Its top is coming into view: a shifted list would cover what is above it.
    const topShows = column.getBoundingClientRect().top > 0;
    if (moving() && !topShows) { timer = window.setTimeout(settle, STILL_MS); return; }
    const by = owed;
    owed = 0;
    column.style.removeProperty('margin-top');
    // On its way to the top after a tap, the page is left to get there.
    if (!(tapped && moving())) movePage(by);
  };
  const shiftList = (by: number) => {
    if (!owed) ownMargin = parseFloat(getComputedStyle(column).marginTop) || 0;
    owed += by;
    column.style.marginTop = `${ownMargin - owed}px`;
    window.clearTimeout(timer);
    timer = window.setTimeout(settle, STILL_MS);
  };

  const onScroll = (event: Event) => {
    if (event.target !== document) return;
    if (ours) { ours = false; return; }
    movedAt = performance.now();
    if (owed && column.getBoundingClientRect().top > 0) settle();
  };
  const onReader = () => { tapped = false; };
  const onTouch = (event: TouchEvent) => { touched = event.touches.length > 0; };
  const onTap = () => { tapped = true; tapAt = performance.now(); };

  const measure = (elements: Iterable<Element>, origin: number): Row[] => Array.from(elements, element => {
    const box = element.getBoundingClientRect();
    const from = origin + slides.offset(element);
    return { element, top: box.top - from, bottom: box.bottom - from };
  });
  const standsBefore = () => {
    const found: Element[] = [];
    for (let it = column.previousElementSibling; it; it = it.previousElementSibling) found.unshift(it);
    return found;
  };
  const lower = (list: Row[], by: number) => list.map(row => ({ ...row, top: row.top + by, bottom: row.bottom + by }));

  const look = () => {
    const last = rows;
    const were = lower([...ahead, ...rows], lead);
    // Another tab is showing.
    if (!column.offsetParent) { rows = []; return; }
    const origin = column.getBoundingClientRect().top;
    const start = frame.getBoundingClientRect().top;
    rows = measure(column.children, origin);
    ahead = measure(standsBefore(), origin);
    lead = origin - start;
    if (!last.length) return;
    const line = LEFT_BEHIND - origin;
    // Above the first post, new ones are meant to be seen coming in.
    if (line <= LEFT_BEHIND) {
      if (performance.now() - tapAt > TAP_ANSWER_MS) slides.slide(were, lower([...ahead, ...rows], lead), start);
      return;
    }
    if (!hold || (tapped && performance.now() - movedAt < STILL_MS)) return;
    const held = last.find(row => row.bottom > line && row.element.parentElement === column);
    if (!held || held.top > line + window.innerHeight) return;
    const moved = rows.find(row => row.element === held.element)!.top - held.top;
    if (Math.abs(moved) < 0.5) return;
    if (later && moving()) shiftList(moved);
    else movePage(moved);
  };

  const observer = new ResizeObserver(look);
  observer.observe(column);
  // A browser has already counted a jump by the time it reports a size, also one
  // that is then undone before it is painted. A row that joins is dealt with
  // sooner: right after it is put in. One before the list (a boosted post) changes
  // only what holds them both.
  const joins = new MutationObserver(look);
  joins.observe(column, { childList: true });
  if (frame !== column) joins.observe(frame, { childList: true });
  window.addEventListener('scroll', onScroll, { passive: true, capture: true });
  window.addEventListener('touchmove', onReader, { passive: true, capture: true });
  window.addEventListener('wheel', onReader, { passive: true, capture: true });
  window.addEventListener('click', onTap, true);
  window.addEventListener('keydown', onTap, true);
  if (later) for (const type of TOUCHES) window.addEventListener(type, onTouch, { passive: true, capture: true });
  return () => {
    observer.disconnect();
    joins.disconnect();
    slides.stop();
    window.clearTimeout(timer);
    if (owed) column.style.removeProperty('margin-top');
    if (later) for (const type of TOUCHES) window.removeEventListener(type, onTouch, { capture: true });
    window.removeEventListener('scroll', onScroll, { capture: true });
    window.removeEventListener('touchmove', onReader, { capture: true });
    window.removeEventListener('wheel', onReader, { capture: true });
    window.removeEventListener('click', onTap, true);
    window.removeEventListener('keydown', onTap, true);
    if (hold) area.style.overflowAnchor = browsers;
  };
}

/** The ref for a one-column list of posts. Computers hold the place by themselves. */
export function useHoldFeedPlace(): (column: HTMLElement | null) => void {
  const stop = useRef<() => void>();
  return useCallback((column: HTMLElement | null) => {
    stop.current?.();
    stop.current = column && canHold()
      ? holdFeedPlace(column, glideStops(), window.matchMedia('(max-width: 767px)').matches) : undefined;
  }, []);
}
