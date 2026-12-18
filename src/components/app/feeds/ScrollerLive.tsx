import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ChevronUp, RefreshCw, UserRound, Video, X } from 'lucide-react';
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
  const [index, setIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const pager = useRef<HTMLDivElement>(null);
  const query = useDeHubLive();
  const streams = useMemo(() => (query.data?.pages.flatMap(page => page.data || []) ?? [])
    .map(mapApiLiveStreamToLocal), [query.data]);
  const ids = useMemo(() => streams.filter(s => s.isLive).map(s => s.streamId)
    .filter((id): id is string => !!id), [streams]);
  const off = useVerticalOptOuts(ids);
  const rooms = useMemo(() => scrollerRooms(streams.filter(s => !s.isLive || !s.streamId || !off.has(s.streamId))), [streams, off]);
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
          setIndex(Math.max(0, Math.round((el.scrollTop - (intro.current?.offsetHeight ?? 0)) / Math.max(1, el.clientHeight))));
        }}>
        <div ref={intro} className="scroller-live-intro">
          <h1>{t('nav.groups.discover')} {t('feed.live').toUpperCase()}</h1>
          <button type="button" className="scroller-live-start" onClick={() => isAuthenticated ? setComposer(true) : openLoginModal()}>
            <span className="relative">
              <Avatar className="h-14 w-14 overflow-hidden rounded-full">
                <AvatarImage src={avatar || undefined} alt="" className="object-cover" />
                <AvatarFallback className="bg-white/15 text-white"><UserRound size={25} /></AvatarFallback>
              </Avatar>
              <span className="scroller-live-camera"><Video size={11} fill="currentColor" /></span>
            </span>
            {t('goLive.goLive')}
          </button>
          {rooms.length > 0 && <button type="button" className="scroller-live-grip"
            aria-label={rooms[0].title || rooms[0].streamer}
            onClick={() => pager.current?.scrollTo({ top: intro.current?.offsetHeight, behavior: 'smooth' })}>
            <ChevronUp size={18} />
          </button>}
          <button type="button" aria-label={t('common.close')} className="scroller-live-back" onClick={onClose}><X /></button>
        </div>
        {rooms.length === 0 && <div className="scroller-live-empty">
          {query.isFetching ? <span role="status">{t('common.loading')}</span> :
            <button onClick={() => void query.refetch()} className="flex items-center gap-2 p-4"><RefreshCw size={18} />{query.isError ? t('common.retry') : t('copy.d8c1b1fc3a37')}</button>}
        </div>}
        {visibleRooms.map((room, i) => (
          <section key={room.id} aria-label={room.title || room.streamer} className="scroller-live-room">
            {i === Math.min(index, visibleRooms.length - 1) && !composer ? (
              <LiveSwipeSlide stream={room} isActive preview={!expanded} onClose={onClose} />
            ) : room.thumbnail && <img className="h-full w-full object-contain" alt="" loading="lazy" src={room.thumbnail} />}
          </section>
        ))}
      </div>
      {composer && <Suspense fallback={<span role="status">{t('common.loading')}</span>}>
        <GoLiveModal isOpen onClose={() => setComposer(false)} />
      </Suspense>}
    </div>, document.body,
  );
}
