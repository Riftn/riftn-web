import { apiCall } from './core';

import type { AudienceFields, Metric } from '../../audience-board';
export interface LeaderboardEntry extends AudienceFields {
  account: string;
  /** DHB balance. `null` when the account has hidden its balance. */
  total: number | null;
  /** Set when the account chose to hide its badge and balance. */
  hideBadgeAndBalance?: boolean;
  username?: string;
  userDisplayName?: string;
  avatarUrl?: string;
  sentTips: number;
  receivedTips: number;
  followers?: number;
  likes?: number;
  subscribers?: number;
  delta?: number;
  badgeBalance?: number;
  /** Outside wallets counted in `total`, when there are any. */
  linkedWallets?: number;
  /** Live board: seconds of the longest stream, all live time, and how many streams. */
  liveLongest?: number;
  liveTotal?: number;
  liveStreams?: number;
  liveTitle?: string;
  liveAt?: string;
  isLive?: boolean;
}

export interface LeaderboardResponse {
  result: {
    byWalletBalance: LeaderboardEntry[];
  };
  hasHistoricalData?: boolean;
}

export type LeaderboardSortMode = 'holdings' | 'sentTips' | 'receivedTips' | 'followers' | 'likes' | 'subscribers' | 'live';
export type LeaderboardPeriod = 'day' | 'week' | 'month' | 'year' | 'all';

const CACHE_TIMEOUT_MS = 2500;
const CACHE_CIRCUIT_BREAKER_MS = 60_000;
let skipCacheUntil = 0;

const isNetworkFailure = (message: string): boolean => {
  const normalized = message.toLowerCase();
  return (
    normalized.includes('failed to fetch') ||
    normalized.includes('network') ||
    normalized.includes('timed out') ||
    normalized.includes('timeout') ||
    normalized.includes('abort')
  );
};

