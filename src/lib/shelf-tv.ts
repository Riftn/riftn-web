/**
 * Live TV as the activity bar sees it: the channel most people are watching,
 * with the number Botflix TV itself shows.
 */
import { useQuery } from '@tanstack/react-query';
import { apiCall } from '@/lib/api/dehub/core';

export interface ShelfTv {
  id: string;
  name: string;
  streamUrl: string;
  /** People watching now, or null when nobody said. */
  watching: number | null;
}

/** On air around the clock, so it stays up when the number can't be read. */
const BOTFLIX_TV: ShelfTv = { id: 'ch-ol0xlx', name: 'Botflix TV', streamUrl: 'https://hls.botflix.tv/tv/index.m3u8', watching: null };
export const TV_FACE = '/botflix/face-v1.webp';
export const TV_SCENE = '/botflix/scene-v1.webp';
export const tvKey = (id: string) => 'tv:' + id;
export const tvPath = (id: string) => '/tv?c=' + encodeURIComponent(id);

export function shelfTv(answer: Partial<ShelfTv> | null | undefined): ShelfTv {
  if (!answer?.id || !answer.name || !answer.streamUrl) return BOTFLIX_TV;
  const { id, name, streamUrl, watching } = answer;
  return { id, name, streamUrl, watching: watching && watching > 0 ? watching : null };
}

export function useShelfTv(enabled: boolean): ShelfTv | null {
  const { data } = useQuery({
    queryKey: ['shelf-tv'],
    enabled,
    retry: false,
    staleTime: 15_000,
    queryFn: () => apiCall<ShelfTv>('/api/tv/top'),
    refetchInterval: 30_000,
  });
  // The channel is always on air, so the row never waits for the number.
  return enabled ? shelfTv(data) : null;
}
