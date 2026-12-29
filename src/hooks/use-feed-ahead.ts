import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { prefetchPolls } from '@/hooks/use-polls';
import { warmPosterAspect } from '@/hooks/use-media-aspect';
import { cdnImage, deviceWidth, isMdUp } from '@/lib/media-url';
import type { ImagePost, VideoItem } from '@/types/feed.types';

interface AheadRow { type: string; data: unknown }

/**
 * Learns what decides a post's height as soon as its page arrives, instead of
 * when its card is drawn: whether it carries a poll, and the shape of clips and
 * live replays the API sends no size for. By the time the reader gets there the
 * card is drawn once, at its final height.
 */
export function useFeedAhead(rows: readonly AheadRow[], enabled: boolean): void {
  const queryClient = useQueryClient();
  const { walletAddress } = useAuth();
  const viewer = walletAddress?.toLowerCase() ?? '';
  const seen = useRef<{ viewer: string; ids: Set<string> }>({ viewer, ids: new Set() });

  useEffect(() => {
    if (!enabled) return;
    if (seen.current.viewer !== viewer) seen.current = { viewer, ids: new Set() };
    const polls: number[] = [];
    for (const row of rows) {
      if (row.type !== 'post' && row.type !== 'image' && row.type !== 'video') continue;
      const id = String((row.data as { id?: string | number }).id ?? '');
      if (!id || seen.current.ids.has(id)) continue;
      seen.current.ids.add(id);
      const token = Number(id);
      if (Number.isSafeInteger(token) && token > 0) polls.push(token);
      // The comic deck is its own file; its place is only right once it is here.
      if (row.type === 'image' && (row.data as ImagePost).layout === 'comic') void import('@/components/app/comic/ComicDeck');
      if (row.type === 'video') {
        const video = row.data as VideoItem;
        // Keyed by the poster address the card itself asks for (VideoCard).
        if (!video.isAudio && !video.storedAspect && video.thumbnail) {
          warmPosterAspect(cdnImage(video.thumbnail, { width: deviceWidth(isMdUp() ? 680 : 360) }));
        }
      }
    }
    prefetchPolls(queryClient, polls, viewer);
  }, [rows, enabled, viewer, queryClient]);
}
