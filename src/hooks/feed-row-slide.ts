export type Row = { element: Element; top: number; bottom: number };

const SLIDE_MS = 280;
const EASE = 'cubic-bezier(0.25, 0.8, 0.25, 1)';

const still = () => document.documentElement.classList.contains('reduce-motion')
  || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const down = (by: number) => `translateY(${by}px)`;

/**
 * Chrome compares where every picture and pane was with where it is, and gets
 * it wrong for one inside a rounded box that is being moved by a transform: a
 * post that never left its place on screen counts as a jump of the whole
 * screen. What has just been drawn is not compared. Nothing is painted between.
 */
const drawAfresh = (element: HTMLElement) => {
  if (!('LayoutShift' in window)) return;
  const own = element.style.display;
  element.style.display = 'none';
  void getComputedStyle(element).display;
  element.style.display = own;
};

/**
 * Moves posts to their new place when a post joins or leaves above them, so a
 * reader at the top of a feed sees the new one come in instead of the page
 * jumping. The posts are put back where they were before anything is painted
 * and slide from there; the new ones fade in.
 */
export function feedRowSlide() {
  /** The rows on their way: how far each is from its own place now, and how to stop it. */
  const sliding = new Map<Element, { offset: () => number; stop: () => void }>();
  const offset = (element: Element): number => sliding.get(element)?.offset() ?? 0;

  const run = (element: HTMLElement, from: number, to: number) => {
    sliding.get(element)?.stop();
    drawAfresh(element);
    const animation = element.animate([{ transform: down(from) }, { transform: down(to) }], { duration: SLIDE_MS, easing: EASE });
    const stop = () => { sliding.delete(element); animation.cancel(); };
    sliding.set(element, { stop, offset: () => from + (to - from) * (animation.effect?.getComputedTiming().progress ?? 0) });
    animation.onfinish = stop;
  };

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
      const by = was ? row.top - was.top : 0;
      return Math.abs(by) >= 1 && (shows(row.top - by, row.bottom - by) || shows(row.top, row.bottom)) ? [{ row, by }] : [];
    });
    // Nothing on screen stayed: this is another list, not a new post.
    if (!moved.some(({ row, by }) => shows(row.top - by, row.bottom - by)) || still()) return;
    for (const { row, by } of moved) {
      // Pushed far below the screen, it only travels to the edge.
      if ('animate' in row.element) run(row.element as HTMLElement, offset(row.element) - by, Math.min(0, screen - (line + row.top)));
    }
    for (const row of joined) {
      if (shows(row.top, row.bottom)) row.element.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: SLIDE_MS, easing: EASE });
    }
  };

  return { offset, slide, stop: () => { for (const { stop } of [...sliding.values()]) stop(); } };
}
