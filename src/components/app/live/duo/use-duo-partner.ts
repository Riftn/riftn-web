import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { mapApiLiveStreamToLocal, useDeHubLive } from '@/hooks/use-dehub-feed';
import { getLiveStream } from '@/lib/api/dehub/livestream';
import { liveSwipeRoomIds } from '@/lib/live/room-swipe';
import type { LiveStream } from '@/types/feed.types';

const NOBODY = new Set<string>();

/**
 * The second live, by its stream id. Drawn from the list of lives at once and
 * asked for on its own only when it is not on it (a shared link).
 * `null` once we know it can't be watched here: off air, private, paid or mature.
 */
export function useDuoPartner(streamId: string): LiveStream | null | undefined {
  const { data: list, isPending } = useDeHubLive();
  const row = list?.pages.flatMap((page) => page.data).find((item) => ((item as { _id?: string })._id ?? item.streamId) === streamId);
  const { data: asked, isError } = useQuery({
    queryKey: ['live-duo', streamId],
    queryFn: async () => (await getLiveStream(streamId)).result,
    enabled: !isPending && !row,
    staleTime: 60_000,
    retry: 1,
  });
  const found = row ?? asked;
  return useMemo(() => {
    if (!found) return isError ? null : undefined;
    return liveSwipeRoomIds([found], NOBODY).length ? mapApiLiveStreamToLocal(found, 0) : null;
  }, [found, isError]);
}
