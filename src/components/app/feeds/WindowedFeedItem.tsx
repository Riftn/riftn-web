import { startTransition, useEffect, useRef, useState, type HTMLAttributes, type ReactNode } from 'react';
import { CardPage } from '@/components/app/feeds/CardPage';
import { isFeedScrolling, isFeedTouched, subscribeFeedScrollSettled } from '@/lib/feed-scroll-activity';
import { useDislikeVanish } from '@/hooks/use-dislike-vanish';
import { useRetainedPostPinned } from '@/lib/retained-post-surface';

type Subscription = {
  intersect: (entry: IntersectionObserverEntry, ahead?: boolean) => void;
  resize: (entry: ResizeObserverEntry) => void;
  arrive: () => void;
  /** A post above the screen came within reach, or went out of it. `far`: not among the next few. */
  above: (within: boolean, far?: boolean) => void;
};
const subscriptions = new Map<Element, Subscription>();
let visibility: IntersectionObserver | undefined;
let runway: IntersectionObserver | undefined;
let onScreen: IntersectionObserver | undefined;
let sizes: ResizeObserver | undefined;

const isPhone = () => window.innerWidth < 768;
const nextIdle = (run: (idle?: IdleDeadline) => void, timeout = 100) => typeof requestIdleCallback === 'function'
  ? requestIdleCallback(run, { timeout }) : window.setTimeout(run, 16);

/**
 * Posts are drawn and cleared one at a time, in the gaps between frames, and
 * the next is drawn only once the last is on the page. Handed over together,
 * several came back as one long job that landed after the glide was over.
 */
type Jobs = Map<Element, () => void>;
/** The posts a scroll reaches next. */
const near: Jobs = new Map();
/**
 * Posts beyond those, so the next long flick runs over ones already there.
 * Drawn while no finger is down. A glide keeps its own pace meanwhile: phones
 * move the feed off the main thread.
 */
const ahead: Jobs = new Map();
/** Posts left behind. They go at rest, once there is nothing left to draw. */
const gone: Jobs = new Map();
/** A long run must not pile posts up; past this the oldest goes on the move. */
const GONE_MAX = 8;

function nextJobs(): Jobs | null {
  if (gone.size > GONE_MAX * 2) return gone;
  if (near.size) return near;
  if (gone.size > GONE_MAX) return gone;
  if (ahead.size && !isFeedTouched()) return ahead;
  return gone.size && !isFeedScrolling() ? gone : null;
}
/** The post being drawn, until it is on the page. */
let drawing: Element | null = null;
let drawingTimer: ReturnType<typeof setTimeout> | undefined;
function drawn(element: Element) {
  if (drawing !== element) return;
  clearTimeout(drawingTimer);
  drawing = null;
  work();
}
let turn = 0;
let waiting: Jobs | null = null;
function work() {
  const jobs = drawing ? null : nextJobs();
  // A post about to be reached does not sit out a wait begun for a far one.
  if (!jobs || waiting === near || waiting === jobs) return;
  waiting = jobs;
  const mine = ++turn;
  nextIdle(idle => {
    if (mine !== turn) return;
    waiting = null;
    const now = drawing ? null : nextJobs();
    const [element, job] = now?.entries().next().value ?? [];
    // Too little of this gap left to start a far one in: wait for the next.
    const room = now === near || !idle || idle.didTimeout || idle.timeRemaining() > 3;
    if (now && element && job && room) {
      now.delete(element);
      if (now !== gone) {
        drawing = element;
        drawingTimer = setTimeout(() => drawn(element), 1500);
      }
      job();
    }
    work();
  }, jobs === near ? 100 : 300);
}

function leave(element: Element, job: () => void) {
  if (!isPhone() || !isFeedScrolling()) { job(); return; }
  gone.delete(element);
  gone.set(element, job);
  work();
}
function stay(element: Element) {
  near.delete(element); ahead.delete(element); gone.delete(element);
}

