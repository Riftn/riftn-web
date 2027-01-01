import type { Tag } from './walk';

type Rect = { left: number; top: number; right: number; bottom: number };
type Box = { /** The middle of its foot. */ x: number; y: number; w: number; h: number };
/** Room between a bubble and whatever is next to it. */
const GAP = 6;
/** How often the buttons and panels around the picture are looked up again, in milliseconds. */
const LOOK = 250;

/** Where bubbles go so that all of each can be read: on the screen, clear of the panels and of each other, as near to their heads as that allows. */
export function settled(boxes: Box[], wide: number, high: number, panels: Rect[]) {
  const taken = [...panels];
  return boxes.map(({ x, y, w, h }) => {
    const inX = (left: number) => Math.max(GAP, Math.min(wide - w - GAP, left)), inY = (top: number) => Math.max(GAP, Math.min(high - h - GAP, top));
    const covered = (left: number, top: number) => taken.reduce((sum, one) => sum + Math.max(0, Math.min(left + w, one.right) - Math.max(left, one.left)) * Math.max(0, Math.min(top + h, one.bottom) - Math.max(top, one.top)), 0);
    const left = inX(x - w / 2), top = inY(y - h); let best = { left, top }, least = covered(left, top);
    if (least) {
      let near = 0;
      const lefts = [left, ...taken.flatMap(one => [inX(one.left - w - GAP), inX(one.right + GAP)])], tops = [top, ...taken.flatMap(one => [inY(one.top - h - GAP), inY(one.bottom + GAP)])];
      // Where a small screen has no room for everything, as little as possible is hidden.
      for (const l of lefts) for (const t of tops) { const under = covered(l, t), far = Math.hypot(l - left, t - top); if (under < least || under === least && far < near) { least = under; near = far; best = { left: l, top: t }; } }
    }
    taken.push({ left: best.left, top: best.top, right: best.left + w, bottom: best.top + h });
    return { x: best.left + w / 2, y: best.top + h };
  });
}

/**
 * Names and speech bubbles over people's heads. They move with every picture, so they
 * are put in place by hand: the page around them is not drawn again for it.
 */
export function overheads(name: (n: number) => string, quietly: (n: number) => boolean = () => false) {
  type Head = { box: HTMLElement; who: HTMLElement; bubble: HTMLElement; name: string; says: string; w: number; h: number; /** How far it has moved off its head. */ dx: number; dy: number };
  const heads = new Map<number, Head>();
  let panels: Rect[] = [], wide = 0, high = 0, looked = -Infinity, before = 0;
  const look = (over: HTMLElement) => {
    const now = performance.now(); if (now - looked < LOOK) return; looked = now;
    const { left, top, width, height } = over.getBoundingClientRect(); wide = width; high = height;
    panels = [...over.parentElement?.querySelectorAll('.square-top,.square-halls,.square-panel,.square-radio,.square-feel,.square-stick,.square-chat-open,.square-offer,.square-who') ?? []].map(one => {
      const box = one.getBoundingClientRect(); return { left: box.left - left, top: box.top - top, right: box.right - left, bottom: box.bottom - top };
    });
  };
  return (over: HTMLElement | null, tags: Tag[]) => {
    if (!over) return;
    const time = performance.now(), slid = 1 - Math.exp((before - time) / 90); before = time;
    const shown = new Set(tags.map(({ n }) => n));
    for (const [n, { box }] of heads) if (!shown.has(n) || box.parentNode !== over) { box.remove(); heads.delete(n); }
    const fresh: Head[] = [];
    for (const { n, line = '' } of tags) {
      let head = heads.get(n);
      if (!head) {
        const box = document.createElement('span'), bubble = document.createElement('em'), who = document.createElement('b');
        bubble.dir = 'auto'; box.append(bubble, who); over.append(box);
        heads.set(n, head = { box, who, bubble, name: '', says: '', w: 0, h: 0, dx: NaN, dy: NaN });
      }
      const called = name(n); if (head.name === called && head.says === line) continue;
      if (head.name !== called) head.who.textContent = head.name = called;
      if (head.says !== line) { if (!head.says || !line) head.dx = head.dy = NaN; head.bubble.textContent = head.says = line; head.box.toggleAttribute('data-says', !!line); head.box.toggleAttribute('data-private', !!line && quietly(n)); }
      if (line) fresh.push(head);
    }
    const speaking = tags.filter(({ line }) => line);
    if (speaking.length) { look(over); for (const head of fresh) { head.w = head.box.offsetWidth; head.h = head.box.offsetHeight; } }
    const spots = new Map(settled(speaking.map(({ n, x, y, size }) => { const { w, h } = heads.get(n)!; return { x, y, w: w * size, h: h * size }; }), wide, high, panels).map((spot, i) => [speaking[i].n, spot]));
    for (const { n, x, y, size } of tags) {
      const head = heads.get(n)!, spot = spots.get(n); let dx = 0, dy = 0;
      if (spot) {
        // It slides to a new place instead of jumping there.
        const ease = (from: number, to: number) => Number.isNaN(from) ? to : from + (to - from) * slid;
        dx = head.dx = ease(head.dx, spot.x - x); dy = head.dy = ease(head.dy, spot.y - y);
      }
      head.box.style.transform = `translate(${(x + dx).toFixed(1)}px, ${(y + dy).toFixed(1)}px) translate(-50%, -100%) scale(${size.toFixed(3)})`;
    }
  };
}
