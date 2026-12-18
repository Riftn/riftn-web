import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ChevronDown, Radio, RefreshCw, Video } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useDeHubLive, mapApiLiveStreamToLocal } from '@/hooks/use-dehub-feed';
import { useVerticalOptOuts } from '@/hooks/use-stream-overlay';
import { scrollerRooms } from '@/lib/live-shorts';
import { LiveSwipeSlide } from '../cards/LiveSwipeSlide';

const GoLiveModal = lazy(() => import('../modals/GoLiveModal').then(m => ({ default: m.GoLiveModal })));

export function ScrollerLive({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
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
  // Keep the first drag bounded even when the finger travels beyond half
  // the viewport. Only expose later rooms after the preview has settled.
  const visibleRooms = expanded ? rooms : rooms.slice(0, 1);

  useEffect(() => {
    const el = pager.current;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    el?.focus({ preventScroll: true });
    const settle = () => {
      if (!el) return;
      if (el.scrollTop <= 1) setExpanded(false);
      else if (el.scrollTop >= el.clientHeight / 2 - 1) setExpanded(true);
    };
    const events = ['scrollend', 'pointerdown', 'wheel', 'keydown'];
    events.forEach(event => el?.addEventListener(event, settle, { passive: true }));
    return () => {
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
          setIndex(Math.max(0, Math.floor(el.scrollTop / Math.max(1, el.clientHeight))));
        }}>
        <div className="scroller-live-intro">
          <Radio aria-hidden size={40} className="rounded-full bg-rose-500/10 p-4 text-rose-500 ring-1 ring-rose-500/30 box-content" />
          <button className="scroller-live-start" onClick={() => isAuthenticated ? setComposer(true) : openLoginModal()}>
            <Video size={21} />{t('goLive.goLive')}
          </button>
          {rooms.length > 0 && <button className="absolute bottom-0 flex h-11 w-14 items-center justify-center"
            aria-label={rooms[0].title || rooms[0].streamer}
            onClick={() => pager.current?.scrollTo({ top: pager.current.clientHeight / 2, behavior: 'smooth' })}>
            <ChevronDown />
          </button>}
        </div>
        {rooms.length === 0 && <div className="flex h-1/2 items-center justify-center">
          {query.isFetching ? <span role="status">{t('common.loading')}</span> :
            <button onClick={() => void query.refetch()} className="flex items-center gap-2 p-4"><RefreshCw size={18} />{query.isError ? t('common.retry') : t('copy.d8c1b1fc3a37')}</button>}
        </div>}
        {visibleRooms.map((room, i) => (
          <section key={room.id} aria-label={room.title || room.streamer} className="scroller-live-room">
            {i !== index || composer ? (
              room.thumbnail && <img className="h-full w-full object-cover" alt="" loading="lazy" src={room.thumbnail} />
            ) : room.isLive ? (
              <LiveSwipeSlide stream={room} isActive onClose={onClose} />
            ) : (
              <>
                <video src={room.replayUrl} poster={room.thumbnail} aria-label={room.title || room.streamer}
                  autoPlay controls muted playsInline loop className="h-full w-full object-contain" />
                <div className="pointer-events-none absolute inset-x-0 top-20 flex items-center gap-3 px-4 drop-shadow-md">
                  <span className="rounded-md bg-black/70 px-2 py-1 text-xs font-bold uppercase">{t('stageCover.replay')}</span>
                  <span className="truncate font-semibold">{room.title || room.streamer}</span>
                </div>
              </>
            )}
          </section>
        ))}
      </div>
      <button aria-label={t('common.close')} className="scroller-live-back" onClick={onClose}><ArrowLeft /></button>
      {composer && <Suspense fallback={<span role="status">{t('common.loading')}</span>}>
        <GoLiveModal isOpen onClose={() => setComposer(false)} />
      </Suspense>}
    </div>, document.body,
  );
}
