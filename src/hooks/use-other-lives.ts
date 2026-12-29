import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { mapApiLiveStreamToLocal, useDeHubLive } from '@/hooks/use-dehub-feed';
import { getBlockList } from '@/lib/api/dehub';
import { liveSwipeRoomIds } from '@/lib/live/room-swipe';
import type { LiveStream } from '@/types/feed.types';

const MOST = 6;

/** Lives anyone may open, besides the ones on screen. Never a blocked person's, a private, a paid or a mature one. */
export function useOtherLives(current: readonly (string | null | undefined)[], { replays = false, enabled = true }: { replays?: boolean; enabled?: boolean } = {}) {
  const { isAuthenticated } = useAuth();
  const { data, isLoading } = useDeHubLive({ enabled });
  const { data: blocks } = useQuery({
    queryKey: ['block-list'],
    queryFn: getBlockList,
    enabled: enabled && isAuthenticated,
    staleTime: 300_000,
  });
  const skip = current.filter(Boolean).join(' ');
  const lives = useMemo(() => {
    if (!data || (isAuthenticated && !blocks)) return [];
    const rows = data.pages.flatMap(page => page.data);
    const blocked = new Set(blocks?.map(user => user.address.toLowerCase()));
    const ids = new Set(liveSwipeRoomIds(rows, blocked, replays));
    skip.split(' ').forEach(id => ids.delete(id));
    const result: LiveStream[] = [];
    for (const [index, row] of rows.entries()) {
      const id = (row as { _id?: string })._id ?? row.streamId;
      if (!id || !ids.delete(id)) continue;
      const item = mapApiLiveStreamToLocal(row, index);
      if (item.thumbnail || item.avatar) result.push(item);
      if (result.length === MOST) break;
    }
    return result;
  }, [blocks, data, isAuthenticated, replays, skip]);
  return { lives, isLoading };
}
