import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import scrollerMark from '@/assets/dehub-mark-tight.png';
import { Search } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useUnifiedFeed } from '@/hooks/use-unified-feed';
import { useDeHubLive, mapApiLiveStreamToLocal } from '@/hooks/use-dehub-feed';
import { useVerticalOptOuts } from '@/hooks/use-stream-overlay';
import { interleaveLive, isVerticalFeedLive, liveToShort } from '@/lib/live-shorts';
import { toReelShorts } from '@/lib/profile-reel';
import { ShortsViewer } from '../cards/ShortsViewer';

export default function ScrollerFeed({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
  const [friends, setFriends] = useState(false);
  const following = friends && isAuthenticated;
  const navigate = useNavigate();
  const feed = useUnifiedFeed({
    sortBy: following ? 'createdAt' : 'score', followingOnly: following || undefined,
    limit: 20, postType: 'all', status: 'all',
  });
  const live = useDeHubLive();
  const candidates = useMemo(() => (live.data?.pages.flatMap(page => page.data || []) ?? [])
    .map(mapApiLiveStreamToLocal).filter(isVerticalFeedLive).slice(0, 8), [live.data]);
  const ids = useMemo(() => candidates.map(s => s.streamId).filter((id): id is string => !!id), [candidates]);
  const off = useVerticalOptOuts(ids);
  const slides = useMemo(() => {
    const rows = feed.data?.pages.flatMap(page => page.items || []) ?? [];
    const posts = toReelShorts(rows.filter(item => item.postType !== 'live'));
    if (following) return posts;
    const rooms = candidates.filter(s => !s.streamId || !off.has(s.streamId)).map(liveToShort);
    return interleaveLive(posts, rooms);
  }, [feed.data, following, candidates, off]);
  const { hasNextPage, isFetching, isError, fetchNextPage } = feed;
  useEffect(() => {
    if (!slides.length && hasNextPage && !isFetching && !isError) void fetchNextPage();
  }, [slides.length, hasNextPage, isFetching, isError, fetchNextPage]);

  const header = (
    <div className="scroller-head" data-no-swipe onPointerDown={e => e.stopPropagation()}>
      <button onClick={onClose} aria-label={t('nav.home')}><img src={scrollerMark} alt="" width={24} height={31} /></button>
      <button aria-pressed={following} onClick={() => isAuthenticated ? setFriends(true) : openLoginModal()}>
        {t('filters.following', 'Following')}
      </button>
      <button aria-pressed={!following} onClick={() => setFriends(false)}>{t('filters.forYou', 'For You')}</button>
      <button aria-label={t('nav.explore')} onClick={() => navigate('/app/explore')}><Search /></button>
    </div>
  );
  if (!slides.length) return <div className="scroller-empty">
    {header}
    {isFetching ? <span role="status">{t('common.loading')}</span> :
      <button onClick={() => void feed.refetch()}>{isError ? t('common.retry') :
        t(following ? 'feed.followingEmptyTitle' : 'feed.emptyTitle', 'No posts yet')}</button>}
  </div>;
  return <ShortsViewer key={String(following)} scrollerHeader={header} shorts={slides}
    initialIndex={0} onClose={onClose} hasMore={!!hasNextPage && !isError}
    isLoadingMore={isFetching} onLoadMore={() => void fetchNextPage()} />;
}
