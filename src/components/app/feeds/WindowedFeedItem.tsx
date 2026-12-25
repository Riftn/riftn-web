import { startTransition, useEffect, useRef, useState, type HTMLAttributes, type ReactNode } from 'react';
import { isFeedScrolling, subscribeFeedScrollSettled } from '@/lib/feed-scroll-activity';
import { useDislikeVanish } from '@/hooks/use-dislike-vanish';
import { useRetainedPostPinned } from '@/lib/retained-post-surface';

type Subscription = { intersect: (entry: IntersectionObserverEntry) => void; resize: (entry: ResizeObserverEntry) => void; arrive: () => void };
const subscriptions = new Map<Element, Subscription>();
let visibility: IntersectionObserver | undefined;
let onScreen: IntersectionObserver | undefined;
let sizes: ResizeObserver | undefined;

const isPhone = () => window.innerWidth < 768;
const nextIdle = (run: () => void) => typeof requestIdleCallback === 'function'
  ? requestIdleCallback(run, { timeout: 100 }) : window.setTimeout(run, 16);

/**
 * Runs jobs one at a time in the gaps between frames. Several posts often come
 * into reach together; drawn or cleared in one go they held up the scroll.
 */
function oneByOne() {
  const jobs = new Map<Element, () => void>();
  let waiting = false;
  const run = () => {
    waiting = false;
    const [element, job] = jobs.entries().next().value ?? [];
    if (element && job) { jobs.delete(element); job(); }
    next();
  };
  const next = () => { if (!waiting && jobs.size) { waiting = true; nextIdle(run); } };
  return { add(element: Element, job: () => void) { jobs.set(element, job); next(); }, drop(element: Element) { jobs.delete(element); } };
}
const draws = oneByOne();
const clears = oneByOne();

/** Posts that left while the feed was moving. They go once it has come to rest. */
const leaving = new Map<Element, () => void>();
/** A long run must not pile posts up; past this the oldest goes at once. */
const LEAVING_MAX = 8;
const clearLeaving = () => {
  leaving.forEach((job, element) => clears.add(element, job));
  leaving.clear();
};
function leave(element: Element, job: () => void) {
  if (!isPhone() || !isFeedScrolling()) { job(); return; }
  leaving.delete(element);
  leaving.set(element, job);
  if (leaving.size <= LEAVING_MAX) return;
  const [oldest, clear] = leaving.entries().next().value!;
  leaving.delete(oldest);
  clears.add(oldest, clear);
}
function stay(element: Element) {
  draws.drop(element); clears.drop(element); leaving.delete(element);
}

// The first screen draws only what sits just below it. Once it is up, or the
// moment someone starts to scroll, phones reach two and a half screens ahead:
// a flick covers one screen in a tenth of a second.
let reachFar = false;
let stopActivity: (() => void) | undefined;
let widenTimer: ReturnType<typeof setTimeout> | undefined;
const WIDEN_AFTER = 3000;

function watchReach() {
  return new IntersectionObserver(entries => {
    // Nearest first, so a run back up the feed draws the next post before the far ones.
    const away = ({ boundingClientRect: box }: IntersectionObserverEntry) => Math.max(box.top - window.innerHeight, -box.bottom);
    for (const entry of [...entries].sort((a, b) => away(a) - away(b))) subscriptions.get(entry.target)?.intersect(entry);
  }, {
    // Two screens stay behind for a quick reverse swipe and the full desktop
    // grid buffer. A mouse wheel covers more ground than a swipe, so desktop
    // draws three screens ahead from the start.
    rootMargin: !isPhone() ? '1600px 0px 2600px 0px' : reachFar ? '1600px 0px 2200px 0px' : '1600px 0px 800px 0px',
  });
}
function reachFurther() {
  clearTimeout(widenTimer);
  if (reachFar || !visibility) return;
  reachFar = true;
  if (!isPhone()) return;
  visibility.disconnect();
  visibility = watchReach();
  subscriptions.forEach((_, element) => visibility!.observe(element));
}

