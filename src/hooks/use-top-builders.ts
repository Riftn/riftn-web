import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { getAccountSummaries } from '@/lib/api/dehub/users';
import {
  fetchBuilderRows, rankBuilders, periodStart,
  type BuilderPeriod, type BuilderRequestRow, type BuilderCommentRow, type TopBuilder,
} from '@/lib/top-builders';

/** Read the activity needed to rank both periods. */
export function useTopBuilderRows(enabled = true, since = 0) {
  return useQuery({
    queryKey: ['feature-top-builders', 'activity', since],
    enabled,
    queryFn: async () => {
      // Older database deployments still serve the board during rollout.
      let legacy = false;
      const [requests, commentRows]: [BuilderRequestRow[], BuilderCommentRow[]] = await Promise.all([
        fetchBuilderRows(async (limit, afterId) => {
          if (!legacy) {
            const activity = supabase.rpc('builder_request_activity', {
              p_since: since ? new Date(since).toISOString() : null,
            }).order('id').limit(limit);
            const result = await (afterId === null ? activity : activity.gt('id', afterId));
            if (result.error?.code !== 'PGRST202') return result;
            legacy = true;
          }
          const query = supabase
            .from('feature_requests')
            .select('id,author_wallet_address,status,vote_count,created_at,updated_at')
            .order('id')
            .limit(limit);
          return afterId === null ? query : query.gt('id', afterId);
        }),
        fetchBuilderRows((limit, afterId) => {
          const query = supabase
            .from('feature_request_comments')
            .select('id,wallet_address,feature_request_id,created_at')
            .order('id')
            .limit(limit);
          return afterId === null ? query : query.gt('id', afterId);
        }),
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
  return { builders, isLoading: query.isLoading };
}

/** Match the Build board's wallet order, including its existing tie breakers. */
export function useMuseumBuilder(address?: string | null) {
  const { builders } = useTopBuilders('all', !!address);
  const index = builders.findIndex(builder => builder.wallet === address?.toLowerCase());
  return index >= 0 ? { rank: index + 1, builder: builders[index] } : null;
}
