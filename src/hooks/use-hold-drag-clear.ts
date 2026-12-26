import { useCallback, useEffect, useRef, type RefObject } from 'react';

/** Hold this long without moving before a drag counts. A scroll moves sooner. */
export const CLEAR_HOLD_MS = 300;
/** How far the held finger then travels to clear the screen. */
export const CLEAR_DRAG_PX = 32;
const STILL_PX = 10;

/** The part of the chat, measured from its top edge, that takes the hold and drag. */
export const clearZone = (height: number) => Math.min(96, height * 0.35);

/**
 * Hold still near the top of the live chat, then drag, to clear the screen.
 * A finger that moves before the hold is up is a scroll, and stays one. A line
 * held there opens its menu when the finger lifts, so the drag comes first:
 * hand the opening to `defer`, which returns false when it should open now.
 */
export function useHoldDragClear(list: RefObject<HTMLElement | null>, onClear: (() => void) | null) {
  const clear = useRef(onClear);
  clear.current = onClear;
  const touching = useRef(false);
  const pending = useRef<(() => void) | null>(null);
  const on = !!onClear;

  useEffect(() => {
    const el = list.current;
    if (!on || !el) return;
    let timer = 0;
    let armed = false;
    let start = { x: 0, y: 0 };
    let opening = 0;

    const stop = () => {
      window.clearTimeout(timer);
      touching.current = false;
      armed = false;
      pending.current = null;
      window.removeEventListener('pointermove', pointerMove, true);
      window.removeEventListener('touchmove', touchMove, true);
      window.removeEventListener('touchend', end, true);
      window.removeEventListener('touchcancel', stop, true);
    };
    const moved = (x: number, y: number) => {
      const far = Math.hypot(x - start.x, y - start.y);
      if (!armed) {
        if (far > STILL_PX) stop();
      } else if (far >= CLEAR_DRAG_PX) {
        stop();
        clear.current?.();
      }
    };
    // Once held, the drag is ours: the room pager must not turn it into a page.
    const pointerMove = (e: PointerEvent) => { if (armed) e.stopPropagation(); };
    const touchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return stop();
      if (armed) e.stopPropagation();
      moved(e.touches[0].clientX, e.touches[0].clientY);
    };
    const end = () => {
      const open = armed ? pending.current : null;
      stop();
      // After the browser's own click, which would land on the sheet and close it.
      if (open) opening = window.setTimeout(open, 60);
    };
    const down = (e: TouchEvent) => {
      stop();
      if (e.touches.length !== 1) return;
      const { clientX: x, clientY: y } = e.touches[0];
      const box = el.getBoundingClientRect();
      if (y - box.top > clearZone(box.height)) return;
      start = { x, y };
      touching.current = true;
      timer = window.setTimeout(() => { armed = true; }, CLEAR_HOLD_MS);
      window.addEventListener('pointermove', pointerMove, true);
      window.addEventListener('touchmove', touchMove, { capture: true, passive: true });
      window.addEventListener('touchend', end, true);
      window.addEventListener('touchcancel', stop, true);
    };
    el.addEventListener('touchstart', down, { passive: true });
    return () => {
      el.removeEventListener('touchstart', down);
      window.clearTimeout(opening);
      stop();
    };
  }, [list, on]);

  return useCallback((open: () => void) => {
    if (!touching.current) return false;
    pending.current = open;
    return true;
  }, []);
}
