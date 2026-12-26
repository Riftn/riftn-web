/**
 * Reactive `(min-width: 1024px)` viewport flag (Tailwind's `lg`).
 *
 * Use to skip MOUNTING desktop-only UI on mobile instead of hiding it with
 * `hidden lg:block` — CSS-hidden components still run their queries, intervals
 * and animations for chrome that can never be seen.
 */
import { useMemo, useSyncExternalStore } from 'react';
import { createViewportQuery } from './use-viewport-query';

export const useIsDesktopViewport = createViewportQuery('(min-width: 1024px)');

// The shell owns mutually exclusive navigation trees. Switch with the CSS
// breakpoint even when a feed transition is suspended on data or a chunk.
export function useImmersiveShellDesktop(enabled: boolean) {
  const media = useMemo(() => enabled && typeof window !== 'undefined'
    ? window.matchMedia?.('(min-width: 1024px)') : undefined, [enabled]);
  const subscribe = useMemo(() => (notify: () => void) => {
    media?.addEventListener('change', notify);
    return () => media?.removeEventListener('change', notify);
  }, [media]);
  return useSyncExternalStore(subscribe, () => !!media?.matches, () => false);
}
