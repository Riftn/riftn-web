import { drawAfresh } from '@/lib/draw-afresh';

export type Row = { element: Element; top: number; bottom: number };

const SLIDE_MS = 280;
const EASE = 'cubic-bezier(0.25, 0.8, 0.25, 1)';

const still = () => document.documentElement.classList.contains('reduce-motion')
  || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const down = (by: number) => `translateY(${by}px)`;

type Timing = { duration: number; easing: string };

/** The rows on their way: how far each is from its own place now, and how to stop it. */
const sliding = new WeakMap<Element, { offset: () => number; stop: () => void }>();
const offsetOf = (element: Element): number => sliding.get(element)?.offset() ?? 0;

/** Slides a row from `from` to `to`, both counted from its own place. */
function run(element: HTMLElement, from: number, to: number, timing: Timing, ended?: () => void): () => void {
  sliding.get(element)?.stop();
  drawAfresh(element);
  const animation = element.animate([{ transform: down(from) }, { transform: down(to) }], timing);
  const stop = () => { sliding.delete(element); animation.cancel(); ended?.(); };
  sliding.set(element, { stop, offset: () => from + (to - from) * (animation.effect?.getComputedTiming().progress ?? 0) });
  animation.onfinish = stop;
  return stop;
}

/** The rows on screen that come after `element`. A long list is taken apart: it is moved row by row. */
function rowsAfter(element: Element): { rows: HTMLElement[]; lists: HTMLElement[] } {
  const screen = window.innerHeight;
  const rows: HTMLElement[] = [];
  const lists: HTMLElement[] = [];
  const take = (row: Element) => {
    const box = row.getBoundingClientRect();
    if (!box.height || box.bottom <= 0 || box.top >= screen || !('animate' in row)) return;
    if (box.height > screen && row.children.length) {
      lists.push(row as HTMLElement);
      Array.from(row.children).forEach(take);
    } else rows.push(row as HTMLElement);
  };
  for (let next = element.nextElementSibling; next; next = next.nextElementSibling) take(next);
  return { rows, lists };
}

/**
 * A list whose rows glide has itself moved in one go. Nobody sees that, but
 * Chrome compares the box too, unless it is hidden in the frame it moves in.
 * Its rows stay visible.
 */
function hideBoxes(lists: HTMLElement[]): void {
  if (!('LayoutShift' in window)) return;
  const seen = lists.flatMap(list => (Array.from(list.children) as HTMLElement[])
    .filter(row => row.style && !lists.includes(row) && getComputedStyle(row).visibility === 'visible'));
  const undo: Array<() => void> = [];
  const set = (element: HTMLElement, value: string) => {
    const own = element.style.visibility;
    element.style.visibility = value;
    undo.push(() => { element.style.visibility = own; });
  };
  for (const row of seen) set(row, 'visible');
  for (const list of lists) set(list, 'hidden');
  // The first frame is the one that moves; it is over when the second begins.
  requestAnimationFrame(() => requestAnimationFrame(() => undo.forEach(put => put())));
}

/**
 * Opens a space in a feed: `open` makes the room at once, and the rows below
 * glide to their new place. Growing the space itself moved the whole page in
 * every frame, which browsers count as a jump each time.
 */
export function glideOpen(space: Element, open: () => void, timing: Timing): void {
  const { rows, lists } = rowsAfter(space);
  const before = rows.map(element => ({ element, was: element.getBoundingClientRect().top }));
  open();
  hideBoxes(lists);
  const moved = before.map(({ element, was }) => ({ element, by: element.getBoundingClientRect().top - was }));
  for (const { element, by } of moved) if (Math.abs(by) >= 1) run(element, offsetOf(element) - by, 0, timing);
}

/**
 * Moves posts to their new place when a post joins or leaves above them, so a
 * reader at the top of a feed sees the new one come in instead of the page
 * jumping. The posts are put back where they were before anything is painted
 * and slide from there; the new ones fade in.
 */
export function feedRowSlide() {
  const running = new Set<() => void>();

  /** `before` and `after` are counted from the same line, which is at `line` on the screen. */
  const slide = (before: Row[], after: Row[], line: number) => {
    const known = new Map(before.map(row => [row.element, row]));
    const joined = after.filter(row => !known.has(row.element));
    if (!joined.length && after.length === before.length) return;
    // Posts side by side also change column, which is not a slide.
    if (after.some((row, i) => i > 0 && row.bottom - row.top > 1 && row.top < after[i - 1].bottom - 1)) return;
    const screen = window.innerHeight;
    const shows = (top: number, bottom: number) => line + bottom > 0 && line + top < screen;
    const moved = after.flatMap(row => {
      const was = known.get(row.element);
      if (!was) return [];
      const by = row.top - was.top;
      // Where it was seen, which is not its own place while it is still on its way.
      const off = offsetOf(row.element);
      const seen = shows(was.top + off, was.bottom + off);
      return Math.abs(by) >= 1 && (seen || shows(row.top, row.bottom)) ? [{ row, by, off, seen }] : [];
    });
    // Nothing on screen stayed: this is another list, not a new post. Unless a post
    // that filled the screen was only taken out, and the ones under it come up.
    if (!moved.some(({ seen }) => seen) && joined.some(row => shows(row.top, row.bottom))) return;
    if (still()) return;
    for (const { row, by, off } of moved) {
      // Pushed far below the screen, it only travels to the edge; from far below, it comes from there.
      if (!('animate' in row.element)) continue;
      const stop = run(row.element as HTMLElement, Math.min(off - by, screen), Math.min(0, screen - (line + row.top)),
        { duration: SLIDE_MS, easing: EASE }, () => running.delete(stop));
      running.add(stop);
    }
    for (const row of joined) {
      if (shows(row.top, row.bottom)) row.element.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: SLIDE_MS, easing: EASE });
    }
  };

  return { offset: offsetOf, slide, stop: () => { for (const stop of [...running]) stop(); } };
}
