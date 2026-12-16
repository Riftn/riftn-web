import { useEffect, type RefObject } from 'react';

/**
 * Desktop mouse: a plain vertical wheel over a row that scrolls sideways
 * (theme picker, look cards, tab strips) moves that row. Rows hide their
 * scrollbar, so without this a mouse could not reach the cards past the edge.
 * At either end of the row the wheel goes back to scrolling the page.
 */
export function useWheelSideways(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = ref.current;
    if (!root || typeof window.matchMedia !== 'function' || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const onWheel = (event: WheelEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.shiftKey || event.deltaX || !event.deltaY || !event.cancelable) return;
      for (let el = event.target instanceof Element ? event.target : null; el && el !== root.parentElement; el = el.parentElement) {
        if (!(el instanceof HTMLElement)) continue;
        const style = getComputedStyle(el);
        const sideways = el.scrollWidth - el.clientWidth;
        const down = el.scrollHeight - el.clientHeight;
        // A row with overflow-x also reports overflow-y auto, and a hover ring
        // can make it a few pixels tall: it is a row while it is wider than tall.
        if (sideways > 1 && sideways > down && /(auto|scroll)/.test(style.overflowX)) {
          const step = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? el.clientWidth : 1;
          const before = el.scrollLeft;
          el.scrollBy({ left: event.deltaY * step, behavior: 'instant' });
          if (el.scrollLeft !== before) event.preventDefault();
          return;
        }
        if (down > 1 && /(auto|scroll)/.test(style.overflowY)) return;
      }
    };
    root.addEventListener('wheel', onWheel, { passive: false });
    return () => root.removeEventListener('wheel', onWheel);
  }, [ref]);
}
