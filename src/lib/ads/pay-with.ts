import { useSyncExternalStore } from 'react';

export type AdPayWith = 'tokens' | 'usd';

/** One remembered choice, shared by everything on the page that shows it. */
function remembered<T extends string>(key: string, allowed: readonly T[]) {
  const listeners = new Set<() => void>();
  let value: T = allowed[0];
  try {
    const saved = localStorage.getItem(key);
    if (allowed.includes(saved as T)) value = saved as T;
  } catch { /* private mode */ }
  const set = (next: T) => {
    value = next;
    try { localStorage.setItem(key, next); } catch { /* private mode */ }
    listeners.forEach((listener) => listener());
  };
  const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
  return () => [useSyncExternalStore(subscribe, () => value, () => allowed[0]), set] as const;
}

/** Whether budgets are shown and paid in Tokens or dollars. */
export const useAdPayWith = remembered<AdPayWith>('riftn.ads.payWith', ['tokens', 'usd']);
/** Ads Manager opens simple; Advanced stays on for people who turned it on. */
export const useAdsMode = remembered<'easy' | 'advanced'>('riftn.ads.mode', ['easy', 'advanced']);
