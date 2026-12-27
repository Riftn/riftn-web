import { startTransition, useEffect, useState } from 'react';
import { afterFeedRests } from '@/lib/feed-scroll-activity';

/**
 * "The page has loaded and had one idle moment."
 *
 * The point after which a large optional download — an above-the-fold autoplay
 * clip, a prefetch — no longer competes with the first paint for bandwidth.
 * Module-level so every subscriber shares one listener and one answer, and so
 * a chunk that arrives after `load` (every lazy route does) reads it as already
 * settled instead of waiting for an event that has been and gone.
 */
let settled = typeof document !== 'undefined' && document.readyState === 'complete';
const listeners = new Set<() => void>();

function markSettled() {
  settled = true;
  for (const l of listeners) l();
  listeners.clear();
}

if (typeof window !== 'undefined' && !settled) {
  window.addEventListener(
    'load',
    () => {
      // One idle tick after load, not load itself: the LCP image is often still
      // decoding at that moment. The timeout keeps a permanently busy main
      // thread from deferring this forever.
      if ('requestIdleCallback' in window) {
        window.requestIdleCallback(markSettled, { timeout: 2500 });
      } else {
        setTimeout(markSettled, 500);
      }
    },
    { once: true },
  );
}

export function useBootSettled(): boolean {
  const [value, setValue] = useState(settled);
  useEffect(() => {
    if (settled) {
      setValue(true);
      return;
    }
    const l = () => setValue(true);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  return value;
}

/**
 * "The visitor has done something" — one tap, click, wheel or key.
 *
 * Deferring an autoplay clip to after load turned out not to be enough: the
 * moment a muted clip starts playing, Chrome streams the whole file, and a
 * 15-second feed clip here is 12–15 MB. So on first paint the above-the-fold
 * clips wait for this as well. The poster is already on screen; the first
 * scroll — which is how anyone uses a feed — is what starts the video, and
 * a page nobody touches costs nobody 27 MB. Same module-level latch pattern
 * as above, one set of passive listeners for the whole app.
 *
 * Deliberately NOT `scroll`: a capture listener on window hears every element
 * that scrolls, including the ones the page scrolls itself while it boots (a
 * carousel settling, a list restoring its position), and that is how the
 * first version of this latch tripped on a page nobody had touched —
 * Lighthouse kept measuring the full 27 MB. A person scrolling always
 * produces one of the four below first (finger, wheel, key, or a grab of the
 * scrollbar), and `isTrusted` keeps a synthetic dispatch from counting.
 */
let interacted = false;
/** The event has come; those waiting may not have been told yet. */
let touched = false;
const interactionListeners = new Set<() => void>();
const INTERACTION_EVENTS = ['pointerdown', 'touchstart', 'wheel', 'keydown'] as const;

function markInteracted(event: Event) {
  if (touched || !event.isTrusted) return;
  touched = true;
  for (const ev of INTERACTION_EVENTS) window.removeEventListener(ev, markInteracted, { capture: true });
  // Not inside the event: an update made here renders before the browser may
  // answer the tap, and home and every card on screen listen, so the first tap
  // of every visit waited ~200 ms on a slow phone. Let the tap's own frame out
  // first, then tell them as a transition, which a second tap can cut in on.
  const tell = () => {
    interacted = true;
    startTransition(() => {
      for (const l of interactionListeners) l();
      interactionListeners.clear();
    });
  };
  // A finger landing is nearly always the first swipe. What waits for this is
  // clips, a second feed and the code behind a post; on a slow phone they froze
  // the page mid-swipe and the glide died. They start once the feed is at rest.
  if (event.type === 'touchstart' || (event as PointerEvent).pointerType === 'touch') { afterFeedRests(tell); return; }
  let told = false;
  const once = () => { if (!told) { told = true; tell(); } };
  requestAnimationFrame(() => setTimeout(once, 0));
  setTimeout(once, 250); // a frame that never comes (tab hidden mid-tap)
}

if (typeof window !== 'undefined') {
  for (const ev of INTERACTION_EVENTS) {
    window.addEventListener(ev, markInteracted, { passive: true, capture: true });
  }
}

/** Runs `run` once that has happened, without drawing anything again for it. */
export function onFirstInteraction(run: () => void): () => void {
  if (interacted) { run(); return () => {}; }
  interactionListeners.add(run);
  return () => { interactionListeners.delete(run); };
}

export function useFirstInteraction(): boolean {
  const [value, setValue] = useState(interacted);
  useEffect(() => {
    if (interacted) {
      setValue(true);
      return;
    }
    const l = () => setValue(true);
    interactionListeners.add(l);
    return () => {
      interactionListeners.delete(l);
    };
  }, []);
  return value;
}
