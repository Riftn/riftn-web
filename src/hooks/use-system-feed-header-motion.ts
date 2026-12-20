import { useLayoutEffect, type RefObject } from 'react';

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
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!enabled || !nav) return;

    const targets = [nav, document.querySelector<HTMLElement>('[data-mobile-header]')];
    const clear = () => {
      for (const el of targets) el?.style.removeProperty(OFFSET_VAR);
    };
    // Visible travel is always zero. Reading computed top here forces layout
    // of the newly mounted feed before the browser can paint it.
    if (!hidden) {
      for (const el of targets) el?.style.setProperty(OFFSET_VAR, '0px');
      return clear;
    }
    const measure = () => {
      const top = Number.parseFloat(getComputedStyle(nav).top) || 0;
      const offset = -(nav.offsetHeight + Math.max(0, top));
      for (const el of targets) el?.style.setProperty(OFFSET_VAR, `${offset}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    window.addEventListener('resize', measure, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      clear();
    };
  }, [navRef, enabled, hidden]);
}