export async function getLeaderboard(
  sort: LeaderboardSortMode = 'holdings',
  period: LeaderboardPeriod = 'all',
  metric: Metric = 'posts'
): Promise<LeaderboardResponse> {
  if (sort === 'likes') {
    const board = await apiCall<LeaderboardResponse & { metric: string }>('/api/leaderboard',
      { params: { sort, period, metric } });
    if (board?.metric !== metric || !Array.isArray(board.result?.byWalletBalance)) throw new Error('Ranking unavailable');
    return board;
  }
  // Time on air is counted on the API for every period; it has no daily copy.
  if (sort === 'live') return fetchLiveBoard(sort, period);
  // Try server cache first for all periods (cache has enriched on-chain balances)
  const fetchCache = async (attempt = 1): Promise<LeaderboardResponse | null> => {
    if (Date.now() < skipCacheUntil) {
      return null;
    }

    try {
      const { supabase } = await import('@/integrations/supabase/client');

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), CACHE_TIMEOUT_MS);

      let cached: any;

      try {
        cached = await supabase
          .from('leaderboard_cache')
          .select('data, updated_at')
          .eq('sort_mode', sort)
          .eq('period', period)
          .abortSignal(controller.signal)
          .single();
      } finally {
        clearTimeout(timeoutId);
      }

      if (!cached.error && cached.data?.data) {
        console.log(`[Leaderboard] Using cached data from ${cached.data.updated_at}`);
        return cached.data.data as unknown as LeaderboardResponse;
      }

      const errorMessage = cached.error?.message || '';
      if (isNetworkFailure(errorMessage)) {
        skipCacheUntil = Date.now() + CACHE_CIRCUIT_BREAKER_MS;
      }

      // Retry once on 503 errors
      const is503 = errorMessage.includes('schema cache');
      if (is503 && attempt === 1) {
        console.warn('[Leaderboard] Got 503, retrying in 2s...');
        await new Promise(r => setTimeout(r, 2000));
        return fetchCache(2);
      }

      return null;
    } catch (cacheError) {
      const message = cacheError instanceof Error ? cacheError.message : String(cacheError || '');
      if (isNetworkFailure(message)) {
        skipCacheUntil = Date.now() + CACHE_CIRCUIT_BREAKER_MS;
      }
      console.warn('[Leaderboard] Cache unavailable:', cacheError);
      return null;
    }
  };

  // Tips and followers have period boards counted live on the API (rebuilt
  // once a minute, and straight away after a tip or follow). The older
  // sources below stay as the fallback while the API is down.
  if (period !== 'all' && LIVE_PERIOD_SORTS.has(sort)) {
    try {
      return await fetchLiveBoard(sort, period);
    } catch (liveError) {
      console.warn('[Leaderboard] Live period board unavailable, using the daily copy:', liveError);
    }
  }

  if (sort === 'followers' && period !== 'all') {
    const { supabase } = await import('@/integrations/supabase/client');
    const { data, error } = await supabase.functions.invoke<LeaderboardResponse>('follower-rankings', { body: { period } });
    if (data && !error) return data;
    // During rollout older Supabase projects still expose the raw period row.
    // Apply the same current account visibility check before rendering it.
    const board = await fetchCache();
    if (!board) throw error ?? new Error('Follower rankings are unavailable');
    const { getAccountSummaries, getAccountInfo } = await import('./users');
    const rows = board.result.byWalletBalance;
    const profiles = await getAccountSummaries(rows.map(row => row.account));
    const visible = new Set(profiles.filter(p => p.followerCountVisible === true && !p.isBanned).map(p => p.address.toLowerCase()));
    // Older API versions expose this preference on profiles, before it was
    // included in account summaries. The current follower board covers most
    // rows in one request. Period-only entrants use a bounded profile lookup.
    const legacy = profiles.filter(p => p.followerCountVisible === undefined && !p.isBanned);
    if (legacy.length) {
      const current = (await getLeaderboard('followers', 'all')).result.byWalletBalance;
      const ranked = new Set(current.map(row => row.account.toLowerCase()));
      const remaining: string[] = [];
      for (const profile of legacy) {
        const address = profile.address.toLowerCase();
        if (ranked.has(address)) visible.add(address);
        else remaining.push(address);
      }
      for (let i = 0; i < remaining.length; i += 4) {
        const details = await Promise.allSettled(remaining.slice(i, i + 4).map(address => getAccountInfo(address)));
        for (const [offset, result] of details.entries()) {
          const profile = result.status === 'fulfilled' ? result.value : undefined;
          const address = remaining[i + offset];
          if (profile?.address?.toLowerCase() === address && !profile.isBanned && profile.customs?.followVisibility !== 'hidden') {
            visible.add(address);
          }
        }
      }
    }
    return { ...board, result: { byWalletBalance: rows.filter(row => visible.has(row.account.toLowerCase())) } };
  }
  // All-time boards come straight from the API, which recomputes each board
  // at most once a minute. The `leaderboard_cache` copy is only rebuilt once
  // a day, so reading it first showed a board up to a day old. It stays as
  // the fallback when the API is down, and as the only source of the
  // day/week/month/year boards (the API has no period support).
  if (period === 'all') {
    try {
      return await fetchLiveBoard(sort);
    } catch (liveError) {
      console.warn('[Leaderboard] Live board unavailable, using the cache:', liveError);
      const cached = sort === 'followers' ? null : await fetchCache();
      if (cached) return cached;
      throw liveError;
    }
  }

  const cached = await fetchCache();
  if (cached) return cached;
  // Return empty rather than all-time data dressed as a period board.
  console.warn(`[Leaderboard] Cache unavailable for period="${period}", returning empty (API has no period support)`);
  return { result: { byWalletBalance: [] }, hasHistoricalData: false };
}

const LIVE_PERIOD_SORTS = new Set<LeaderboardSortMode>(['sentTips', 'receivedTips', 'followers']);

async function fetchLiveBoard(sort: LeaderboardSortMode, period: LeaderboardPeriod = 'all'): Promise<LeaderboardResponse> {
  const params: Record<string, string> = period === 'all' ? { sort } : { sort, period };
  const raw = await apiCall<any>('/api/leaderboard', { params });
  // An API without period boards ignores `period` and answers all-time rows,
  // so only trust a period answer that names the period it counted.
  if (period !== 'all' && raw?.period !== period) throw new Error('API has no live period boards yet');
  const entries = Array.isArray(raw?.result)
    ? raw.result
    : Array.isArray(raw?.result?.byWalletBalance)
      ? raw.result.byWalletBalance
      : Array.isArray(raw) ? raw : null;
  if (!entries) throw new Error('Leaderboard response had no rows');
  return {
    result: { byWalletBalance: entries },
    hasHistoricalData: true,
  };
}
