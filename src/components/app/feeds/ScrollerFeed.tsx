import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { createPortal } from 'react-dom';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useIsMobile } from '@/hooks/use-mobile';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import scrollerMark from '@/assets/dehub-mark-tight.png';
import { Bell, Bookmark, Compass, House, MessageCircle, PanelLeft, Search, Settings, SquarePlus, User, UserRoundCheck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useUnifiedFeed } from '@/hooks/use-unified-feed';
import { useDeHubLive, mapApiLiveStreamToLocal } from '@/hooks/use-dehub-feed';
import { useVerticalOptOuts } from '@/hooks/use-stream-overlay';
import { interleaveLive, isVerticalFeedLive, liveToShort } from '@/lib/live-shorts';
import { toReelShorts } from '@/lib/profile-reel';
import { ShortsViewer } from '../cards/ShortsViewer';
import { ScrollerSkeleton } from './ScrollerSkeleton';

const types = [
  ['all', 'filters.all'], ['short', 'feed.shorts'], ['video', 'filters.videos'],
  ['feed-images', 'filters.images'], ['feed-simple', 'filters.text'], ['feed-audio', 'creator.navAudio'],
] as const;
type PostType = typeof types[number][0];

export default function ScrollerFeed({ showFilters }: { showFilters?: boolean }) {
  const { isAuthenticated, openLoginModal } = useAuth();
  const [friends, setFriends] = useState(false);
  const [postType, setType] = useState<PostType>('all');
  const following = friends && isAuthenticated;
  const choose = (next: boolean, type: PostType = 'all') => {
    if (next && !isAuthenticated) { openLoginModal(); return; }
    setFriends(next);
    setType(type);
  };
  // The query keeps previous pages while fetching. A new source needs its own
  // observer so For You can never appear under the Following label.
  return <ScrollerSource key={String(following) + postType} {...{ following, postType, choose, showFilters }} />;
}

