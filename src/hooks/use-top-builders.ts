import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { getAccountSummaries } from '@/lib/api/dehub/users';
import { readAllRows } from '@/lib/read-all-rows';
import {
  rankBuilders, periodStart,
  type BuilderPeriod, type BuilderRequestRow, type BuilderCommentRow, type TopBuilder,
} from '@/lib/top-builders';

/** The most the database hands out at once. */
const ROWS_PER_READ = 1000;

/** Read the activity needed to rank both periods. */
export function useTopBuilderRows(enabled = true, since = 0) {
  return useQuery({
    queryKey: ['feature-top-builders', 'activity', since],
    enabled,
    queryFn: async () => {
      // Older database deployments still serve the board during rollout.
      let legacy = false;
      const [requests, commentRows]: [BuilderRequestRow[], BuilderCommentRow[]] = await Promise.all([
        readAllRows(async (from, to) => {
          if (!legacy) {
            const result = await supabase.rpc('builder_request_activity', {
              p_since: since ? new Date(since).toISOString() : null,
            }, { get: since > 0 }).order('id').range(from, to);
            if (result.error?.code !== 'PGRST202') return result;
            legacy = true;
          }
          return supabase
            .from('feature_requests')
            .select('id,author_wallet_address,status,vote_count,created_at,updated_at')
            .order('id')
            .range(from, to);
        }, ROWS_PER_READ),
        readAllRows((from, to) => supabase
          .from('feature_request_comments')
          .select('wallet_address,feature_request_id,created_at')
          .eq('earns', true)
          .order('id')
          .range(from, to), ROWS_PER_READ),
      ]);
      const profiles = await getAccountSummaries([
        ...requests.map(row => row.author_wallet_address),
        ...commentRows.map(row => row.wallet_address),
      ]).catch(() => []);
      return { requests, comments: commentRows, profiles };
    },
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
  });
}

export function useTopBuilders(period: BuilderPeriod, enabled = true) {
  const since = periodStart(period);
  const query = useTopBuilderRows(enabled, since);
  const builders = useMemo<TopBuilder[]>(
    () => (query.data ? rankBuilders(query.data.requests, query.data.comments, since, query.data.profiles) : []),
    [query.data, since],
  );
  return { builders, isLoading: query.isLoading, failed: query.isLoadingError, retry: query.refetch };
}
