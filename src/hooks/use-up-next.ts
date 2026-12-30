/**
 * Up next
 * =======
 * The songs that follow a song popped out on its own, in the Music page's
 * most played order: the ones below it in the chart, then round to the top.
 * Handed to the corner player, so they really do play one after another.
 *
 * @module hooks/use-up-next
 */

import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/contexts/AuthContext';
import { useHomePostFilter } from '@/hooks/use-home-post-filter';
import { getBlockList, searchNFTs, type DeHubNFT } from '@/lib/api/dehub';
import { queueAfterAudioPost, useAudioPostPlayback, type AudioPostTrack } from '@/lib/audio-post-playback';
import { isBlockedCreator } from '@/lib/music-feed-items';
import { playlistMedia } from '@/lib/playlist-play';

const UP_NEXT_SONGS = 50;

/** The chart from the song after `tokenId`, wrapping round; all of it when the song is not in it. */
export function songsAfter(chart: AudioPostTrack[], tokenId: string): AudioPostTrack[] {
  const at = chart.findIndex(track => track.tokenId === tokenId);
  return at < 0 ? chart : [...chart.slice(at + 1), ...chart.slice(0, at)];
}

export function useUpNext(open: boolean) {
  const { t } = useTranslation();
  const { isAuthenticated, walletAddress } = useAuth();
  const { tokenId, queueLength } = useAudioPostPlayback();
  const publicPost = useHomePostFilter();
  const wanted = open && !!tokenId && queueLength < 2;

  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: ['audio-up-next', walletAddress],
    queryFn: async () => (await searchNFTs({ postType: 'feed-audio', unit: UP_NEXT_SONGS, sortMode: 'trending' })).data || [],
    enabled: wanted,
    staleTime: 5 * 60 * 1000,
  });
  const { data: blockList, isLoading: blocksLoading } = useQuery({
    queryKey: ['block-list'],
    queryFn: getBlockList,
    enabled: wanted && isAuthenticated,
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });

  useEffect(() => {
    if (!wanted || !tokenId || !data || blocksLoading) return;
    const blocked = blockList?.length ? new Set(blockList.map(u => u.address.toLowerCase())) : undefined;
    const rows = data.filter((nft: DeHubNFT) => publicPost(nft) && !isBlockedCreator(nft, blocked));
    const chart = playlistMedia(rows, { untitled: t('audioPost.untitled'), creator: t('audioPost.creator') }).tracks;
    queueAfterAudioPost(songsAfter(chart, tokenId));
  }, [wanted, tokenId, data, blockList, blocksLoading, publicPost, t]);

  return { isLoading: wanted && (isFetching || blocksLoading), isError: wanted && isError, retry: refetch };
}