function ScrollerSource({ following, postType, choose, showFilters }: {
  following: boolean; postType: PostType; choose: (next: boolean, type?: PostType) => void; showFilters?: boolean;
}) {
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
  const [menu, setMenu] = useState(false);
  const openMenu = useCallback(() => setMenu(true), []);
  const onClose = useCallback(() => setMenu(false), []);
  const previousFilters = useRef(showFilters);
  useEffect(() => {
    if (showFilters && !previousFilters.current) openMenu();
    previousFilters.current = showFilters;
  }, [showFilters, openMenu]);
  const select = (next: boolean, type?: PostType) => { onClose(); choose(next, type); };
  const navigate = useNavigate();
  const feed = useUnifiedFeed({
    sortBy: following ? 'createdAt' : 'score', followingOnly: following || undefined,
    limit: 20, postType, status: 'all',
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
    if (postType !== 'all') return posts;
    const rooms = candidates.filter(s => !s.streamId || !off.has(s.streamId)).map(liveToShort);
    return interleaveLive(posts, rooms);
  }, [feed.data, following, postType, candidates, off]);
  const { hasNextPage, isFetching, isError, fetchNextPage } = feed;
  useEffect(() => {
    if (!slides.length && hasNextPage && !isFetching && !isError) void fetchNextPage();
  }, [slides.length, hasNextPage, isFetching, isError, fetchNextPage]);

  const mobile = useIsMobile();
  const [compact, setCompact] = useState(false);
  const followFeed = () => select(true);
  const links = [
    ['explore', Compass, t('nav.explore')],
    ['upload', SquarePlus, t('nav.create')],
    ['messages', MessageCircle, t('nav.messages')],
    ['notifications', Bell, t('nav.notifications')],
    ['bookmarks', Bookmark, t('nav.bookmarks')],
    ['profile', User, t('nav.profile')],
    ['settings', Settings, t('nav.settings')],
  ] as const;
  const header = !mobile ? (
    <nav className="scroller-menu" data-shorts-scrollable data-compact={compact || undefined}
      aria-label={t('nav.home')} onPointerDown={e => e.stopPropagation()}>
      <div className="scroller-brand">
        <button onClick={openMenu} aria-haspopup="dialog" title={t('quickActions.title')} aria-label={t('quickActions.title')}>
          <img src={scrollerMark} alt="" width={24} height={31} />
        </button>
        <button className="scroller-collapse" onClick={() => setCompact(v => !v)}
          aria-expanded={!compact} aria-label={t('copy.041aefc44394', 'Toggle sidebar')}><PanelLeft size={19} /></button>
      </div>
      <form role="search" onSubmit={e => {
        e.preventDefault();
        const q = String(new FormData(e.currentTarget).get('q') || '').trim();
        navigate('/app/explore' + (q ? '?q=' + encodeURIComponent(q) : ''));
      }}>
        <button type="submit" aria-label={t('common.search')}><Search size={20} /></button>
        <input name="q" type="search" placeholder={t('common.search')} aria-label={t('common.search')} />
      </form>
      <button onClick={() => select(false)} aria-pressed={!following} title={t('filters.forYou')} aria-label={t('filters.forYou')}>
        <House /><span>{t('filters.forYou')}</span>
      </button>
      <button onClick={followFeed} aria-pressed={following} title={t('filters.following')} aria-label={t('filters.following')}>
        <UserRoundCheck /><span>{t('filters.following')}</span>
      </button>
      {links.map(([path, Icon, label]) => (
        <Link key={path} to={'/app/' + path} aria-label={label} title={label}><Icon /><span>{label}</span></Link>
      ))}
      {!isAuthenticated && <button className="scroller-login" onClick={() => openLoginModal()} aria-label={t('nav.login')}>
        <User /><span>{t('nav.login')}</span>
      </button>}
    </nav>
  ) : (
    <div className="scroller-head" data-no-swipe onPointerDown={e => e.stopPropagation()}>
      <button onClick={openMenu} aria-haspopup="dialog" aria-label={t('quickActions.title')}><img src={scrollerMark} alt="" width={24} height={31} /></button>
      <button aria-pressed={following} onClick={followFeed}>
        {t('filters.following', 'Following')}
      </button>
      <button aria-pressed={!following} onClick={() => select(false)}>{t('filters.forYou', 'For You')}</button>
      <button aria-label={t('nav.explore')} onClick={() => navigate('/app/explore')}><Search /></button>
    </div>
  );
  const options = (
    <section className="scroller-options">
      <div className="scroller-sources">
        <button aria-pressed={!following} onClick={() => select(false)}>{t('filters.forYou')}</button>
        <button aria-pressed={following} onClick={followFeed}>{t('filters.following')}</button>
      </div>
      <div className="scroller-types">
        {types.map(([type, label]) => <button key={type} aria-pressed={postType === type}
          onClick={() => select(following, type)}>{t(label)}</button>)}
      </div>
      <div className="scroller-links">
        {links.map(([path, Icon, label]) => <Link key={path} to={'/app/' + path} onClick={onClose}>
          <Icon size={19} />{label}
        </Link>)}
      </div>
    </section>
  );
  if (!slides.length) {
    const drawer = (
      <Drawer open={menu} onOpenChange={setMenu}>
        <DrawerContent scrollable hideHandle={false} className="scroller-drawer">
          <DrawerTitle className="p-4">{t('explorePage.filters')}</DrawerTitle>
          {options}
        </DrawerContent>
      </Drawer>
    );
    // Still fetching (or about to): hold the slide's shape, not a word.
    if (isFetching || (!feed.data && !isError)) return (
      <ScrollerSkeleton chrome={header}>
        {drawer}
        <span role="status" className="sr-only">{t('common.loading')}</span>
      </ScrollerSkeleton>
    );
    return createPortal(<div className="scroller-empty">
      {header}
      {drawer}
      <button onClick={() => void feed.refetch()}>{isError ? t('common.retry') :
        t(following ? 'feed.followingEmptyTitle' : 'feed.emptyTitle', 'No posts yet')}</button>
    </div>, document.body);
  }
  return <ShortsViewer onFeedMenu={openMenu} feedOptions={options} menuOpen={menu} scrollerHeader={header} shorts={slides}
    initialIndex={0} onClose={onClose} hasMore={!!hasNextPage && !isError}
    isLoadingMore={isFetching} onLoadMore={() => void fetchNextPage()} />;
}
