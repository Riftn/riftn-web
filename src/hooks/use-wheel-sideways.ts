import { useEffect, type RefObject } from 'react';

/**
 * Desktop mouse: a plain vertical wheel over a row that scrolls sideways
 * (theme picker, look cards, tab strips) moves that row. Rows hide their
 * scrollbar, so without this a mouse could not reach the cards past the edge.
 * At either end of the row the wheel goes back to scrolling the page.
 */
export function useWheelSideways(ref: RefObject<HTMLElement | null>, enabled: boolean) {
  useEffect(() => {
    const root = ref.current;
    if (!enabled || !root) return;
    const wheel = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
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
    const stopDrag = bindMouseDrag(root, '[data-settings-tabs], [data-settings-options]');
    if (wheel) root.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      stopDrag();
      root.removeEventListener('wheel', onWheel);
    };
  }, [ref, enabled]);
}

// Leave touch scrolling and the active tab's draggable indicator to their own handlers.
export function bindMouseDrag(root: HTMLElement, rowSelector?: string) {
  let active: AbortController | undefined;
  const start = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || event.button !== 0 || event.defaultPrevented) return;
    active?.abort();
    if (!(event.target instanceof Element)) return;
    const row = rowSelector ? event.target.closest<HTMLElement>(rowSelector) : root;
    if (!row || row.scrollWidth <= row.clientWidth + 1) return;

    const { pointerId, clientX, clientY } = event;
    const left = row.scrollLeft;
    const snap = row.style.scrollSnapType;
    let dragging = false;
    const controller = new AbortController();
    active = controller;
    const { signal } = controller;
    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      if (!(e.buttons & 1)) return controller.abort();
      const dx = e.clientX - clientX;
      if (!dragging) {
        const dy = e.clientY - clientY;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return;
        if (Math.abs(dx) <= Math.abs(dy)) return controller.abort();
        // Capture on the row so release cannot click the option under the mouse.
        row.setPointerCapture(pointerId);
        row.style.scrollSnapType = 'none';
        dragging = true;
      }
      row.scrollLeft = left - dx;
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId === pointerId) controller.abort();
    };
    signal.addEventListener('abort', () => {
      if (dragging) row.style.scrollSnapType = snap;
      active = undefined;
    });
    row.addEventListener('dragstart', e => e.preventDefault(), { signal });
    row.addEventListener('lostpointercapture', end, { signal });
    window.addEventListener('pointermove', move, { signal });
    window.addEventListener('pointerup', end, { signal });
    window.addEventListener('pointercancel', end, { signal });
    window.addEventListener('blur', () => controller.abort(), { signal });
  };
  root.addEventListener('pointerdown', start);
  return () => {
    active?.abort();
    root.removeEventListener('pointerdown', start);
  };
}
