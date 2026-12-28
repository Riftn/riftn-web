import { useContext } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AuthContext } from '@/contexts/AuthContext';
import { getAppTokensConfig, getAppTokenStakingStats, getMyAppTokens } from '@/lib/api/dehub/app-tokens';

export const APP_TOKEN_STAKING_STATS_KEY = 'app-token-staking-stats';

export const APP_TOKENS_QUERY_KEY = 'app-tokens-me';

/** Whether app tokens are switched on. The server decides, for web and the app at once. */
export function useAppTokensConfig(enabled = true) {
  return useQuery({
    queryKey: ['app-tokens-config'],
    queryFn: getAppTokensConfig,
    staleTime: 5 * 60_000,
    retry: false,
    enabled,
  });
}

export function useAppTokensEnabled(): boolean {
  return useAppTokensConfig().data?.enabled === true;
}

/** The signed-in account's app-token balance and latest movements. */
export function useAppTokens(enabled = true, purpose?: 'tip') {
  // Read without useAuth so the state gallery (no AuthProvider) can render the wallet rows.
  const auth = useContext(AuthContext);
  const isAuthenticated = !!auth?.isAuthenticated;
  const walletAddress = auth?.walletAddress;
  return useQuery({
    queryKey: [APP_TOKENS_QUERY_KEY, walletAddress?.toLowerCase()],
    queryFn: getMyAppTokens,
    enabled: enabled && isAuthenticated && (purpose !== 'tip' || !!walletAddress),
    // Recheck on opening a tip, even if the last read was a recent zero.
    staleTime: purpose === 'tip' ? 0 : 15_000,
    retry: false,
  });
}

/** Everyone's staked tokens and how many people stake, for the staking page. */
export function useAppTokenStakingStats(enabled = true) {
  return useQuery({
    queryKey: [APP_TOKEN_STAKING_STATS_KEY],
    queryFn: getAppTokenStakingStats,
    enabled,
    staleTime: 60_000,
    retry: 1,
  });
}
