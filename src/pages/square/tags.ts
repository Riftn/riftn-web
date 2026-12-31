import type { Tag } from './walk';

/**
 * Names and speech bubbles over people's heads. They move with every picture, so they
 * are put in place by hand: the page around them is not drawn again for it.
 */
export function overheads(name: (n: number) => string, says: (n: number) => string) {
  type Head = { box: HTMLElement; who: HTMLElement; bubble: HTMLElement; name: string; says: string };
  const heads = new Map<number, Head>();
  return (over: HTMLElement | null, tags: Tag[]) => {
    if (!over) return;
    const shown = new Set(tags.map(({ n }) => n));
    for (const [n, { box }] of heads) if (!shown.has(n) || box.parentNode !== over) { box.remove(); heads.delete(n); }
    for (const { n, x, y, size, line } of tags) {
      let head = heads.get(n);
      if (!head) {
        const box = document.createElement('span'), bubble = document.createElement('em'), who = document.createElement('b');
        bubble.dir = 'auto'; box.append(bubble, who); over.append(box);
        heads.set(n, head = { box, who, bubble, name: '', says: '' });
      }
      const called = name(n), words = line ?? says(n);
      if (head.name !== called) head.who.textContent = head.name = called;
      if (head.says !== words) head.bubble.textContent = head.says = words;
      head.box.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) scale(${size.toFixed(2)})`;
    }
  };
}
