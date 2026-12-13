import { useContext, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';

const skip = () => () => {};
const server = () => false;

/** One native listener per breakpoint, shared by the shell and visible pages. */
export function createViewportQuery(query: string) {
  const listeners = new Set<() => void>();
  let media: MediaQueryList | undefined;
  const getMedia = () => media ??= window.matchMedia(query);
  const read = () => typeof window !== 'undefined' && !!window.matchMedia && getMedia().matches;
  const notify = () => listeners.forEach(listener => listener());
  function subscribe(listener: () => void) {
    if (!window.matchMedia) return skip();
    if (!listeners.size) getMedia().addEventListener('change', notify);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      if (!listeners.size) {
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
