import { useCallback, useMemo, useState } from 'react';
import { useLiveReplay } from '@/hooks/use-live-replay';
import type { ReplayPhase } from '@/lib/live-replay';
import type { VideoItem } from '@/types/feed.types';

/**
 * An ended live post resolves its replay here, above the body, so the body
 * sees an ordinary video the moment the capture is ready: same card, same
 * scroll position, the normal player and its saved preferences. While the
 * capture processes the body draws "Preparing replay…" with no controls.
 */
export function useLiveReplayItem(video: VideoItem): { video: VideoItem; replayPhase?: ReplayPhase; onLiveEnded?: () => void } {
  const isLive = !!video.isLivePost;
  const [endedKey, setEndedKey] = useState<string | undefined>();
  const endedInPlace = isLive && endedKey === video.id;
  const ended = isLive && (endedInPlace || !video.isLiveNow);
  const info = useLiveReplay({
    tokenId: isLive ? video.id : undefined,
    stream: video.liveReplayRecord,
    ended,
    liveUrls: video.livePlaybackUrls ?? [video.livePlaybackUrl],
  });
  const onLiveEnded = useCallback(() => setEndedKey(video.id), [video.id]);
  return useMemo(() => {
    if (!isLive) return { video };
    if (!ended) return { video, onLiveEnded };
    // The mapper can hand a ready URL straight through; anything else that
    // looks like the live ladder is dropped rather than played as a replay.
    if (info?.phase === 'ready') {
      return { video: { ...video, isLiveNow: false, videoUrl: info.url, replayTruncated: info.truncated } as VideoItem };
    }
    return { video: { ...video, isLiveNow: false, videoUrl: undefined }, replayPhase: info?.phase };
  }, [isLive, ended, video, info, onLiveEnded]);
}
