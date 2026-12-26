/**
 * Bring the comment a notification named into view, and keep it there until
 * the page has settled.
 *
 * One `scrollIntoView` was not enough on the post page. The row renders while
 * the post above it is still growing: the link preview swaps its skeleton for
 * an image, the media takes its real height, the author thread and the other
 * threads arrive. Every one of those pushed the row down after the scroll had
 * finished, so it came to rest under the comment box at the bottom of the
 * screen. The glow it was given played while it was still off screen.
 *
 * So: centre it, watch the page for size changes and re-centre after each one,
 * and stop as soon as the reader scrolls, taps or types themselves, or after a
 * few seconds.
 *
 * A notification landing (`bringIntoView`) snaps straight there and shows
 * nothing else: the reader asked for that reply and it is in the middle of the
 * screen, so a glow or a wash over it only gets in the way. Search hits in a
 * chat (`bringIntoViewAndFlash`) still flash once at rest, since there the
 * reader is stepping between several lines.
 *
 * @module lib/focus-scroll
 */

const SETTLE_MS = 10000;
const QUIET_MS = 450;
const FLASH_CLASS = 'focus-target-flash';
const FLASH_MS = 2200;

/** Rows already being brought into view, so two callers never fight. */
const active = new WeakSet<Element>();

function centre(el: Element, smooth: boolean) {
  el.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'center', inline: 'nearest' });
}

function flash(el: Element) {
  el.classList.remove(FLASH_CLASS);
  // Restart the animation if the row was flashed before.
  void (el as HTMLElement).offsetWidth;
  el.classList.add(FLASH_CLASS);
  window.setTimeout(() => el.classList.remove(FLASH_CLASS), FLASH_MS);
}

/**
 * Scrolls `el` to the middle of the screen and holds it there through layout
 * shifts, then flashes it once. Returns a function that stops early.
 */
export function bringIntoViewAndFlash(el: Element): () => void {
  return hold(el, true);
}

/**
 * Puts `el` in the middle of the screen at once and holds it there while the
 * page above it finishes loading (images, video, link previews). No glow, no
 * wash, no glide. Returns a function that stops early.
 */
export function bringIntoView(el: Element): () => void {
  return hold(el, false);
}

/**
 * Scrolls only `list` until `row` shows in it, and leaves the page alone.
 * A row taller than the box shows from its top.
 */
export function revealInList(list: HTMLElement, row: Element) {
  const box = list.getBoundingClientRect();
  const at = row.getBoundingClientRect();
  const gap = 8;
  let by = 0;
  if (at.top < box.top + gap || at.height > box.height - 2 * gap) by = at.top - box.top - gap;
  else if (at.bottom > box.bottom - gap) by = at.bottom - box.bottom + gap;
  if (Math.abs(by) < 1) return;
  const still = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  list.scrollTo({ top: list.scrollTop + by, behavior: still ? 'auto' : 'smooth' });
}

function hold(el: Element, withFlash: boolean): () => void {
  if (active.has(el)) return () => {};
  active.add(el);

  // No flash means a notification landing: snap, so the page opens already
  // sitting on the reply instead of gliding to it.
  const reduceMotion = !withFlash || (typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let stopped = false;
  let quietTimer = 0;
  /** Where the row sat after the last correction, to spot one that did nothing. */
  let lastOff = Number.NaN;

  const finish = (showFlash: boolean) => {
    if (stopped) return;
    stopped = true;
    window.clearTimeout(quietTimer);
    window.clearTimeout(hardStop);
    observer?.disconnect();
    for (const type of USER_EVENTS) window.removeEventListener(type, onUser, true);
    active.delete(el);
    if (withFlash && showFlash && !flashed && el.isConnected) flash(el);
  };

  // Flash once the row first stops moving for a beat. Keep watching after
  // that: the author thread and the other threads can still land above it a
  // second later, and the row must not be left under them.
  let flashed = false;
  const armQuiet = () => {
    window.clearTimeout(quietTimer);
    if (!withFlash) return;
    quietTimer = window.setTimeout(() => {
      if (flashed || stopped || !el.isConnected) return;
      flashed = true;
      flash(el);
    }, QUIET_MS);
  };

  // How far the row's middle sits from the screen's middle.
  const offCentre = () => {
    const r = el.getBoundingClientRect();
    return r.top + r.height / 2 - window.innerHeight / 2;
  };

  // Total scrollable height of the page and every box the row sits in. When
  // it grows (posts load under the comments), a scroll that was cut short at
  // the bottom of the page can now go all the way.
  const room = () => {
    let total = document.documentElement.scrollHeight;
    for (let node = el.parentElement; node; node = node.parentElement) total += node.scrollHeight;
    return total;
  };
  let lastRoom = -1;

  const recentre = () => {
    if (stopped || !el.isConnected) return finish(false);
    const off = offCentre();
    // Close enough, or the page cannot scroll any further toward it: a call
    // that moved nothing last time, with no more room since, will move
    // nothing now.
    if (Math.abs(off) < 40) return;
    if (Math.abs(off - lastOff) < 2 && room() === lastRoom) return;
    centre(el, false);
    lastOff = offCentre();
    lastRoom = room();
    armQuiet();
  };

  // The reader took over: leave the page where they put it.
  const onUser = () => finish(true);
  const USER_EVENTS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
  for (const type of USER_EVENTS) window.addEventListener(type, onUser, { capture: true, passive: true });

  const observer = typeof ResizeObserver === 'function'
    ? new ResizeObserver(() => requestAnimationFrame(recentre))
    : null;
  // Every ancestor, not just the body: the comments panel scrolls inside
  // itself on the post page, and content growing in there is a shift the body
  // never sees.
  for (let node = el.parentElement; node && observer; node = node.parentElement) {
    observer.observe(node);
  }

  centre(el, !reduceMotion);
  // A smooth scroll is still travelling; measure where it is heading, not
  // where it is, so the first resize after it does not count as a shift.
  window.setTimeout(() => {
    if (stopped) return;
    lastOff = Number.NaN;
    // A layout shift can cut a smooth scroll short; finish the job.
    recentre();
    armQuiet();
  }, reduceMotion ? 0 : 450);
  const hardStop = window.setTimeout(() => finish(true), SETTLE_MS);

  return () => finish(false);
}
