/**
 * Talks: town halls and other stage recordings, and podcasts people posted.
 * Listed apart from the songs, most listened first.
 */
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Mic2 } from 'lucide-react';
import { ChartDesk, type ChartDeskRow } from '@/components/app/music/ChartDesk';
import { PastStageCard } from '@/components/app/stages/PastStageCard';
import { VideoCard } from '@/components/app/cards/VideoCard';
import { useAuth } from '@/contexts/AuthContext';
import { useHomePostFilter } from '@/hooks/use-home-post-filter';
import { searchNFTs } from '@/lib/api/dehub';
import { resolveViewCount } from '@/lib/engagement';
import { buildAvatarCdnFallbackUrl, buildAvatarUrl } from '@/lib/media-url';
import { isBlockedCreator, mapNFTToVideoItem } from '@/lib/music-feed-items';
import { isTalk, isTownHall } from '@/lib/music-talks';
import { personHandle } from '@/lib/person-name';
import { fetchStageRecordings, stageDuration } from '@/lib/stage-recordings';
import type { AudioSpace } from '@/types/audio-spaces.types';
import type { VideoItem } from '@/types/feed.types';

type TalkKind = 'all' | 'townHalls' | 'podcasts';
type Talk = { row: ChartDeskRow; plays: number; stage?: AudioSpace; post?: VideoItem };

/** Audio posts are few enough to read in one go; the talks are picked out here. */
const POSTS = 100;

export function TalksChart({ full }: { full?: boolean }) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const publicPost = useHomePostFilter();
  const [kind, setKind] = useState<TalkKind>('all');
  const stages = useQuery({
    queryKey: ['past-stages', 'total_listens'],
    queryFn: () => fetchStageRecordings('total_listens'),
    staleTime: 5 * 60_000,
  });
  const posts = useQuery({
    queryKey: ['music-talks', walletAddress],
    queryFn: async () => ((await searchNFTs({ postType: 'feed-audio', unit: POSTS, sortMode: 'trending' })).data ?? []).filter(isTalk),
    staleTime: 5 * 60_000,
  });

  const talks = useMemo<Talk[]>(() => [
    ...(stages.data ?? []).map(stage => ({
      stage,
      plays: stage.total_listens ?? 0,
      row: {
        id: `stage-${stage.id}`,
        artist: stage.host_wallet_address,
        title: stage.title,
        subtitle: [personHandle({ username: stage.host_username }), stage.total_listens ? t('audioPost.listens', { count: stage.total_listens }) : ''].filter(Boolean).join(' · '),
        thumb: stage.cover_image_url || undefined,
        face: buildAvatarUrl(stage.host_wallet_address || '', stage.host_avatar) || buildAvatarCdnFallbackUrl(stage.host_wallet_address || '') || undefined,
        trailing: stageDuration(stage, true) ?? undefined,
      },
    })),
    ...(posts.data ?? []).filter(nft => publicPost(nft) && !isBlockedCreator(nft)).map((nft, index) => {
      const post = { ...mapNFTToVideoItem(nft, index), isAudio: true, isLiked: nft.isLiked, isDisliked: nft.isDisliked };
      const plays = resolveViewCount(nft);
      return {
        post,
        plays,
        row: {
          id: post.id,
          artist: post.creatorId || post.creatorUsername,
          // Many voice posts have no title: then it is named after who is talking.
          title: post.title.trim() || post.channel,
          subtitle: [post.title.trim() && post.channel, plays ? t('audioPost.listens', { count: plays }) : ''].filter(Boolean).join(' · '),
          thumb: post.thumbnail || undefined,
          face: post.channelAvatar || undefined,
          trailing: post.duration,
        },
      };
    }),
  ].sort((a, b) => b.plays - a.plays), [stages.data, posts.data, publicPost, t]);

  const shown = kind === 'all' ? talks : talks.filter(talk => (kind === 'podcasts' ? !!talk.post : isTownHall(talk.stage?.title)));
  const failed = (stages.isLoadingError || posts.isLoadingError) && !talks.length;

  return (
    <ChartDesk<TalkKind>
      compact
      full={full}
      searchLabel={t('music.talks', { defaultValue: 'Talks' })}
      header={
        <h3 className="mb-3 flex items-center gap-2 text-lg font-bold text-white">
          <Mic2 className="h-5 w-5" />
          {t('music.talks', { defaultValue: 'Talks' })}
        </h3>
      }
      sorts={[
        { value: 'all', label: t('copy.a52ace420f21', { defaultValue: 'All' }) },
        { value: 'townHalls', label: t('music.townHalls', { defaultValue: 'Town halls' }) },
        { value: 'podcasts', label: t('music.podcasts', { defaultValue: 'Podcasts' }) },
      ]}
      sort={kind}
      onSort={setKind}
      sortLabel={t('music.talks', { defaultValue: 'Talks' })}
      rows={shown.map(talk => talk.row)}
      thumbs="square"
      isLoading={!talks.length && (stages.isLoading || posts.isLoading)}
      onRetry={failed ? () => { void stages.refetch(); void posts.refetch(); } : undefined}
      empty={{ icon: 'audio', title: t('music.noTalks', { defaultValue: 'No talks yet' }) }}
      renderSelected={id => {
        const talk = talks.find(item => item.row.id === id);
        if (talk?.stage) return <PastStageCard key={id} space={talk.stage} />;
        return talk?.post ? <VideoCard key={id} video={talk.post} hideActions /> : null;
      }}
    />
  );
}