function observe(element: HTMLElement, subscription: Subscription) {
  if (!visibility) {
    visibility = watchReach();
    stopActivity = subscribeFeedScrollSettled(clearLeaving, reachFurther);
    widenTimer = setTimeout(() => nextIdle(reachFurther), WIDEN_AFTER);
  }
  // Dragging the scrollbar outruns the buffer above: the card is asked for while
  // still off screen, at low priority, and every further move puts it off again.
  // Reaching the screen itself draws it now.
  onScreen ??= new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) subscriptions.get(entry.target)?.arrive();
  });
  sizes ??= new ResizeObserver(entries => {
    for (const entry of entries) subscriptions.get(entry.target)?.resize(entry);
  });
  subscriptions.set(element, subscription);
  visibility.observe(element);
  onScreen.observe(element);
  sizes.observe(element);
  return () => {
    visibility?.unobserve(element);
    onScreen?.unobserve(element);
    sizes?.unobserve(element);
    subscriptions.delete(element);
    stay(element);
    if (!subscriptions.size) {
      stopActivity?.(); stopActivity = undefined;
      clearTimeout(widenTimer);
      reachFar = false;
      visibility?.disconnect(); onScreen?.disconnect(); sizes?.disconnect();
      visibility = undefined; onScreen = undefined; sizes = undefined;
    }
  };
}

/** Keep the scroll runway, but release distant cards' media, effects and DOM. */
export function WindowedFeedItem({ children, estimatedHeight, eager = false, style, vanishOnDislike, bones, ...props }:
  HTMLAttributes<HTMLDivElement> & {
    estimatedHeight: number; eager?: boolean;
    /** The post in this slot. The slot folds away when the viewer dislikes it. */
    vanishOnDislike?: string | number | null;
    /** The card's loading shape, for the moment a fast scroll gets here first. */
    bones?: ReactNode;
  }) {
  const supported = typeof IntersectionObserver !== 'undefined' && typeof ResizeObserver !== 'undefined';
  const pinned = useRetainedPostPinned(vanishOnDislike);
  const pinnedRef = useRef(pinned);
  pinnedRef.current = pinned;
  const [mounted, setMounted] = useState(eager || !supported);
  const root = useRef<HTMLDivElement>(null);
  const height = useRef<number | null>(null);
  const mountedRef = useRef(mounted);
  mountedRef.current = mounted;

  const vanished = useDislikeVanish(vanishOnDislike, root);
  useEffect(() => {
    if (!supported || vanished || !root.current) return;
    const element = root.current;
    return observe(element, {
      arrive() { stay(element); if (!mountedRef.current) setMounted(true); },
      resize(entry) {
        // Observer measurements do not force synchronous layout during a swipe.
        const box = entry.borderBoxSize?.[0];
        if (mountedRef.current && box && box.blockSize > 0) height.current = box.blockSize;
      },
      intersect(entry) {
        stay(element);
        if (entry.isIntersecting) {
          if (mountedRef.current) return;
          // The observer includes the prefetch buffer. Let taps interrupt
          // rendering distant cards, but never defer a card already in view.
          const rect = entry.boundingClientRect;
          if (rect.top >= window.innerHeight || rect.bottom <= 0) {
            draws.add(element, () => startTransition(() => setMounted(true)));
          } else setMounted(true);
          return;
        }
        if (!mountedRef.current) { setMounted(false); return; }
        const gone = entry.boundingClientRect.height;
        leave(element, () => {
          // Hidden cached tabs and an open dialog must retain their current state.
          if (pinnedRef.current || !gone || element.contains(document.activeElement)
            // During a breakpoint change an exit recorded for the split
            // can arrive after the inline thread has replaced its anchor.
            || element.querySelector('[data-feed-split-anchor], [data-comments-inline]')
            || document.querySelector('[role="dialog"][data-state="open"], [aria-modal="true"]')) return;
          height.current = gone;
          setMounted(false);
        });
      },
    });
  }, [supported, vanished]);

  if (vanished) return null;

  const keepMounted = mounted || pinned;
  return <div {...props} ref={root} data-feed-mounted={keepMounted ? 'true' : 'false'}
    style={keepMounted ? style : { ...style, height: height.current ?? estimatedHeight, boxSizing: 'border-box', overflow: 'hidden', ...(bones ? { contentVisibility: 'auto' as const } : null) }}>
    {keepMounted ? children : bones}
  </div>;
}
