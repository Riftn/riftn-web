import { useCallback, useEffect, useRef, useState, type RefObject, type TouchEvent, type MouseEvent } from 'react';
import { PULL_CANCEL_MS, PULL_RETURN_MS, dragForPull, pullForDrag, pullShouldRefresh, pullSpringProgress } from '@/lib/pill-pull-motion';

interface UsePullToRefreshOptions {
  /** Opt in on the phone feed; other surfaces retain their existing behaviour. */
  enabled?: boolean;
  pullThreshold?: number;
  onRefresh: () => void;
  isRefreshing: boolean;
  containerRef?: RefObject<HTMLElement>;
  /** Isolate feed motion from the page's React render and data refresh work. */
  motionRef?: RefObject<HTMLElement>;
  onMotion?: (distance: number, pulling: boolean) => void;
}

/**
 * Chrome can be told which way is the page's: a finger moving up scrolls at
 * once, a finger moving down is left to the pull. Nothing has to be asked, so
 * the first swipe on a page starts even while the page is busy.
 */
const browserSharesPull = () => typeof CSS !== 'undefined' && !!CSS.supports?.('touch-action', 'pan-x pan-down pinch-zoom');

export function usePullToRefresh({ enabled = false, pullThreshold = 80, onRefresh, isRefreshing, containerRef, motionRef, onMotion }: UsePullToRefreshOptions) {
  const [pullDistance, setPullDistance] = useState(0);
  const [isPulling, setIsPulling] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const distance = useRef(0);
  const frame = useRef(0);
  const returning = useRef(false);
  const suppressClickUntil = useRef(0);
  // Last two finger samples, for the release speed (a quick flick refreshes too).
  const samples = useRef<{ t: number; y: number }[]>([]);
  const animation = useRef<Animation | null>(null);
  const motion = useRef({ motionRef, onMotion });
  motion.current = { motionRef, onMotion };
  const publish = useCallback((value: number, pulling: boolean) => {
    const node = motion.current.motionRef?.current;
    if (node && !animation.current) {
      node.style.transform = value !== 0 ? `translate3d(0, ${value}px, 0)` : '';
      node.style.willChange = value !== 0 ? 'transform' : '';
    }
    if (motion.current.onMotion) motion.current.onMotion(value, pulling);
    else setPullDistance(value);
  }, []);
  const reset = useCallback(() => {
    cancelAnimationFrame(frame.current);
    animation.current?.cancel(); animation.current = null;
    returning.current = false;
    start.current = null; distance.current = 0;
    setIsPulling(false); publish(0, false);
  }, [publish]);
  const springBack = useCallback((duration = PULL_RETURN_MS) => {
    start.current = null; setIsPulling(false);
    cancelAnimationFrame(frame.current);
    const from = distance.current;
    if (from <= 0 || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { reset(); return; }
    returning.current = true;
    const node = motion.current.motionRef?.current;
    // The compositor can finish the return even when fresh cards occupy JS.
    if (node?.animate) {
      animation.current?.cancel();
      node.style.transform = '';
      animation.current = node.animate(Array.from({ length: 61 }, (_, i) => ({
        transform: `translate3d(0, ${from * (1 - pullSpringProgress(i / 60))}px, 0)`,
        offset: i / 60,
      })), { duration, easing: 'linear' });
    }
    const began = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - began) / duration);
      distance.current = from * (1 - pullSpringProgress(p));
      // The spring passes rest once; finish the invisible tail after that
      // instead of repainting subpixel movement.
      if (p === 1 || (p > .75 && Math.abs(distance.current) < 0.5)) { reset(); return; }
      publish(distance.current, false);
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }, [reset, publish]);
  // A refresh that starts while a finger is pulling (a background one) used to
  // yank the pull away under the finger; the pull now carries on and only
  // skips starting a second refresh.
  useEffect(() => {
    if (!enabled) reset();
  }, [enabled, reset]);
  useEffect(() => () => { cancelAnimationFrame(frame.current); animation.current?.cancel(); }, []);
  const begin = useCallback((x: number, y: number, target: EventTarget | null) => {
    // Never refused for a running refresh or a spring-back still settling:
    // those made a pull do nothing at all, which read as a dead screen.
    if (!enabled || !(target instanceof Element)) return;
    // Big tappable art (a profile cover or photo) opts in with data-pull-through,
    // so a pull can start on it; the click that follows a real pull is dropped.
    const control = target.closest('button, a, input, textarea, select, [role="slider"], [data-no-pull], [data-feed-filter-panel]');
    if (control && !control.closest('[data-pull-through]')) return;
    // Every scroll surface must be at its top; a pull inside a scrolled panel
    // belongs to that panel, rather than refreshing the feed behind it.
    if (window.scrollY > 0 || document.documentElement.scrollTop > 0 || document.body.scrollTop > 0) return;
    let node: Element | null = target;
    while (node) { if (node.scrollTop > 0) return; node = node.parentElement; }
    if (containerRef?.current && !containerRef.current.contains(target)) return;
    // Grabbed while springing back: stop the return and carry on from where
    // the list is, instead of snapping it to the top under the finger.
    let carried = 0;
    if (returning.current) {
      cancelAnimationFrame(frame.current);
      animation.current?.cancel(); animation.current = null;
      returning.current = false;
      carried = dragForPull(distance.current);
    } else {
      distance.current = 0;
    }
    start.current = { x, y: y - carried };
    samples.current = [{ t: performance.now(), y }];
    if (!motion.current.onMotion) setIsPulling(true);
    publish(distance.current, true);
  }, [enabled, containerRef, publish]);
  const move = useCallback((x: number, y: number) => {
    const origin = start.current;
    if (!origin) return;
    const dx = x - origin.x, dy = y - origin.y;
    if (Math.abs(dx) > Math.max(12, Math.abs(dy))) { reset(); return; }
    distance.current = pullForDrag(dy);
    const now = performance.now();
    samples.current.push({ t: now, y });
    while (samples.current.length > 2 && now - samples.current[0].t > 100) samples.current.shift();
    publish(distance.current, true);
  }, [reset, publish]);
  const finish = useCallback(() => {
    if (!start.current) return;
    if (distance.current > 8) suppressClickUntil.current = performance.now() + 450;
    const list = samples.current;
    const first = list[0], last = list[list.length - 1];
    const now = performance.now();
    // px/s as the finger left; a pause before letting go is no flick.
    const span = first && last ? last.t - first.t : 0;
    const speed = span >= 8 && now - last.t < 60 ? ((last.y - first.y) / span) * 1000 : 0;
    const refresh = start.current !== null && pullShouldRefresh(distance.current, speed, pullThreshold);
    springBack(refresh ? PULL_RETURN_MS : PULL_CANCEL_MS);
    if (refresh && !isRefreshing) onRefresh();
  }, [springBack, pullThreshold, isRefreshing, onRefresh]);
  const cancel = useCallback(() => { if (start.current) springBack(PULL_CANCEL_MS); }, [springBack]);
  useEffect(() => {
    const container = containerRef?.current;
    if (!enabled || !container) return;
    // React's delegated touchmove listener is passive. Claim a downward pull
    // before the browser starts scrolling and cancels the custom gesture.
    const claimPull = (event: globalThis.TouchEvent) => {
      const origin = start.current;
      if (!origin || event.touches.length !== 1) return;
      const touch = event.touches[0];
      const dx = touch.clientX - origin.x, dy = touch.clientY - origin.y;
      if (Math.abs(dx) > Math.max(12, Math.abs(dy))) { reset(); return; }
      if (dy > 0 && dy > Math.abs(dx) && event.cancelable) event.preventDefault();
    };
    // A pull that began on tappable art must not also open it on release.
    const dropClick = (event: globalThis.MouseEvent) => {
      if (performance.now() > suppressClickUntil.current) return;
      suppressClickUntil.current = 0;
      event.preventDefault();
      event.stopPropagation();
    };
    // A pull can only begin at the very top. Anywhere else the browser must be
    // free to scroll without asking the page first, so the claim is taken off.
    let claimed = false;
    const claim = (on: boolean) => {
      if (on === claimed) return;
      claimed = on;
      if (browserSharesPull()) { container.style.touchAction = on ? 'pan-x pan-down pinch-zoom' : ''; return; }
      if (on) container.addEventListener('touchmove', claimPull, { passive: false, capture: true });
      else container.removeEventListener('touchmove', claimPull, true);
    };
    const atTop = () => {
      if (window.scrollY > 0) return false;
      for (let node: Element | null = container; node; node = node.parentElement) if (node.scrollTop > 0) return false;
      return true;
    };
    const onScroll = (event: Event) => {
      const scroller = event.target;
      if (scroller instanceof Element && !scroller.contains(container)) return;
      claim(atTop());
    };
    // Where the claim is a listener, the browser waits for the page on every
    // touch. While the page is still being built the first swipe matters more
    // than a pull, so it goes on in the first quiet moment.
    const idle = typeof requestIdleCallback === 'function';
    const arm = idle ? requestIdleCallback(() => claim(atTop())) : window.setTimeout(() => claim(atTop()), 0);
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    container.addEventListener('click', dropClick, true);
    return () => {
      if (idle) cancelIdleCallback(arm); else clearTimeout(arm);
      claim(false);
      window.removeEventListener('scroll', onScroll, true);
      container.removeEventListener('click', dropClick, true);
    };
  }, [enabled, containerRef, reset]);
  return {
    pullDistance,
    isPulling,
    isHoldingAtThreshold: false,
    holdProgress: 0,
    handlers: {
      onTouchStart: (e: TouchEvent) => { if (e.touches.length === 1) begin(e.touches[0].clientX, e.touches[0].clientY, e.target); else reset(); },
      onTouchMove: (e: TouchEvent) => { if (e.touches.length === 1) move(e.touches[0].clientX, e.touches[0].clientY); else reset(); },
      onTouchEnd: finish,
      onTouchCancel: cancel,
      onMouseDown: (e: MouseEvent) => {
        if (e.button !== 0) return;
        begin(e.clientX, e.clientY, e.target);
        if (start.current) e.preventDefault();
      },
      onMouseMove: (e: MouseEvent) => { if (e.buttons === 1) move(e.clientX, e.clientY); },
      onMouseUp: finish,
      onMouseLeave: cancel,
    },
  };
}
