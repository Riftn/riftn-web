import { useHomePostFilter } from '@/hooks/use-home-post-filter';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { createPortal } from 'react-dom';
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { useIsMobile } from '@/hooks/use-mobile';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ScrollerMenu } from '../navigation/ScrollerMenu';
import { onScrollerSource, takeScrollerSource } from '@/lib/scroller-source';
import { ScrollerLive } from './ScrollerLive';
import { ScrollerLiveHub } from './ScrollerLiveHub';
import { lazy, Suspense } from 'react';
import { useHomeSwipeCreate } from '@/lib/nav-bar-style';
import { StoryShelf } from '../stories/StoryShelf';
import Bell from '@/components/ui/cut-icons/alerts';
import Bookmark from '@/components/ui/cut-icons/save';
import MessageEnvelope from '@/components/ui/cut-icons/message-envelope';
import Search from '@/components/ui/cut-icons/search';
import Settings from '@/components/ui/cut-icons/settings-cog';
import Plus from '@/components/ui/cut-icons/add';
import User from '@/components/ui/cut-icons/profile';
import { useAuth } from '@/contexts/AuthContext';
import { useUnifiedFeed } from '@/hooks/use-unified-feed';
import { useDeHubLive, mapApiLiveStreamToLocal } from '@/hooks/use-dehub-feed';
import { useVerticalOptOuts } from '@/hooks/use-stream-overlay';
import { interleaveLive, isVerticalFeedLive, liveToShort } from '@/lib/live-shorts';
import { holdSlides } from '@/lib/stable-slides';
import { toReelShorts } from '@/lib/profile-reel';
import type { ShortVideo } from '@/types/feed.types';
import { ShortsViewer } from '../cards/ShortsViewer';
import { ScrollerLogoMenu } from '../profile/ScrollerProfileMenu';
import { ScrollerSkeleton } from './ScrollerSkeleton';

const allTypes = [
  ['all', 'filters.all'], ['short', 'feed.shorts'], ['video', 'filters.videos'],
  ['feed-images', 'filters.images'], ['feed-simple', 'filters.text'], ['feed-audio', 'creator.navAudio'],
] as const;
type PostType = typeof allTypes[number][0];
// On phones Shorts already holds wide videos, so the row has no Videos of its own.
const phoneTypes = allTypes.filter(([type]) => type !== 'video');

const order = (following: boolean, postType: PostType) => following ? 0 : 1 + allTypes.findIndex(([type]) => type === postType);
const HOLD_MS = 450;

/**
 * The header lives here, above the feed, so switching tabs never rebuilds it:
 * it renders into one detached element that each viewer (or skeleton) mounts
 * into its own header spot. The logo, row and scroll position stay put while
 * only the slides change underneath.
 */
