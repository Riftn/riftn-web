import { tapVibrate } from '@/lib/tap-vibration';
import { browserLeavesSideways } from '@/lib/sideways-touch';
import { useEffect, useRef, type RefObject } from 'react';

const START = 14;
/** A line that can be answered follows the finger this far by itself, for the reply. */
export const LINE_ROOM = 80;
/** Past this the finger lifts off a hidden chat. A shorter swipe on a line is a reply. */
export const AWAY_AT = 140;

/**
 * Phone live: swipe the chat to the left to put it away. On a line that can be
 * answered (`data-swipe-reply`) the first stretch is that line's own swipe to
 * reply, and the whole chat comes along from there. Rightward drags stay the
 * page's own swipe back.
 */
export function useSwipeAway(list: RefObject<HTMLElement | null>, onAway: (() => void) | null) {
  const away = useRef(onAway);
  away.current = onAway;
  const on = !!onAway;

  useEffect(() => {
    const el = list.current;
    if (!on || !el) return;
    let x0 = 0;
    let y0 = 0;
    let dx = 0;
    let room = 0;
    let state: 'off' | 'maybe' | 'drag' = 'off';
    const leftToUs = browserLeavesSideways();

    const glide = (to: string) => {
      el.style.transition = 'transform 220ms cubic-bezier(.25,.8,.25,1)';
      el.style.transform = to;
    };
    const cancel = () => {
      if (state === 'drag') glide('');
      state = 'off';
    };
    const start = (e: TouchEvent) => {
      cancel();
      if (e.touches.length !== 1) return;
      x0 = e.touches[0].clientX;
      y0 = e.touches[0].clientY;
      dx = 0;
      room = e.target instanceof Element && e.target.closest('[data-swipe-reply]') ? LINE_ROOM : 0;
      state = 'maybe';
    };
    const move = (e: TouchEvent) => {
      if (state === 'off') return;
      if (e.touches.length !== 1) return cancel();
      const mx = e.touches[0].clientX - x0;
      const my = e.touches[0].clientY - y0;
      if (state === 'maybe') {
        if (Math.abs(my) > 12 && Math.abs(my) > Math.abs(mx)) { state = 'off'; return; }
        if (mx > -START || Math.abs(mx) < Math.abs(my) * 1.5) return;
        state = 'drag';
        el.style.transition = 'none';
      }
      dx = Math.min(0, mx);
      el.style.transform = `translateX(${Math.min(0, dx + room)}px)`;
      if (!leftToUs && e.cancelable) e.preventDefault();
    };
    const end = () => {
      const gone = state === 'drag' && dx <= -AWAY_AT;
      if (!gone) return cancel();
      state = 'off';
      glide('translateX(-110%)');
      try { tapVibrate(8); } catch { /* no vibration */ }
      away.current?.();
    };

    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: leftToUs });
    el.addEventListener('touchend', end, { passive: true });
    el.addEventListener('touchcancel', cancel, { passive: true });
    const touchAction = el.style.touchAction;
    if (leftToUs) el.style.touchAction = 'pan-y pinch-zoom';
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', cancel);
      el.style.touchAction = touchAction;
    };
  }, [list, on]);
}
