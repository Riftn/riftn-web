/**
 * Tips on the comments under one Build request. `tips` stays null until the
 * server has answered, so a comment only shows the button where a tip on it
 * can be paid.
 */
import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getRequestCommentTips } from '@/lib/api/dehub/app-tokens';
import { useAppTokensEnabled } from '@/hooks/use-app-tokens';
import { useAuth } from '@/contexts/AuthContext';

export type RequestCommentTips = Record<string, { total: number; mine: boolean }>;

export function useRequestCommentTips(requestId: string, isPrivate: boolean) {
  const { walletAddress } = useAuth();
  const viewer = walletAddress?.toLowerCase() ?? null;
  const enabled = useAppTokensEnabled() && !isPrivate;
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ['request-comment-tips', requestId, viewer],
    queryFn: async (): Promise<RequestCommentTips> => (await getRequestCommentTips(requestId)).comments,
    enabled,
    staleTime: 60_000,
    retry: false,
  });

  /** A tip just landed: move the figure now, ask the server on the next look. */
  const addTip = useCallback((commentId: string, amount: number) => {
    const queryKey = ['request-comment-tips', requestId, viewer];
    // A read started before the payment must not roll the total back.
    if (!queryClient.getQueryData(queryKey)) {
      void queryClient.cancelQueries({ queryKey, exact: true });
      void queryClient.invalidateQueries({ queryKey, exact: true });
      return;
    }
    void queryClient.cancelQueries({ queryKey, exact: true });
    queryClient.setQueryData<RequestCommentTips>(queryKey, old => old && ({
      ...old, [commentId]: { total: (old[commentId]?.total ?? 0) + amount, mine: true },
    }));
    void queryClient.invalidateQueries({ queryKey, refetchType: 'none' });
  }, [queryClient, requestId, viewer]);

  return { tips: enabled ? data ?? null : null, addTip };
}
