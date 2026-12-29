import { useState, useRef, useCallback, useLayoutEffect, useEffect, useContext } from 'react';
import type { RefObject } from 'react';
import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';

/**
 * Hook that manages a floating overlay indicator for tab rows.
 * The indicator is rendered in an overflow-visible layer ABOVE the
 * scroll container so spring animations are never clipped.
 */
export function useTabIndicator<T extends string>(
  activeTab: T,
  layoutShiftKey?: string | number | boolean,
  isDraggingRef?: RefObject<boolean>,
  shrinkWidthByPercent: number = 0,
) {
  const pageActive = useContext(CachedPageActiveContext);
  const pageActiveRef = useRef(pageActive);
  useLayoutEffect(() => { pageActiveRef.current = pageActive; }, [pageActive]);
  const layerRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<Partial<Record<T, HTMLElement | null>>>({});
  const trackingRafRef = useRef<number | null>(null);
  const initialTabRef = useRef<T>(activeTab);
  const previousTab = useRef(activeTab);
  const previousLayout = useRef(layoutShiftKey);
  const [rect, setRect] = useState({ x: 0, y: 0, width: 0, height: 0, ready: false });
  const measuredRef = useRef<T | null>(null);
  const shrinkFactor = 1 - shrinkWidthByPercent / 100;


  const update = useCallback(() => {
    // Cached routes remain mounted. Never replace the visible geometry with
    // their collapsed layout while another page is active.
    if (!pageActiveRef.current) return;
    const layer = layerRef.current;
    const btn = buttonRefs.current[activeTab];
    if (!layer || !btn) return;

    // A page that loads behind its placeholder is hidden while this first
    // measures, and nothing measures again when it is shown: take that one.
    // The same goes for a tab picked back there (a link to ?tab=videos): the
    // mark stood on the first tab for as long as the page was open.
    if (measuredRef.current === activeTab && getComputedStyle(layer).visibility === 'hidden') return;
    const lr = layer.getBoundingClientRect();
    // A cached/hidden row can have zero width but retain its 36px height.
    // Accepting that layout collapses the selection into a bright sliver.
    if (lr.width <= 0 || lr.height <= 0) return;

    const br = btn.getBoundingClientRect();
    if (br.width <= 0 || br.height <= 0) return;
    const width = br.width * shrinkFactor;
    const next = {
      x: br.left - lr.left + (br.width - width) / 2,
      y: br.top - lr.top,
      width,
      height: br.height,
      ready: true,
    };
    measuredRef.current = activeTab;


    setRect((prev) => (
      prev.x === next.x &&
      prev.y === next.y &&
      prev.width === next.width &&
      prev.height === next.height &&
      prev.ready === next.ready
    ) ? prev : next);
  }, [activeTab, shrinkFactor, pageActive]);


  const stopTracking = useCallback(() => {
    if (trackingRafRef.current !== null) {
      cancelAnimationFrame(trackingRafRef.current);
      trackingRafRef.current = null;
    }
  }, []);

  const trackForDuration = useCallback((durationMs = 700) => {
    stopTracking();

    const start = performance.now();
    const tick = () => {
      update();
      if (performance.now() - start < durationMs) {
        trackingRafRef.current = requestAnimationFrame(tick);
      } else {
        trackingRafRef.current = null;
      }
    };

    trackingRafRef.current = requestAnimationFrame(tick);
  }, [stopTracking, update]);

  const onScroll = useCallback(() => {
    // Transition tracking already measures once per frame. Share its slot
    // with scrolling so simultaneous scroll events can't queue duplicate reads.
    if (trackingRafRef.current !== null) return;
    trackingRafRef.current = requestAnimationFrame(() => {
      trackingRafRef.current = null;
      update();
    });
  }, [update]);

  useLayoutEffect(() => stopTracking, [stopTracking, update]);

  const setRef = useCallback((key: T) => (el: HTMLElement | null) => {
    buttonRefs.current[key] = el;
    // Callback refs reattach on every render. Measuring for every button
    // forces layout repeatedly while the rest of the shell is mounting.
    if (el && key === activeTab && typeof ResizeObserver === 'undefined') {
      requestAnimationFrame(update);
    }
  }, [activeTab, update]);

  // Single layout update on mount and whenever activeTab changes.
  // Skip during drag — drag controls the indicator position directly via DOM,
  // and calling update() here would make GlassIndicator jump to the new tab's
  // position mid-drag, fighting the imperative transform.
  //
  // The first measurement waits a frame (the indicator is not shown until it
  // is ready, so nothing flashes). It lands in the same commit as a whole new
  // page, and two getBoundingClientRect reads per tab row forced layout in
  // the middle of it. Every later one (a tab change, a cached page coming
  // back) stays before paint, so the indicator never shows stale geometry.
  const firstMeasureDoneRef = useRef(false);
  useLayoutEffect(() => {
    if (isDraggingRef?.current) return;
    if (firstMeasureDoneRef.current) {
      update();
      return;
    }
    const frame = requestAnimationFrame(() => {
      firstMeasureDoneRef.current = true;
      if (typeof ResizeObserver === 'undefined') update();
    });
    return () => cancelAnimationFrame(frame);
  }, [update, isDraggingRef]);

  // Only track for duration AFTER user switches tabs (not on initial mount)
  useEffect(() => {
    if (!pageActive) { stopTracking(); return; }
    // A cached page becoming visible is measured by the layout effect.
    // Only an actual tab or layout change needs transition tracking.
    const layoutChanged = previousLayout.current !== layoutShiftKey;
    if (previousTab.current === activeTab && !layoutChanged) return;
    previousTab.current = activeTab;
    previousLayout.current = layoutShiftKey;
    // Skip polling during drag — drag controls indicator position directly via DOM.
    // When activeTab changes mid-drag (boundary crossing), we don't want the RAF loop
    // fighting our imperative transform updates.
    if (isDraggingRef?.current) { stopTracking(); return; }
    // Minimal feed tabs fade their border in place and hide the glass indicator.
    // The layout effect positions the drag target. Scroll and resize still update it.
    if (!layoutChanged && buttonRefs.current[activeTab]?.matches('html[data-theme="minimal"] [data-feed-nav] [data-feed-tab-btn]')) return;
    // User switched tabs or layout shifted — track to stay synced
    trackForDuration(700);
    return stopTracking;
  }, [activeTab, layoutShiftKey, trackForDuration, stopTracking, update, pageActive]);

  useEffect(() => {
    if (!pageActive || typeof ResizeObserver !== 'undefined') return;
    const handler = () => trackForDuration(350);

    window.addEventListener('resize', handler);
    return () => window.removeEventListener('resize', handler);
  }, [update, trackForDuration, pageActive]);

  useEffect(() => {
    if (!pageActive) return;
    const layer = layerRef.current;
    const btn = buttonRefs.current[activeTab];

    if (!layer || !btn || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(() => {
      if (!isDraggingRef?.current) update();
    });

    observer.observe(layer);
    observer.observe(btn);
    // A breakpoint can move the selected button without changing its
    // width. Measure once after layout instead of polling for 350ms.
    const onResize = () => {
      observer.unobserve(layer);
      observer.observe(layer);
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      observer.disconnect();
    };
  }, [activeTab, update, layoutShiftKey, pageActive, isDraggingRef]);

  return { layerRef, setRef, rect, onScroll };
}

