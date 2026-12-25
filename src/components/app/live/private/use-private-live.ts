import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { getLiveStream } from '@/lib/api/dehub/livestream';
import { getMyPrivateLive, getPrivateLiveRequests, type PrivateLiveView } from '@/lib/api/dehub/private-live';

const me = (address?: string | null) => address?.toLowerCase() ?? null;

export const myPrivateLiveKey = (streamId?: string, address?: string | null) => ['private-live', 'mine', streamId, me(address)];
export const privateLiveRequestsKey = (streamId?: string, address?: string | null) => ['private-live', 'requests', streamId, me(address)];

/** Re-read `key` when the server says this live's door moved. */
function useDoorEvents(streamId: string | undefined, enabled: boolean, key: unknown[]) {
  const queryClient = useQueryClient();
  const id = JSON.stringify(key);
  useEffect(() => {
    if (!streamId || !enabled) return;
    let gone = false;
    let watch: { leave: () => void } | null = null;
    // On demand: the socket client stays off the boot path.
    import('@/lib/api/dehub/stream-presence')
      .then(({ watchPrivateLive }) => {
        if (!gone) watch = watchPrivateLive(streamId, () => { void queryClient.invalidateQueries({ queryKey: JSON.parse(id) }); });
      })
      .catch(() => undefined);
    return () => { gone = true; watch?.leave(); };
  }, [streamId, enabled, id, queryClient]);
}

/** Where this viewer stands. Polled too, so a missed event costs seconds, not the live. */
export function useMyPrivateLive(streamId: string | undefined, enabled: boolean) {
  const { walletAddress, isAuthenticated } = useAuth();
  const on = enabled && !!streamId && isAuthenticated && !!walletAddress;
  const key = myPrivateLiveKey(streamId, walletAddress);
  useDoorEvents(streamId, on, key);
  return useQuery({
    queryKey: key,
    queryFn: () => getMyPrivateLive(streamId as string),
    enabled: on,
    staleTime: 0,
    refetchInterval: (query) => (query.state.data?.status === 'waiting' ? 6_000 : 20_000),
  });
}

/** The streamer's list. */
export function usePrivateLiveRequests(streamId: string | undefined, enabled: boolean, open: boolean) {
  const { walletAddress } = useAuth();
  const key = privateLiveRequestsKey(streamId, walletAddress);
  useDoorEvents(streamId, enabled, key);
  return useQuery({
    queryKey: key,
    queryFn: () => getPrivateLiveRequests(streamId as string),
    enabled: enabled && !!streamId,
    staleTime: 0,
    refetchInterval: open ? 6_000 : 15_000,
  });
}

/** Whether this is your own private live. It is set before a live starts and never changes. */
export function useIsMyPrivateLive(streamId: string | undefined): boolean {
  const { walletAddress } = useAuth();
  const { data } = useQuery({
    queryKey: ['private-live', 'own', streamId, me(walletAddress)],
    queryFn: async () => {
      const { result } = await getLiveStream(streamId as string);
      return (result as { privateLive?: PrivateLiveView }).privateLive?.status === 'host';
    },
    enabled: !!streamId && !!walletAddress,
    staleTime: Infinity,
  });
  return data === true;
}
