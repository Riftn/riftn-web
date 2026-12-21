import { useHomePostFilter } from '@/hooks/use-home-post-filter';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { createPortal } from 'react-dom';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useIsMobile } from '@/hooks/use-mobile';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ScrollerLive } from './ScrollerLive';
import { StoryShelf } from '../stories/StoryShelf';
import Bell from '@/components/ui/cut-icons/alerts';
import Bookmark from '@/components/ui/cut-icons/save';
import House from '@/components/ui/cut-icons/home';
import MessageEnvelope from '@/components/ui/cut-icons/message-envelope';
import Menu from '@/components/ui/cut-icons/menu';
import Search from '@/components/ui/cut-icons/search';
import Settings from '@/components/ui/cut-icons/settings-cog';
import Plus from '@/components/ui/cut-icons/add';
import User from '@/components/ui/cut-icons/profile';
import Following from '@/components/ui/cut-icons/communities';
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
  const [liveOpen, setLiveOpen] = useState(false);
  const [postType, setType] = useState<PostType>('all');
  const following = friends && isAuthenticated;
  const choose = (next: boolean, type: PostType = 'all') => {
    if (next && !isAuthenticated) { openLoginModal(); return; }
    setFriends(next);
    setType(type);
  };
  // The query keeps previous pages while fetching. A new source needs its own
  // observer so For You can never appear under the Following label.
  if (liveOpen) return <ScrollerLive onClose={() => setLiveOpen(false)} />;
  return <ScrollerSource key={String(following) + postType} openLive={() => setLiveOpen(true)} {...{ following, postType, choose, showFilters }} />;
}

