import { Suspense, type ComponentType } from 'react';
import { useOpenedOnce } from '@/hooks/use-opened-once';
import { lazyWithRetry } from '@/lib/lazy-with-retry';

/**
 * A sheet or pop-up whose code comes when it is needed: with the first open,
 * or sooner through `preload`. It stays mounted from then on, so closing still
 * slides and a half-finished form is still there.
 */
export function lazySheet<P extends { open: boolean }>(load: () => Promise<{ default: ComponentType<P> }>) {
  const Sheet = lazyWithRetry(load) as unknown as ComponentType<P> & { preload: () => Promise<unknown> };
  function LazySheet(props: P) {
    return useOpenedOnce(props.open) ? <Suspense fallback={null}><Sheet {...props} /></Suspense> : null;
  }
  return Object.assign(LazySheet, { preload: Sheet.preload });
}