// The first screen draws only what sits just below it. Once it is up, or the
// moment someone starts to scroll, phones reach two and a half screens ahead:
// a flick covers one screen in a tenth of a second.
let reachFar = false;
let stopActivity: (() => void) | undefined;
let widenTimer: ReturnType<typeof setTimeout> | undefined;
const WIDEN_AFTER = 3000;

// Nearest first, so a run back up the feed draws the next post before the far ones.
const away = ({ boundingClientRect: box }: IntersectionObserverEntry) => Math.max(box.top - window.innerHeight, -box.bottom);
const nearestFirst = (entries: IntersectionObserverEntry[]) => [...entries].sort((a, b) => away(a) - away(b));

/** One hard flick travels 3,000 to 5,000px on a phone. */
const RUNWAY_MARGIN = '1600px 0px 5000px 0px';
/** Phones short on memory or on a data saver keep to the nearer reach. */
function roomForRunway() {
  const { deviceMemory, connection } = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return !(deviceMemory && deviceMemory < 4) && !connection?.saveData;
}

/**
 * Posts that went up past the top of the screen, and whether they are within
 * reach. The feed is cut off under the bar at the top, and past a cut an
 * observer sees nothing, however wide its margin: every post counted as far
 * away the moment it went under that bar, so the way back up was empty. How far
 * off these are is read from the page instead, every few hundred pixels.
 */
const above = new Map<Element, boolean>();
const KEEP_ABOVE = 1600;
const LOOK_EVERY = 300;
/** On the way back up a phone makes posts ready further ahead: a flick goes past 1600px. */
let rising = false;
let lookedAt = 0;
let lookFrame = 0;
const reachAbove = () => rising && isPhone() && roomForRunway() ? 3200 : KEEP_ABOVE;
const reachBelow = () => !isPhone() ? 2600 : runway ? 5000 : reachFar ? 2200 : 800;

function lookAbove() {
  const reach = reachAbove();
  let farInARow = 0;
  // Last to leave is nearest. Once a few in a row are out of reach, so are the
  // ones that left before them; those within reach are always looked at.
  for (const [element, within] of [...above].reverse()) {
    if (!within && farInARow > 5) continue;
    const box = element.getBoundingClientRect();
    // On a page that is not showing.
    if (!box.height) continue;
    // Below the reader after a jump to the top: the observers have it again,
    // but say nothing about one that was out of their sight all along.
    if (box.top > window.innerHeight / 2) {
      above.delete(element);
      if (box.top > window.innerHeight + reachBelow()) subscriptions.get(element)?.above(false);
      continue;
    }
    const now = -box.bottom <= reach;
    farInARow = now ? 0 : farInARow + 1;
    if (now === within) continue;
    above.set(element, now);
    subscriptions.get(element)?.above(now, -box.bottom > KEEP_ABOVE);
  }
}
function followAbove({ target }: Event) {
  if (target !== document && !(target instanceof Element && above.size && target.contains(above.keys().next().value!))) return;
  const y = target instanceof Element ? target.scrollTop : window.scrollY;
  if (lookFrame || Math.abs(y - lookedAt) < LOOK_EVERY) return;
  rising = y < lookedAt;
  lookedAt = y;
  if (above.size) lookFrame = requestAnimationFrame(() => { lookFrame = 0; lookAbove(); });
}

function watchRunway() {
  return new IntersectionObserver(entries => {
    for (const entry of nearestFirst(entries)) subscriptions.get(entry.target)?.intersect(entry, true);
  }, { rootMargin: RUNWAY_MARGIN });
}