function ScrollerSource({ following, postType, choose, showFilters, openLive }: {
  openLive: () => void;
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
  const publicPost = useHomePostFilter();
  const feed = useUnifiedFeed({
    sortBy: following ? 'createdAt' : 'score', followingOnly: following || undefined,
    limit: 20, postType, status: 'all',
  });
  const live = useDeHubLive();
  const candidates = useMemo(() => (live.data?.pages.flatMap(page => page.data || []) ?? [])
    .filter(publicPost).map(mapApiLiveStreamToLocal).filter(isVerticalFeedLive).slice(0, 8), [live.data, publicPost]);
  const ids = useMemo(() => candidates.map(s => s.streamId).filter((id): id is string => !!id), [candidates]);
  const off = useVerticalOptOuts(ids);
  // Pull down on the first slide: fetch again and move what was just on top
  // to the back, so the refreshed feed opens on posts not seen a moment ago.
  const [round, setRound] = useState(0);
  const seenTop = useRef(new Set<string>());
  const slides = useMemo(() => {
    const rows = feed.data?.pages.flatMap(page => page.items || []) ?? [];
    const fresh = toReelShorts(rows.filter(item => item.postType !== 'live' && (following || publicPost(item))));
    const posts = seenTop.current.size
      ? [...fresh.filter(post => !seenTop.current.has(post.id)), ...fresh.filter(post => seenTop.current.has(post.id))]
      : fresh;
    if (following) return posts;
    if (postType !== 'all') return posts;
    const rooms = candidates.filter(s => !s.streamId || !off.has(s.streamId)).map(liveToShort);
    return interleaveLive(posts, rooms);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feed.data, publicPost, following, postType, candidates, off, round]);
  const pullRefresh = useCallback(() => {
    for (const slide of slides.slice(0, 10)) if (!slide.live) seenTop.current.add(slide.id);
    setRound(n => n + 1);
    void feed.refetch();
  }, [slides, feed]);
  const { hasNextPage, isFetching, isError, fetchNextPage } = feed;
  useEffect(() => {
    if (!slides.length && hasNextPage && !isFetching && !isError) void fetchNextPage();
  }, [slides.length, hasNextPage, isFetching, isError, fetchNextPage]);

  const mobile = useIsMobile();
  const [compact, setCompact] = useState(false);
  const followFeed = () => select(true);
  const [activityOpen, setActivityOpen] = useState(false);
  const pressFollowing = () => following ? setActivityOpen(open => !open) : followFeed();
  const activity = following && activityOpen && (
    <div className="scroller-activity" data-shorts-scrollable data-no-swipe>
      <StoryShelf />
    </div>
  );
  const liveButton = (
    <button className="scroller-live-entry" onClick={openLive} aria-label={t('arcade.goLive.live')}>
      <span>{t('arcade.goLive.live')}</span>
    </button>
  );
  const rail = useRef<HTMLDivElement>(null);
  const centerTab = useCallback(() => {
    const el = rail.current;
    const tab = el?.querySelector<HTMLElement>('[aria-pressed="true"]') ?? el?.querySelector('button');
    if (!el || !tab) return;
    el.scrollLeft += tab.getBoundingClientRect().left - el.getBoundingClientRect().left + (tab.offsetWidth - el.clientWidth) / 2;
  }, []);
  useEffect(() => {
    centerTab();
    window.addEventListener('resize', centerTab);
    return () => window.removeEventListener('resize', centerTab);
  }, [centerTab, mobile, !!slides.length]);
  const links = [
    ['explore', Search, t('nav.explore')],
    ['upload', Plus, t('nav.create')],
    ['messages', MessageEnvelope, t('nav.messages')],
    ['notifications', Bell, t('nav.notifications')],
    ['bookmarks', Bookmark, t('nav.bookmarks')],
    ['profile', User, t('nav.profile')],
    ['settings', Settings, t('nav.settings')],
  ] as const;
  const categories = (
    <div className="scroller-categories" data-shorts-scrollable data-no-swipe>
      {liveButton}
      <button aria-pressed={following} aria-expanded={following ? activityOpen : undefined} onClick={pressFollowing}>
        {t('filters.following', 'Following')}
        {following && <span className="scroller-activity-label">{t('nav.activity', 'Activity')} {activityOpen ? '−' : '+'}</span>}
      </button>
      <div className="scroller-category-track" ref={rail}>
        {types.slice(1).map(([type, label]) => (
          <button key={type} aria-pressed={!following && postType === type} onClick={() => select(false, type)}>{t(label)}</button>
        ))}
      </div>
      <button aria-pressed={!following && postType === 'all'} onClick={() => select(false)}>{t('filters.forYou', 'For You')}</button>
    </div>
  );
  const topRows = (
    <div className={mobile ? 'scroller-head' : 'scroller-head scroller-desktop-categories'}
      data-no-swipe data-shorts-scrollable onPointerDown={e => e.stopPropagation()}>
      <button onClick={openMenu} aria-haspopup="dialog" aria-label={t('quickActions.title')}><Settings size={20} /></button>
      <img className="scroller-mark" src="/brand/riftn-icon-white.svg" alt="Riftn" width={22} height={22} />
      <button aria-label={t('nav.explore')} onClick={() => navigate('/app/explore')}><Search size={20} /></button>
      {categories}
      {activity}
    </div>
  );
  const header = !mobile ? (<>
    <nav className="scroller-menu" data-shorts-scrollable data-compact={compact || undefined}
      aria-label={t('nav.home')} onPointerDown={e => e.stopPropagation()}>
      <div className="scroller-brand">
        <img src="/brand/riftn-icon-white.svg" width={22} height={22} alt="Riftn" />
        <button className="scroller-collapse" onClick={() => setCompact(v => !v)}
          aria-expanded={!compact} aria-label={t('copy.041aefc44394', 'Toggle sidebar')}><Menu size={19} /></button>
      </div>
      <form role="search" onSubmit={e => {
        e.preventDefault();
        const q = String(new FormData(e.currentTarget).get('q') || '').trim();
        navigate('/app/explore' + (q ? '?q=' + encodeURIComponent(q) : ''));
      }}>
        <button type="submit" aria-label={t('common.search')}><Search size={20} /></button>
        <input name="q" type="search" placeholder={t('common.search')} aria-label={t('common.search')} />
      </form>
      <button onClick={openMenu} aria-haspopup="dialog" aria-label={t('quickActions.title')}><Settings /><span>{t('quickActions.title')}</span></button>
      <button onClick={() => select(false)} aria-pressed={!following && postType === 'all'} title={t('filters.forYou')} aria-label={t('filters.forYou')}>
        <House /><span>{t('filters.forYou')}</span>
      </button>
      <button onClick={pressFollowing} aria-expanded={following ? activityOpen : undefined} aria-pressed={following} title={t('filters.following')} aria-label={t('filters.following')}>
        <Following /><span>{t('filters.following')}</span>
      </button>
      {links.map(([path, Icon, label]) => (
        <Link key={path} to={'/app/' + path} aria-label={label} title={label}><Icon /><span>{label}</span></Link>
      ))}
      {!isAuthenticated && <button className="scroller-login" onClick={() => openLoginModal()} aria-label={t('nav.login')}>
        <User /><span>{t('nav.login')}</span>
      </button>}
    </nav>
    {topRows}
  </>) : topRows;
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
  return <ShortsViewer key={round} onPullRefresh={pullRefresh} onFeedMenu={openMenu} feedOptions={options} menuOpen={menu} scrollerHeader={header} shorts={slides}
    initialIndex={0} onClose={onClose} hasMore={!!hasNextPage && !isError}
    isLoadingMore={isFetching} onLoadMore={() => void fetchNextPage()} />;
}
