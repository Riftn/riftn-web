import { startTransition, useEffect, useRef, useState, type HTMLAttributes, type ReactNode } from 'react';
import { useDislikeVanish } from '@/hooks/use-dislike-vanish';
import { useRetainedPostPinned } from '@/lib/retained-post-surface';

type Subscription = { intersect: (entry: IntersectionObserverEntry) => void; resize: (entry: ResizeObserverEntry) => void; arrive: () => void };
const subscriptions = new Map<Element, Subscription>();
let visibility: IntersectionObserver | undefined;
let onScreen: IntersectionObserver | undefined;
let sizes: ResizeObserver | undefined;

function observe(element: HTMLElement, subscription: Subscription) {
  visibility ??= new IntersectionObserver(entries => {
    for (const entry of entries) subscriptions.get(entry.target)?.intersect(entry);
  }, {
    // On phones prepare roughly one screen ahead. Keep two screens behind
    // for a quick reverse swipe and the full desktop grid buffer. A mouse wheel
    // covers more ground than a swipe, so desktop draws three screens ahead.
    rootMargin: window.innerWidth < 768 ? '1600px 0px 800px 0px' : '1600px 0px 2600px 0px',
  });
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
    if (!subscriptions.size) {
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
      arrive() { if (!mountedRef.current) setMounted(true); },
      resize(entry) {
        // Observer measurements do not force synchronous layout during a swipe.
        const box = entry.borderBoxSize?.[0];
        if (mountedRef.current && box && box.blockSize > 0) height.current = box.blockSize;
      },
      intersect(entry) {
        if (entry.isIntersecting) {
          // The observer includes the prefetch buffer. Let taps interrupt
          // rendering distant cards, but never defer a card already in view.
          const rect = entry.boundingClientRect;
          if (rect.top >= window.innerHeight || rect.bottom <= 0) {
            startTransition(() => setMounted(true));
          } else setMounted(true);
          return;
        }
        // Hidden cached tabs and an open dialog must retain their current state.
        if (pinnedRef.current || !entry.boundingClientRect.height || element.contains(document.activeElement)
          // During a breakpoint change an exit recorded for the split
          // can arrive after the inline thread has replaced its anchor.
          || element.querySelector('[data-feed-split-anchor], [data-comments-inline]')
          || document.querySelector('[role="dialog"][data-state="open"], [aria-modal="true"]')) return;
        if (mountedRef.current) height.current = entry.boundingClientRect.height;
        setMounted(false);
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