function watchReach() {
  return new IntersectionObserver(entries => {
    for (const entry of nearestFirst(entries)) {
      // With a runway, a post is let go when it leaves that, not this.
      if (runway && !entry.isIntersecting) continue;
      subscriptions.get(entry.target)?.intersect(entry);
    }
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
  if (roomForRunway()) runway = watchRunway();
  visibility = watchReach();
  subscriptions.forEach((_, element) => { visibility!.observe(element); runway?.observe(element); });
}

function observe(element: HTMLElement, subscription: Subscription) {
  if (!visibility) {
    visibility = watchReach();
    const stopSettled = subscribeFeedScrollSettled(() => { lookAbove(); work(); }, reachFurther);
    window.addEventListener('scroll', followAbove, { passive: true, capture: true });
    stopActivity = () => {
      stopSettled();
      window.removeEventListener('scroll', followAbove, { capture: true });
      cancelAnimationFrame(lookFrame);
      lookFrame = 0; lookedAt = 0; rising = false;
    };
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
  runway?.observe(element);
  onScreen.observe(element);
  sizes.observe(element);
  return () => {
    visibility?.unobserve(element);
    runway?.unobserve(element);
    onScreen?.unobserve(element);
    sizes?.unobserve(element);
    subscriptions.delete(element);
    above.delete(element);
    stay(element);
    drawn(element);
    if (!subscriptions.size) {
      stopActivity?.(); stopActivity = undefined;
      clearTimeout(widenTimer);
      reachFar = false;
      turn++; waiting = null;
      visibility?.disconnect(); runway?.disconnect(); onScreen?.disconnect(); sizes?.disconnect();
      visibility = undefined; runway = undefined; onScreen = undefined; sizes = undefined;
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
  // On the page now, so the next post in line can start.
  useEffect(() => { if (mounted && root.current) drawn(root.current); }, [mounted]);
  useEffect(() => {
    if (!supported || vanished || !root.current) return;
    const element = root.current;
    const draw = (jobs: Jobs) => {
      jobs.set(element, () => startTransition(() => setMounted(true)));
      work();
    };
    const release = (gone: number) => leave(element, () => {
      // Hidden cached tabs and an open dialog must retain their current state.
      if (pinnedRef.current || !gone || element.contains(document.activeElement)
        // During a breakpoint change an exit recorded for the split
        // can arrive after the inline thread has replaced its anchor.
        || element.querySelector('[data-feed-split-anchor], [data-comments-inline]')
        || document.querySelector('[role="dialog"][data-state="open"], [aria-modal="true"]')) return;
      // Its turn to go can come long after it left the screen: a translation
      // or a caption may have changed its height since.
      height.current ??= gone;
      setMounted(false);
    });
    return observe(element, {
      above(within, far) {
        stay(element);
        if (within) { if (!mountedRef.current) draw(far ? ahead : near); }
        else if (mountedRef.current) release(element.getBoundingClientRect().height);
      },
      arrive() { stay(element); if (!mountedRef.current) setMounted(true); },
      resize(entry) {
        // Observer measurements do not force synchronous layout during a swipe.
        const box = entry.borderBoxSize?.[0];
        if (mountedRef.current && box && box.blockSize > 0) height.current = box.blockSize;
      },
      intersect(entry, far) {
        // Already on its way at a nearer reach: the runway has nothing to add.
        if (far && entry.isIntersecting && !mountedRef.current && near.has(element)) return;
        stay(element);
        const box = entry.boundingClientRect;
        if (entry.isIntersecting) {
          above.delete(element);
          if (mountedRef.current) return;
          if (far) { draw(ahead); return; }
          // The observer includes the prefetch buffer. Let taps interrupt
          // rendering distant cards, but never defer a card already in view.
          if (box.top >= window.innerHeight || box.bottom <= 0) draw(near);
          else setMounted(true);
          return;
        }
        // Gone under the bar at the top, which says nothing about how far.
        if (box.height && box.top < window.innerHeight / 2) {
          const within = -box.bottom <= reachAbove();
          above.set(element, within);
          if (within) { if (!mountedRef.current) draw(near); return; }
        }
        if (!mountedRef.current) { setMounted(false); return; }
        release(box.height);
      },
    });
  }, [supported, vanished]);

  if (vanished) return null;

  const keepMounted = mounted || pinned;
  return <div {...props} ref={root} data-feed-mounted={keepMounted ? 'true' : 'false'}
    style={keepMounted ? style : { ...style, height: height.current ?? estimatedHeight, boxSizing: 'border-box', overflow: 'hidden', ...(bones ? { contentVisibility: 'auto' as const } : null) }}>
    {keepMounted ? <CardPage card={root}>{children}</CardPage> : bones}
  </div>;
}
