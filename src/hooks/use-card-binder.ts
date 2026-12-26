import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useContext } from 'react';
import { fetchCardBinder, fetchCardCount, fetchCardTrades } from '@/lib/cards/card-data';
import { AuthContext } from '@/contexts/AuthContext';

/** Someone's trading cards: every post they hold fractions of, their sets and set badges. */
export function useCardBinder(address: string | null | undefined, options: { enabled?: boolean } = {}) {
  const key = (address || '').toLowerCase();
  return useQuery({
    queryKey: ['card-binder', key],
    queryFn: () => fetchCardBinder(key),
    enabled: /^0x[0-9a-f]{40}$/.test(key) && options.enabled !== false,
    staleTime: 60_000,
  });
}

/**
 * How many cards someone holds, for the profile tab badge: a light read the
 * profile asks for as it opens, so the Cards tab has its number with the rest.
 */
export function useCardCount(address: string | null | undefined, options: { enabled?: boolean } = {}) {
  const key = (address || '').toLowerCase();
  return useQuery({
    queryKey: ['card-count', key],
    queryFn: () => fetchCardCount(key),
    enabled: /^0x[0-9a-f]{40}$/.test(key) && options.enabled !== false,
    staleTime: 60_000,
    retry: 1,
  });
}

/** My card trades both ways (signed in only). */
export function useCardTrades(enabled = true) {
  const auth = useContext(AuthContext);
  const walletAddress = auth?.walletAddress ?? null;
  const isAuthenticated = !!auth?.isAuthenticated;
  return useQuery({
    queryKey: ['card-trades', (walletAddress || '').toLowerCase()],
    queryFn: () => fetchCardTrades(),
    enabled: enabled && !!isAuthenticated && !!walletAddress,
    staleTime: 30_000,
  });
}

/** Refresh cards and trades after a trade moved, for both people in it. */
export function useRefreshCards() {
  const qc = useQueryClient();
  return useCallback(() => {
    void qc.invalidateQueries({ queryKey: ['card-binder'] });
    void qc.invalidateQueries({ queryKey: ['card-count'] });
    void qc.invalidateQueries({ queryKey: ['card-trades'] });
    void qc.invalidateQueries({ queryKey: ['fraction-portfolio'] });
  }, [qc]);
}
