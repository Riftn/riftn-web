/**
 * The signed-in person's fan badge (lib/fan-badge) and whether they stake.
 *
 * A tiny shared store instead of react-query: the menu's Money tab reads it,
 * and menu components are rendered without a query provider in tests.
 */
import { useCallback, useContext, useEffect, useSyncExternalStore } from 'react';
import { AuthContext } from '@/contexts/AuthContext';
import { apiCall, getAuthToken } from '@/lib/api/dehub';
import { isFanBadge, type FanBadge } from '@/lib/fan-badge';

export interface FanBadgeState {
  badge: FanBadge | null;
  staker: boolean;
}

let state: { address: string | null; value: FanBadgeState | null; at: number } = { address: null, value: null, at: 0 };
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function set(address: string, value: FanBadgeState) {
  state = { address, value, at: Date.now() };
  emit();
}

async function load(address: string) {
  if (!getAuthToken()) return;
  if (inflight) return inflight;
  inflight = apiCall<{ result: { badge: unknown; staker: boolean } }>('/api/fan-badge/me', { requiresAuth: true })
    .then((res) => set(address, { badge: isFanBadge(res?.result?.badge) ? res.result.badge : null, staker: !!res?.result?.staker }))
    .catch(() => undefined)
    .finally(() => { inflight = null; });
  return inflight;
}

/** Read again soon: staking or unstaking just changed who can pick one. */
export function refreshFanBadge() {
  state = { ...state, at: 0 };
  emit();
}

export async function saveFanBadge(address: string, badge: FanBadge | null): Promise<FanBadge | null> {
  const res = await apiCall<{ result: { badge: unknown } }>('/api/fan-badge', {
    method: 'POST',
    body: badge ? { ...badge } : { clear: true },
    requiresAuth: true,
  });
  const saved = isFanBadge(res?.result?.badge) ? res.result.badge : null;
  set(address.toLowerCase(), { badge: saved, staker: state.value?.staker ?? true });
  return saved;
}

/** Fixed answer for the state gallery, which has no sign-in. */
export interface FanBadgeDemo {
  address: string;
  state: FanBadgeState;
}

/** `null` while loading or signed out. */
export function useMyFanBadge(demo?: FanBadgeDemo): { address: string | null; state: FanBadgeState | null; refresh: () => void } {
  const auth = useContext(AuthContext);
  const address = demo ? null : (auth?.isAuthenticated && auth.walletAddress ? auth.walletAddress : null)?.toLowerCase() ?? null;
  const snap = useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => state,
    () => state,
  );
  useEffect(() => {
    if (!address) return;
    // Fresh for a minute: staking on the Staking page refreshes it there.
    if (snap.address !== address || Date.now() - snap.at > 60_000) void load(address);
  }, [address, snap.address, snap.at]);
  const refresh = useCallback(() => refreshFanBadge(), []);
  if (demo) return { address: demo.address, state: demo.state, refresh };
  return { address, state: snap.address === address ? snap.value : null, refresh };
}
