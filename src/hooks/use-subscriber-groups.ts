import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createSubscriberGroup, fetchSubscriberGroups, type SubscriberGroup } from '@/lib/subscriber-groups';

/** A creator's subscriber group chats, keyed by plan id. Shared by every plan card. */
export function useSubscriberGroups(creatorAddress: string | null | undefined) {
  const address = (creatorAddress ?? '').toLowerCase();
  return useQuery({
    queryKey: ['subscriber-groups', address],
    queryFn: () => fetchSubscriberGroups(address),
    enabled: /^0x[0-9a-f]{40}$/.test(address),
    staleTime: 60_000,
  });
}

export function useCreateSubscriberGroup(walletAddress: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ plan, description }: { plan: { id?: string | number | null; name: string }; description: string }) => {
      if (!walletAddress) throw new Error('Not connected');
      return createSubscriberGroup(walletAddress, plan, description);
    },
    onSuccess: (group: SubscriberGroup) => {
      const key = ['subscriber-groups', (walletAddress ?? '').toLowerCase()];
      qc.setQueryData<Record<string, SubscriberGroup>>(key, prev => ({ ...(prev ?? {}), [group.subscriber_plan_id]: group }));
      qc.invalidateQueries({ queryKey: ['communities', 'user'] });
    },
  });
}
