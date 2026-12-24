import { useEffect, useRef, type MutableRefObject, type RefObject } from 'react';

/** Close enough to the last line to count as reading along. */
export const AT_END_PX = 48;
/** A flick keeps the list gliding this long after the finger is up. */
const GLIDE_MS = 2500;

export const isAtEnd = (el: Pick<HTMLElement, 'scrollHeight' | 'scrollTop' | 'clientHeight'>) =>
  el.scrollHeight - el.scrollTop - el.clientHeight < AT_END_PX;

/**
 * Whether a chat list should move to each new line: yes while the reader is at
 * the end, no once they scroll back to read, and yes again when they return.
 *
 * Only the reader's own scrolling lets go of the end. The list also moves by
 * itself (a line arriving, the oldest one dropping off at the cap, a smooth
 * scroll still on its way down) and none of that means "stop following".
 */
export function useFollowNewest(listRef: RefObject<HTMLElement>): MutableRefObject<boolean> {
  const following = useRef(true);
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    let touchedAt = -Infinity;
    let last = el.scrollTop;
    const touched = () => { touchedAt = performance.now(); };
    const onScroll = () => {
      const up = el.scrollTop < last;
      last = el.scrollTop;
      if (isAtEnd(el)) following.current = true;
      else if (up && performance.now() - touchedAt < GLIDE_MS) following.current = false;
    };
    const inputs = ['wheel', 'touchmove', 'pointerdown', 'keydown'] as const;
    inputs.forEach((name) => el.addEventListener(name, touched, { passive: true }));
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      inputs.forEach((name) => el.removeEventListener(name, touched));
      el.removeEventListener('scroll', onScroll);
    };
  }, [listRef]);
  return following;
}
