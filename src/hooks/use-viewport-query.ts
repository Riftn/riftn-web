import { useContext, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';

const skip = () => () => {};
const server = () => false;

// Browsers deliver separate change events for each crossed breakpoint.
// Read all active queries in the first callback so React can commit them together.
const activeQueries = new Set<() => void>();
const notify = () => activeQueries.forEach(check => check());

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

  return function useViewportQuery() {
    const active = useContext(CachedPageActiveContext);
    // A cached route can still render for unrelated data changes. Keep its
    // last committed layout until it becomes visible, then read before paint.
    const previous = useRef<boolean | undefined>(undefined);
    const matches = useSyncExternalStore(
      active ? subscribe : skip,
      active ? read : () => previous.current ?? read(),
      server,
    );
    useLayoutEffect(() => { previous.current = matches; }, [matches]);
    return matches;
  };
}

export const useIsTabletOrMobile = createViewportQuery('(max-width: 1023px)');
