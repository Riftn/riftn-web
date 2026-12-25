import { useEffect, useRef, type MutableRefObject, type RefObject } from 'react';

/** Close enough to the last line to count as reading along. */
export const AT_END_PX = 48;
/** A flick keeps the list gliding this long after the finger is up. */
const GLIDE_MS = 2500;
/** No scrolling for this long: the list has come to rest. */
const REST_MS = 160;

export const isAtEnd = (el: Pick<HTMLElement, 'scrollHeight' | 'scrollTop' | 'clientHeight'>) =>
  el.scrollHeight - el.scrollTop - el.clientHeight < AT_END_PX;

/**
 * Whether a chat list should move to each new line: yes while the reader is at
 * the end, no once they scroll back to read, and yes again when they return.
 *
 * Only the reader's own scrolling lets go of the end. The list also moves by
 * itself (a line arriving, the oldest one dropping off at the cap, a smooth
 * scroll still on its way down) and none of that means "stop following".
 *
 * It lets go on the first pixel, and a finger resting on the list holds it
 * too: waiting for the reader to get clear of the end meant every new line
 * pulled the list back out from under them. A nudge that ends where it began
 * picks the newest line up again once the list is at rest.
 */
export function useFollowNewest(listRef: RefObject<HTMLElement>): MutableRefObject<boolean> {
  const following = useRef(true);
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    let touchedAt = -Infinity;
    let last = el.scrollTop;
    let finger = false;
    /** How far the reader has pulled back since taking hold of a list they were
        following, or null. Counted move by move: older lines joining above
        change scrollTop without the reader going anywhere. */
    let climbed: number | null = null;
    let rest: ReturnType<typeof setTimeout> | undefined;

    const settle = () => {
      if (finger) return;
      const nudged = climbed !== null && climbed < AT_END_PX;
      climbed = null;
      if (following.current || !(nudged || isAtEnd(el))) return;
      following.current = true;
      // Lines landed meanwhile: catch up with them.
      if (!isAtEnd(el)) el.scrollTo?.({ top: el.scrollHeight, behavior: 'smooth' });
    };
    const settleSoon = () => { clearTimeout(rest); rest = setTimeout(settle, REST_MS); };
    const letGo = () => {
      if (following.current) climbed = 0;
      following.current = false;
    };
    const touched = () => { touchedAt = performance.now(); };
    const onTouchEnd = (e: TouchEvent) => { finger = e.touches.length > 0; settleSoon(); };
    const onTouchStart = (e: TouchEvent) => {
      finger = true;
      last = el.scrollTop;
      letGo();
      // A line dropped from the list mid-touch keeps the lift to itself.
      e.target?.addEventListener('touchend', onTouchEnd as EventListener, { passive: true, once: true });
    };
    const onScroll = () => {
      const top = el.scrollTop;
      if (top < last && performance.now() - touchedAt < GLIDE_MS) {
        letGo();
        if (climbed !== null) climbed += last - top;
      } else if (top > last && !finger && isAtEnd(el)) following.current = true;
      last = top;
      settleSoon();
    };
    const inputs = ['wheel', 'touchmove', 'pointerdown', 'keydown'] as const;
    inputs.forEach((name) => el.addEventListener(name, touched, { passive: true }));
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      clearTimeout(rest);
      inputs.forEach((name) => el.removeEventListener(name, touched));
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('scroll', onScroll);
    };
  }, [listRef]);
  return following;
}
