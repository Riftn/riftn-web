import { useEffect, useLayoutEffect, useReducer, useRef, type RefObject } from 'react';
import { isFeedScrolling, subscribeFeedScrollSettled } from '@/lib/feed-scroll-activity';

const displayed = new Map<string, number>();
const subscriptions = new Map<Element, Set<(visible: boolean) => void>>();
let observer: IntersectionObserver | undefined;

// Keep the reserved height (column width / reserved aspect) when a stream
// turns out to be narrower. The player and its controls shrink together.
export function fitPortraitStream(reserved: number, measured: number) {
  const aspect = measured > 0 && measured < 1 && measured < reserved ? measured : reserved;
  return { aspect, widthFraction: aspect / reserved };
}

function remember(key: string, ratio: number) {
  displayed.set(key, ratio);
  if (displayed.size > 1000) displayed.delete(displayed.keys().next().value!);
}

/**
 * Reserve a frame as it approaches the screen and reuse it on scroll-back.
 * Omit measured to keep that frame through playback and idle periods. Callers
 * that allow a correction after scrolling pass null until they have a size.
 */
export function useFeedFrameAspect(key: string, candidate: number, element: RefObject<HTMLElement>, enabled = true, measured?: number | null): number {
  const valid = Number.isFinite(candidate) && candidate > 0 ? candidate : 1;
  const latest = useRef({ key, candidate: valid });
  latest.current = { key, candidate: valid };
  const frame = useRef({ key, ratio: displayed.get(key) ?? valid, preparing: false });
  if (frame.current.key !== key) frame.current = { key, ratio: displayed.get(key) ?? valid, preparing: false };
  const allowCorrection = enabled && measured !== undefined;
  if (allowCorrection && measured != null && Number.isFinite(measured) && measured > 0 && !isFeedScrolling()) {
    frame.current.ratio = measured;
    remember(key, measured);
  }
  if (enabled && frame.current.preparing && !displayed.has(key) && !isFeedScrolling()) frame.current.ratio = valid;
  const [, update] = useReducer(value => value + 1, 0);
  const pendingMeasurement = useRef(measured);
  pendingMeasurement.current = measured;
  useLayoutEffect(() => {
    if (!enabled) return;
    // Virtualization can remove the card before the visibility callback.
    // Keep its prepared size across recycled rows, even during a fast fling.
    const mounted = frame.current;
    const reserve = () => {
      if (!displayed.has(key)) remember(key, mounted.ratio);
    };
    if (isFeedScrolling()) reserve();
    const unsubscribe = subscribeFeedScrollSettled(() => {
      if (!allowCorrection) return;
      const ratio = pendingMeasurement.current;
      if (ratio != null && Number.isFinite(ratio) && ratio > 0 && displayed.get(key) !== ratio) update();
    }, reserve);
    return () => {
      reserve();
      unsubscribe();
    };
  }, [key, enabled, allowCorrection]);

  useEffect(() => {
    if (!enabled) return;
    const node = element.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    observer ??= new IntersectionObserver(entries => {
      for (const entry of entries) subscriptions.get(entry.target)?.forEach(sync => sync(entry.isIntersecting));
    // Freeze before the screen edge: observer delivery follows layout, so a
    // zero-margin boundary lets late metadata resize a just-entering card.
    }, { rootMargin: '600px 0px' });
    const sync = (visible: boolean) => {
      if (latest.current.key !== key) return;
      const next = frame.current;
      const before = next.ratio;
      if (visible) {
        // Before the first observer delivery, conservatively retain the initial
        // frame. A cached bitmap may decode before visibility is reported.
        if (!displayed.has(key)) {
          remember(key, next.preparing && !isFeedScrolling() ? latest.current.candidate : next.ratio);
        }
        next.preparing = false;
      } else {
        next.preparing = true;
        if (!displayed.has(key) && !isFeedScrolling()) next.ratio = latest.current.candidate;
      }
      // Crossing the observer boundary usually only changes a ref. Avoid
      // rendering the whole card again when the layout is already right.
      next.ratio = displayed.get(key) ?? next.ratio;
      if (next.ratio !== before) update();
    };
    let listeners = subscriptions.get(node);
    if (!listeners) {
      listeners = new Set();
      subscriptions.set(node, listeners);
      observer.observe(node);
    }
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
      if (!listeners.size) {
        subscriptions.delete(node);
        observer?.unobserve(node);
      }
      if (!subscriptions.size) { observer?.disconnect(); observer = undefined; }
    };
  }, [key, element, enabled]);

  return enabled ? displayed.get(key) ?? frame.current.ratio : valid;
}
