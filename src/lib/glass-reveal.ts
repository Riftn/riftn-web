/**
 * Fading a page in without breaking its glass.
 *
 * A frosted panel blurs what is behind it, but only as far as the nearest
 * see-through parent. While a whole page faded in, every panel on it lost its
 * frost: words stood on the sharp scenery, then the frost snapped in on the
 * last frame. Here each panel comes in by itself, its blur growing with its
 * tint, and only what is on it (or beside it) fades.
 */
interface Parts { glass: Element[]; plain: Element[] }

/** Past this many elements the page is too big to look through before a frame. */
const MOST = 700;

/** The glass on the first screen and everything that stands next to it, or null when the page has none. */
export function glassParts(root: HTMLElement): Parts | null {
  if (typeof root.animate !== 'function' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null;
  const bottom = window.innerHeight;
  const parts: Parts = { glass: [], plain: [] };
  let seen = 0;
  /** Glass, or something that holds glass, or nothing of the kind; `off` is out of view. */
  const look = (el: Element): 'glass' | 'plain' | 'off' => {
    if (++seen > MOST) return 'off';
    const style = getComputedStyle(el);
    if (style.display === 'none') return 'off';
    if (style.display !== 'contents') {
      const box = el.getBoundingClientRect();
      if (box.top >= bottom || box.bottom < 0) return 'off';
      if (el !== root && (style.backdropFilter || 'none') !== 'none') { parts.glass.push(el); return 'glass'; }
    }
    const children = [...el.children];
    const kinds = children.map(look);
    if (!kinds.includes('glass')) return 'plain';
    children.forEach((child, i) => { if (kinds[i] === 'plain') parts.plain.push(child); });
    return 'glass';
  };
  return look(root) === 'glass' && seen <= MOST ? parts : null;
}

/** As in skeleton.css `page-in`: what is first drawn at 0 never counts in the browser's page timing. */
const CLEAR = { opacity: 0.01 };

export function revealGlass({ glass, plain }: Parts, ms: number): void {
  const timing = { duration: ms, easing: 'ease-out' };
  for (const el of glass) {
    el.animate([{ backdropFilter: 'blur(0px) saturate(1)', backgroundColor: 'transparent', borderColor: 'transparent', boxShadow: 'none' }, {}], timing);
    for (const child of el.children) child.animate([CLEAR, {}], timing);
  }
  for (const el of plain) el.animate([CLEAR, {}], timing);
}
