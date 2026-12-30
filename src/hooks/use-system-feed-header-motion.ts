import { useLayoutEffect, useRef, type RefObject } from 'react';

const OFFSET_VAR = '--system-feed-header-offset';

/**
 * The logo bar and glass pill share the APK's single header translation.
 *
 * The offset is written onto the two elements that read it, never onto
 * <html>: a custom property changed on the root is inherited by every node,
 * so each hide/show restyled the whole feed and
 * hitched the scroll at exactly the moment the bars moved.
 */
export function useSystemFeedHeaderMotion(
  navRef: RefObject<HTMLElement | null>,
  enabled: boolean,
  hidden: boolean,
) {
  // How far the bars travel, measured while the browser has the page laid out
  // anyway. Measured at the moment they go, it laid out the whole page once
  // more inside the tap that opened a menu.
  const travel = useRef<number | null>(null);

  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!enabled || !nav) return;

    const targets = [nav, document.querySelector<HTMLElement>('[data-mobile-header]')];
    const move = (offset: number) => {
      for (const el of targets) el?.style.setProperty(OFFSET_VAR, `${offset}px`);
    };
    const measure = () => {
      const height = nav.offsetHeight;
      // Not on screen right now: what was measured before still counts.
      if (!height && travel.current !== null) return;
      const top = Number.parseFloat(getComputedStyle(nav).top) || 0;
      travel.current = -(height + Math.max(0, top));
      if (hidden) move(travel.current);
    };
    if (!hidden) move(0);
    else if (travel.current === null) measure();
    else move(travel.current);
    // Calls back after the next layout, and whenever the row changes height.
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    window.addEventListener('resize', measure, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      for (const el of targets) el?.style.removeProperty(OFFSET_VAR);
    };
  }, [navRef, enabled, hidden]);
}
