import { useLayoutEffect, useRef, type RefObject } from 'react';

const OPEN_MS = 240;

/**
 * A card that only shows for some people (badges, a pet, books) cannot hold a
 * space while it loads. When its data lands after the page is up, this opens
 * the space gently, so what sits below slides down instead of jumping.
 */
export function useLateArrival(ref: RefObject<HTMLElement>, shown: boolean): void {
  const wasShown = useRef(shown);
  useLayoutEffect(() => {
    const arrived = shown && !wasShown.current;
    wasShown.current = shown;
    const element = ref.current;
    if (!arrived || !element?.animate) return;
    const box = element.getBoundingClientRect();
    if (!box.height || box.top < 0 || box.top > window.innerHeight) return;
    if (document.documentElement.classList.contains('reduce-motion') || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const style = getComputedStyle(element);
    const closed = { height: '0px', marginTop: '0px', marginBottom: '0px', paddingTop: '0px', paddingBottom: '0px', opacity: 0, overflow: 'hidden' };
    const open = { height: style.height, marginTop: style.marginTop, marginBottom: style.marginBottom, paddingTop: style.paddingTop, paddingBottom: style.paddingBottom, opacity: 1, overflow: 'hidden' };
    const animation = element.animate([closed, open], { duration: OPEN_MS, easing: 'cubic-bezier(0.25, 0.8, 0.25, 1)' });
    return () => animation.cancel();
  }, [ref, shown]);
}