export default function ScrollerFeed({ showFilters }: { showFilters?: boolean }) {
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
  const navigate = useNavigate();
  const mobile = useIsMobile();
  const types: readonly (typeof allTypes[number])[] = mobile ? phoneTypes : allTypes;
  const [friends, setFriends] = useState(false);
  const [liveOpen, setLiveOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const swipeCreate = useHomeSwipeCreate();
  const [swipeLive, setSwipeLive] = useState(false);
  const [pickedType, setType] = useState<PostType>('all');
  const postType = mobile && pickedType === 'video' ? 'short' : pickedType;
  const following = friends && isAuthenticated;
  const current = order(following, postType);
  const [menu, setMenu] = useState(false);
  const openMenu = useCallback(() => setMenu(true), []);
  const onClose = useCallback(() => setMenu(false), []);
  const [logoMenu, setLogoMenu] = useState(false);
  useEffect(() => {
    const closeLive = () => setLiveOpen(false);
    window.addEventListener('home-refresh', closeLive);
    return () => window.removeEventListener('home-refresh', closeLive);
  }, []);
  const previousFilters = useRef(showFilters);
  useEffect(() => {
    if (showFilters && !previousFilters.current) openMenu();
    previousFilters.current = showFilters;
  }, [showFilters, openMenu]);
  // Both main sources stay warm, so flicking between them lands on slides
  // that are already loaded instead of a loading frame.
  useUnifiedFeed({ sortBy: 'createdAt', followingOnly: true, limit: 20, postType: 'all', status: 'all', enabled: isAuthenticated });
  useUnifiedFeed({ sortBy: 'score', followingOnly: undefined, limit: 20, postType: 'all', status: 'all' });

  const enterTimer = useRef(0);
  const choose = useCallback((next: boolean, type: PostType = 'all') => {
    if (next && !isAuthenticated) { openLoginModal(); return; }
    if (next === following && type === postType) return;
    const to = order(next, type);
    // The new slides come in from the side of the tab that was picked.
    const root = document.documentElement;
    root.dataset.scrollerEnter = to > current ? 'right' : 'left';
    window.clearTimeout(enterTimer.current);
    enterTimer.current = window.setTimeout(() => { delete root.dataset.scrollerEnter; }, 420);
    setFriends(next);
    setType(type);
  }, [current, following, postType, isAuthenticated, openLoginModal]);
  const select = useCallback((next: boolean, type?: PostType) => { onClose(); setLiveOpen(false); choose(next, type); }, [onClose, choose]);
  const followFeed = () => select(true);
  // The menu on another page can ask for a feed before this one is mounted.
  const pickSource = useRef<() => void>(() => {});
  pickSource.current = () => {
    const pick = takeScrollerSource();
    if (!pick) return;
    setLiveOpen(pick === 'live');
    setSwipeLive(false);
    if (pick !== 'live') select(pick === 'following');
  };
  useEffect(() => {
    pickSource.current();
    return onScrollerSource(() => pickSource.current());
  }, []);

  // Activity only opens on a second tap of Following, or a press and hold on it.
  const [activityOpen, setActivityOpen] = useState(false);
  const hold = useRef<{ timer: number; fired: boolean }>({ timer: 0, fired: false });
  const followingPress = {
    onPointerDown: () => {
      hold.current.fired = false;
      window.clearTimeout(hold.current.timer);
      hold.current.timer = window.setTimeout(() => {
        hold.current.fired = true;
        if (!isAuthenticated) { openLoginModal(); return; }
        if (!following) select(true);
        setActivityOpen(open => !open);
      }, HOLD_MS);
    },
    onPointerUp: () => window.clearTimeout(hold.current.timer),
    onPointerLeave: () => window.clearTimeout(hold.current.timer),
    onPointerCancel: () => window.clearTimeout(hold.current.timer),
    onContextMenu: (e: MouseEvent) => e.preventDefault(),
    onClick: () => {
      if (hold.current.fired) { hold.current.fired = false; return; }
      if (following) setActivityOpen(open => !open);
      else followFeed();
    },
  };
  useEffect(() => { if (!following) setActivityOpen(false); }, [following]);
  const activity = following && activityOpen && (
    <div className="scroller-activity" data-shorts-scrollable data-no-swipe>
      <StoryShelf />
    </div>
  );

  // A sideways flick on the slides moves to the next or previous tab.
  const flickNow = {
    current: following ? 0 : 1 + types.findIndex(([type]) => type === postType),
    last: types.length - 1,
    step: (to: number) => to === 0 ? select(true) : select(false, types[to - 1][0]),
    authed: isAuthenticated,
    setup: swipeCreate && mobile && isAuthenticated && !menu && !logoMenu && !liveOpen && !setupOpen,
  };
  const flick = useRef(flickNow);
  flick.current = flickNow;
  useEffect(() => {
    let start: { x: number; y: number; at: number; next: boolean; prev: boolean } | null = null;
    const down = (e: TouchEvent) => {
      const target = e.target as Element | null;
      start = e.touches.length === 1 && target?.closest?.('[data-scroller-home] [data-shorts-pager]')
        && !target.closest('[data-no-swipe], [data-shorts-scrollable], [data-shorts-seek-slot], input, textarea, [role="slider"]')
        ? { x: e.touches[0].clientX, y: e.touches[0].clientY, at: Date.now(),
          // Photos and audio looks turn first; the tabs only move past their ends.
          next: !!target.closest('[data-swipe-next]'), prev: !!target.closest('[data-swipe-prev]') } : null;
    };
    const up = (e: TouchEvent) => {
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start.x;
      const dy = e.changedTouches[0].clientY - start.y;
      const quick = Date.now() - start.at < 700;
      const taken = dx < 0 ? start.next : start.prev;
      start = null;
      if (!quick || taken || Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
      const { current: at, last, step, authed } = flick.current;
      const to = at + (dx < 0 ? 1 : -1);
      if (dx > 0 && flick.current.setup && at <= 1) {
        setSetupOpen(true);
        return;
      }
      if (to < (authed ? 0 : 1) || to > last) return;
      step(to);
    };
    document.addEventListener('touchstart', down, { passive: true, capture: true });
    document.addEventListener('touchend', up, { passive: true, capture: true });
    return () => {
      document.removeEventListener('touchstart', down, true);
      document.removeEventListener('touchend', up, true);
    };
  }, []);

  const liveButton = (
    <button className="scroller-live-entry" onClick={() => setLiveOpen(true)} aria-label={t('arcade.goLive.live')}>
      <span>{t('arcade.goLive.live')}</span>
    </button>
  );
  // The whole row scrolls sideways; the picked tab glides to the middle.
  const rail = useRef<HTMLDivElement>(null);
  const placed = useRef(false);
  const centerTab = useCallback(() => {
    const el = rail.current;
    const tab = el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!el || !tab) return;
    const left = el.scrollLeft + tab.getBoundingClientRect().left - el.getBoundingClientRect().left + (tab.offsetWidth - el.clientWidth) / 2;
    el.scrollTo({ left, behavior: placed.current ? 'smooth' : 'auto' });
    placed.current = true;
  }, []);
  const replace = useCallback(() => { placed.current = false; centerTab(); }, [centerTab]);
  useEffect(() => {
    centerTab();
    const resize = () => { placed.current = false; centerTab(); };
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [centerTab, mobile, current]);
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
    <div className="scroller-categories" ref={rail} data-shorts-scrollable data-no-swipe>
      {liveButton}
      <button aria-pressed={following} aria-expanded={following ? activityOpen : undefined} {...followingPress}>
        {t('filters.following', 'Following')}
      </button>
      <button aria-pressed={!following && postType === 'all'} onClick={() => select(false)}>{t('filters.forYou', 'For You')}</button>
      {types.slice(1).map(([type, label]) => (
        <button key={type} aria-pressed={!following && postType === type} onClick={() => select(false, type)}>{t(label)}</button>
      ))}
    </div>
  );
  // Wide screens have the side panel for sources, options and the logo, so
  // only search sits over the feed there.
  const topRows = !mobile ? (
    <div className="scroller-head scroller-desktop-head" data-no-swipe data-shorts-scrollable onPointerDown={e => e.stopPropagation()}>
      <button aria-label={t('nav.explore')} onClick={() => navigate('/app/explore')}><Search size={20} /></button>
      {activity}
    </div>
  ) : (
    <div className="scroller-head"
      data-no-swipe data-shorts-scrollable onPointerDown={e => e.stopPropagation()}>
      <button onClick={openMenu} aria-haspopup="dialog" aria-label={t('quickActions.title')}><Settings size={20} /></button>
      {mobile
        ? <button className="scroller-mark" onClick={() => setLogoMenu(true)} aria-haspopup="dialog" aria-label={t('profileDrawer.profileMenu')}>
          <img src="/brand/riftn-icon-white.svg" alt="" width={22} height={22} />
        </button>
        : <img className="scroller-mark" src="/brand/riftn-icon-white.svg" alt="Riftn" width={22} height={22} />}
      <button aria-label={t('nav.explore')} onClick={() => navigate('/app/explore')}><Search size={20} /></button>
      {categories}
      {activity}
    </div>
  );
  const sideMenu = !mobile && (
    <ScrollerMenu feed={{
      live: liveOpen,
      following: following && !liveOpen, forYou: !following && postType === 'all' && !liveOpen, onForYou: () => select(false), followingPress, activityOpen,
      options: <button onClick={openMenu} aria-haspopup="dialog" title={t('quickActions.title')} aria-label={t('quickActions.title')}>
        <i className="scroller-glyph"><Settings /></i><span>{t('quickActions.title')}</span>
      </button>,
    }} />
  );
  const header = sideMenu ? <>{sideMenu}{topRows}</> : topRows;
  const [host] = useState(() => {
    if (typeof document === 'undefined') return null;
    const el = document.createElement('div');
    el.style.display = 'contents';
    return el;
  });

  if (liveOpen && mobile && swipeLive) return <ScrollerLive onClose={() => setSwipeLive(false)} />;
  if (liveOpen) return <ScrollerLiveHub menu={sideMenu || undefined} onClose={() => setLiveOpen(false)} onSwipe={() => setSwipeLive(true)} />;
  // The query keeps previous pages while fetching. A new source needs its own
  // observer so For You can never appear under the Following label.
  return (<>
    {host && createPortal(header, host)}
    {setupOpen && isAuthenticated && <Suspense fallback={null}><SwipeLiveSetup isOpen initialLiveMode="video" onClose={() => setSetupOpen(false)} /></Suspense>}
    <ScrollerLogoMenu open={logoMenu} onOpenChange={setLogoMenu} />
    <ScrollerSource key={String(following) + postType} header={host ? <HeaderSlot host={host} onPlaced={replace} /> : header}
      {...{ following, postType, select, menu, setMenu, openMenu, onClose, links }} />
  </>);
}

/** Where the shared header shows inside the current viewer, skeleton or empty screen. */
function HeaderSlot({ host, onPlaced }: { host: HTMLElement; onPlaced: () => void }) {
  const place = useCallback((el: HTMLDivElement | null) => {
    if (!el || host.parentNode === el) return;
    // Moving the row resets its sideways scroll, so it is put back at once.
    el.appendChild(host);
    onPlaced();
  }, [host, onPlaced]);
  return <div ref={place} style={{ display: 'contents' }} />;
}

type Links = readonly (readonly [string, typeof Search, string])[];

const SwipeLiveSetup = lazy(() => import('@/features/post/PostModal').then(m => ({ default: m.PostModal })));

function ScrollerSource({ following, postType, select, menu, setMenu, openMenu, onClose, header, links }: {
  following: boolean; postType: PostType; select: (next: boolean, type?: PostType) => void;
  menu: boolean; setMenu: (open: boolean) => void; openMenu: () => void; onClose: () => void;
  header: ReactNode; links: Links;
}) {
  const { t } = useTranslation();
  const mobile = useIsMobile();
  const followFeed = () => select(true);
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
  const ranked = useMemo(() => {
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
  // Background refreshes never move the posts someone is swiping through.
  const watching = useRef<ShortVideo['id'] | null>(null);
  const onCurrent = useCallback((id: ShortVideo['id']) => { watching.current = id; }, []);
  const shown = useRef<{ round: number; slides: ShortVideo[] }>({ round, slides: [] });
  const slides = useMemo(() => {
    const held = shown.current.round === round ? holdSlides(shown.current.slides, ranked, watching.current) : ranked;
    shown.current = { round, slides: held };
    return held;
  }, [ranked, round]);
  const pullRefresh = useCallback(() => {
    for (const slide of slides.slice(0, 10)) if (!slide.live) seenTop.current.add(slide.id);
    setRound(n => n + 1);
    void feed.refetch();
  }, [slides, feed]);
  // Home pressed while already here starts the feed again, like the pull.
  const restart = useRef(pullRefresh);
  restart.current = pullRefresh;
  useEffect(() => {
    const again = () => { onClose(); restart.current(); };
    window.addEventListener('home-refresh', again);
    return () => window.removeEventListener('home-refresh', again);
  }, [onClose]);
  const { hasNextPage, isFetching, isError, fetchNextPage } = feed;
  useEffect(() => {
    if (!slides.length && hasNextPage && !isFetching && !isError) void fetchNextPage();
  }, [slides.length, hasNextPage, isFetching, isError, fetchNextPage]);

  const options = (
    <section className="scroller-options">
      <div className="scroller-sources">
        <button aria-pressed={!following} onClick={() => select(false)}>{t('filters.forYou')}</button>
        <button aria-pressed={following} onClick={followFeed}>{t('filters.following')}</button>
      </div>
      <div className="scroller-types">
        {(mobile ? phoneTypes : allTypes).map(([type, label]) => <button key={type} aria-pressed={postType === type}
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
  return <ShortsViewer key={round} onPullRefresh={pullRefresh} onCurrent={onCurrent} onFeedMenu={openMenu} feedOptions={options} menuOpen={menu} scrollerHeader={header} shorts={slides}
    initialIndex={0} onClose={onClose} hasMore={!!hasNextPage && !isError}
    isLoadingMore={isFetching} onLoadMore={() => void fetchNextPage()} />;
}
