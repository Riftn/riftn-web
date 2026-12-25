import { startTransition, useContext, useLayoutEffect, useRef, useState } from 'react';
import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';

const skip = () => () => {};

// Browsers deliver separate change events for each crossed breakpoint.
// Read all active queries in the first callback so React can commit them together.
const activeQueries = new Set<() => void>();
// External store notifications force a synchronous render. Keep breakpoint
// changes interruptible so pointer input and newer sizes can take priority.
const notify = () => startTransition(() => activeQueries.forEach(check => check()));

/** One native listener per breakpoint, shared by the shell and visible pages. */
export function createViewportQuery(query: string) {
  const listeners = new Set<() => void>();
  let media: MediaQueryList | undefined;
  const getMedia = () => media ??= window.matchMedia(query);
  const read = () => typeof window !== 'undefined' && !!window.matchMedia && getMedia().matches;
  let lastMatch = false;
  const check = () => {
    if (!media || media.matches === lastMatch) return;
    lastMatch = media.matches;
    listeners.forEach(listener => listener());
  };
  function subscribe(listener: () => void) {
    if (!window.matchMedia) return skip();
    if (!listeners.size) {
      lastMatch = getMedia().matches;
      activeQueries.add(check);
      getMedia().addEventListener('change', notify);
    }
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      if (!listeners.size) {
        activeQueries.delete(check);
        media?.removeEventListener('change', notify);
        media = undefined;
      }
    };
  }

  return function useViewportQuery(enabled = true) {
    const active = useContext(CachedPageActiveContext) && enabled;
    const wasActive = useRef(active);
    const [matches, setMatches] = useState(read);
    useLayoutEffect(() => {
      wasActive.current = active;
      if (!active) return;
      const sync = () => setMatches(read());
      const unsubscribe = subscribe(sync);
      // Close the render-to-subscribe gap and restore cached pages before paint.
      if (matches !== read()) sync();
      return unsubscribe;
    }, [active]);
    // Closed controls retain their exit layout. Opening after a resize
    // must mount the correct drawer or popover on the very first render.
    return active && !wasActive.current ? read() : matches;
  };
}

export const useIsTabletOrMobile = createViewportQuery('(max-width: 1023px)');
