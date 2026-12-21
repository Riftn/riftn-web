import { useHomePostFilter } from '@/hooks/use-home-post-filter';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import Play from '@/components/ui/cut-icons/play';
import Next from '@/components/ui/cut-icons/next';
import RefreshCw from '@/components/ui/cut-icons/refresh';
import UserRound from '@/components/ui/cut-icons/profile';
import Video from '@/components/ui/cut-icons/video';
import X from '@/components/ui/cut-icons/close';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { buildAvatarUrl } from '@/lib/media-url';
import { useAuth } from '@/contexts/AuthContext';
import { useDeHubLive, mapApiLiveStreamToLocal } from '@/hooks/use-dehub-feed';
import { useVerticalOptOuts } from '@/hooks/use-stream-overlay';
import { scrollerRooms } from '@/lib/live-shorts';
import { LiveSwipeSlide } from '../cards/LiveSwipeSlide';

const GoLiveModal = lazy(() => import('../modals/GoLiveModal').then(m => ({ default: m.GoLiveModal })));

export function ScrollerLive({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal, user } = useAuth();
  const avatar = buildAvatarUrl(user?.address || '', user?.avatarImageUrl || user?.avatarUrl);
  const intro = useRef<HTMLDivElement>(null);
  const [composer, setComposer] = useState(false);
  const openSetup = () => isAuthenticated ? setComposer(true) : openLoginModal();
  const [index, setIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const pager = useRef<HTMLDivElement>(null);
  const publicPost = useHomePostFilter();
  const query = useDeHubLive();
  const streams = useMemo(() => (query.data?.pages.flatMap(page => page.data || []) ?? [])
    .filter(publicPost).map(mapApiLiveStreamToLocal), [query.data, publicPost]);
  const ids = useMemo(() => streams.filter(s => s.isLive).map(s => s.streamId)
    .filter((id): id is string => !!id), [streams]);
  const off = useVerticalOptOuts(ids);
  const rooms = useMemo(() => scrollerRooms(streams.filter(s => !s.isLive || !s.streamId || !off.has(s.streamId))), [streams, off]);
  // Nobody on air: the latest public replays, so the screen is never a dead end.
  const navigate = useNavigate();
  const replays = useMemo(() => rooms.length ? [] : streams.filter(s => !s.isLive && !!s.replayUrl &&
    !s.isPPV && !s.isLocked && !s.subscriberPlans?.length).slice(0, 10), [rooms.length, streams]);
  // Keep the first swipe on the playing room until its controls have appeared.
  const visibleRooms = expanded ? rooms : rooms.slice(0, 1);

  useEffect(() => {
    const el = pager.current;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    el?.focus({ preventScroll: true });
    const settle = () => {
      if (!el) return;
      if (el.scrollTop <= 1) setExpanded(false);
      else if (el.scrollTop >= (intro.current?.offsetHeight ?? el.clientHeight) - 1) setExpanded(true);
    };
    const events = ['scrollend', 'pointerdown', 'wheel', 'keydown'];
    let timer: ReturnType<typeof setTimeout>;
    const afterScroll = () => {
      clearTimeout(timer);
      timer = setTimeout(settle, 120);
    };
    el?.addEventListener('scroll', afterScroll, { passive: true });
    events.forEach(event => el?.addEventListener(event, settle, { passive: true }));
    return () => {
      clearTimeout(timer);
      el?.removeEventListener('scroll', afterScroll);
      events.forEach(event => el?.removeEventListener(event, settle));
      document.body.style.overflow = previous;
    };
  }, []);

  return createPortal(
    <div data-keep-dark data-no-swipe className="scroller-live-page">
      <div ref={pager} tabIndex={0} role="region" aria-label={t('arcade.goLive.live')}
        className="scroller-live-pager" data-shorts-scrollable
        onKeyDown={e => {
          if (e.key === 'Escape' && !composer && !e.defaultPrevented) onClose();
        }}
        onScroll={e => {
          const el = e.currentTarget;
          const introHeight = intro.current?.offsetHeight ?? 0;
          el.style.setProperty('--room-scroll', Math.max(0, el.scrollTop) + 'px');
          setIndex(Math.max(0, Math.round((el.scrollTop - introHeight) / Math.max(1, el.clientHeight))));
        }}>
        <div ref={intro} className="scroller-live-intro" data-empty={!rooms.length}>
          <h1>{t('nav.groups.discover')} {t('feed.live').toUpperCase()}</h1>
          {rooms.length > 0 && <button type="button" className="scroller-live-start" onClick={openSetup}>
            <span className="relative">
              <Avatar className="h-[34px] w-[34px] overflow-hidden rounded-full">
                <AvatarImage src={avatar || undefined} alt="" className="object-cover" />
                <AvatarFallback className="bg-white/15 text-white"><UserRound size={25} /></AvatarFallback>
              </Avatar>
              <span className="scroller-live-camera"><Video size={11} fill="currentColor" /></span>
            </span>
            <span className="truncate">{t('goLive.goLive')}</span>
          </button>}
          {rooms.length > 0 && <button type="button" className="scroller-live-grip"
            aria-label={rooms[0].title || rooms[0].streamer}
            onClick={() => pager.current?.scrollTo({ top: intro.current?.offsetHeight, behavior: 'smooth' })}>
            <span className="flex min-w-0 flex-1 flex-col items-start gap-[3px]">
              <span className="rounded bg-[#db1250] px-1.5 text-[10px] font-extrabold text-white">{t('feed.live').toUpperCase()}</span>
              <span className="max-w-full truncate text-[13px] font-semibold text-white">{rooms[0].title || rooms[0].streamer}</span>
            </span>
            <Next size={18} className="-rotate-90" />
          </button>}
          <button type="button" aria-label={t('common.close')} className="scroller-live-back" onClick={onClose}><X /></button>
        </div>
        {rooms.length === 0 && <div className="scroller-live-empty">
          <div className="scroller-live-orbit" aria-hidden="true">
            <Avatar className="h-[76px] w-[76px] rounded-full">
              <AvatarImage src={avatar || undefined} alt="" className="object-cover" />
              <AvatarFallback className="bg-white/15 text-white"><UserRound size={36} /></AvatarFallback>
            </Avatar>
          </div>
          <div role="status" className="text-center text-xl font-bold">
            {query.isPending ? t('common.loading') : query.isError ? t('common.retry') : t('copy.d8c1b1fc3a37')}
          </div>
          <div className="flex max-w-full items-center gap-2.5">
            <button type="button" className="scroller-live-create" onClick={openSetup}>
              <Video size={20} />{t('goLive.goLive')}
            </button>
            <button type="button" aria-label={t('common.refresh', 'Refresh')} disabled={query.isFetching}
              onClick={() => void query.refetch()} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#232327]">
              <RefreshCw size={19} className={query.isFetching ? 'motion-safe:animate-spin' : undefined} />
            </button>
          </div>
          {replays.length > 0 && <section className="scroller-live-recent" aria-label={t('live.progress.recentTitle')}>
            <h2>{t('live.progress.recentTitle')}</h2>
            <div className="scroller-live-recent-row">
              {replays.map(r => (
                <button key={r.id} type="button" className="scroller-live-replay" aria-label={r.title || r.streamer}
                  onClick={() => navigate(`/app/post/${r.id}`, { state: { fromFeed: true, liveRoom: true } })}>
                  <span className="scroller-live-replay-thumb">
                    {r.thumbnail && <img src={r.thumbnail} alt="" loading="lazy" decoding="async" />}
                    <span className="scroller-live-replay-play"><Play size={12} /></span>
                  </span>
                  <span className="scroller-live-replay-title">{r.title || r.streamer}</span>
                  {r.title && <span className="scroller-live-replay-name">{r.streamer}</span>}
                </button>
              ))}
            </div>
          </section>}
        </div>}
        {visibleRooms.map((room, i) => (
          <section key={room.id} aria-label={room.title || room.streamer} className="scroller-live-room">
            <div className="scroller-live-picture">
            {i === Math.min(index, visibleRooms.length - 1) && !composer ? (
              <LiveSwipeSlide stream={room} isActive preview={!expanded} onClose={onClose} />
            ) : room.thumbnail && <img className="h-full w-full object-contain" alt="" loading="lazy" src={room.thumbnail} />}
            </div>
          </section>
        ))}
      </div>
      {composer && <Suspense fallback={<span role="status">{t('common.loading')}</span>}>
        <GoLiveModal isOpen onClose={() => setComposer(false)} />
      </Suspense>}
    </div>, document.body,
  );
}
