import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchDaoTreasury } from '@/lib/dao-treasury';
import { contributeToDao } from '@/lib/riftn-pay';
import { useAuth } from '@/contexts/AuthContext';
import { APP_TOKENS_QUERY_KEY } from '@/hooks/use-app-tokens';
import { pollLoaded } from '@/lib/poll-loaded';

export const DAO_TREASURY_QUERY_KEY = ['dao-treasury'] as const;

export function useDaoTreasury() {
  return useQuery({
    queryKey: DAO_TREASURY_QUERY_KEY,
    queryFn: fetchDaoTreasury,
    // Other people's contributions never pass through this client, so a live
    // page has to ask again. Manual Refresh stays beside the total for people
    // who do not want to wait for the next poll.
    staleTime: 10_000,
    refetchInterval: pollLoaded(30_000),
    refetchOnWindowFocus: true,
    retry: 1,
  });
}

export function useContributeToDao() {
  const queryClient = useQueryClient();
  const { walletAddress } = useAuth();
  return useMutation({
    mutationFn: async (amount: number) => {
      if (!walletAddress) throw new Error('signed out');
      await contributeToDao(walletAddress, amount);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] });
      queryClient.invalidateQueries({ queryKey: DAO_TREASURY_QUERY_KEY });
    },
  });
}
