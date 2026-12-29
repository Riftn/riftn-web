/**
 * Live in the Scroller theme: what is on air now as one wide picture, then
 * every other room, then recent recordings. Computers keep the menu beside it.
 * On phones the wide picture opens the swipe viewer (ScrollerLive).
 */
import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react';
import { initialOf } from '@/lib/person-name';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import Back from '@/components/ui/cut-icons/back';
import Eye from '@/components/ui/cut-icons/visibility';
import Play from '@/components/ui/cut-icons/play';
import Search from '@/components/ui/cut-icons/search';
import Video from '@/components/ui/cut-icons/video';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { LIVE_GAMES, streamMatchesGame } from '@/constants/live-games';
import { useAuth } from '@/contexts/AuthContext';
import { mapApiLiveStreamToLocal, useDeHubLive } from '@/hooks/use-dehub-feed';
import { useHomePostFilter } from '@/hooks/use-home-post-filter';
import { isHomePath } from '@/lib/home-path';
import { cdnImage, deviceWidth } from '@/lib/media-url';
import type { LiveStream } from '@/types/feed.types';

const GoLiveModal = lazy(() => import('../modals/GoLiveModal').then(m => ({ default: m.GoLiveModal })));

function Room({ stream, onOpen }: { stream: LiveStream; onOpen: (stream: LiveStream) => void }) {
  const { t } = useTranslation();
  const name = stream.streamer || stream.creatorUsername || '';
  const audience = stream.isLive ? stream.watching || stream.viewers : stream.viewers;
  return (
    <button type="button" className="scroller-hub-room" onClick={() => onOpen(stream)} aria-label={stream.title || name}>
      <span data-keep-dark>
        {stream.thumbnail && <img src={cdnImage(stream.thumbnail, { width: deviceWidth(480) })} alt="" loading="lazy" decoding="async"
          onError={event => { event.currentTarget.style.visibility = 'hidden'; }} />}
        <b data-on-air={stream.isLive || undefined}>{stream.isLive ? t('feed.live') : t('stories.activity.replay')}</b>
        {!!audience && audience !== '0' && <em>{stream.isLive ? <Eye /> : <Play />}{audience}</em>}
      </span>
      <strong>{stream.title || name}</strong>
      <small>
        <Avatar><AvatarImage src={stream.avatar || undefined} alt="" className="object-cover" /><AvatarFallback>{initialOf(name)}</AvatarFallback></Avatar>
        {name}
      </small>
    </button>
  );
}

export function ScrollerLiveHub({ menu, onClose, onSwipe }: {
  /** The desktop menu; phones have none. */
  menu?: ReactNode;
  onClose: () => void;
  /** Phones: open the full-screen swipe viewer. */
  onSwipe: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { isAuthenticated, openLoginModal } = useAuth();
  const [composer, setComposer] = useState(false);
  const [topic, setTopic] = useState('');
  const publicPost = useHomePostFilter();
  const query = useDeHubLive();
  const streams = useMemo(() => (query.data?.pages.flatMap(page => page.data || []) ?? [])
    .filter(publicPost).map(mapApiLiveStreamToLocal), [query.data, publicPost]);
  const games = useMemo(() => LIVE_GAMES.filter(game => streams.some(s => (s.isLive || s.replayUrl) && streamMatchesGame(s.game, game))), [streams]);
  const picked = games.find(game => game.id === topic);
  const shown = picked ? streams.filter(s => streamMatchesGame(s.game, picked)) : streams;
  const onAir = shown.filter(s => s.isLive);
  const recent = shown.filter(s => !s.isLive && !!s.replayUrl).slice(0, 24);
  const lead = onAir[0] ?? recent[0];
  const goLive = () => isAuthenticated ? setComposer(true) : openLoginModal();
  const open = (stream: LiveStream) => navigate('/app/post/' + stream.id, { state: { fromFeed: true, liveRoom: true } });
  const audience = lead && (lead.isLive ? lead.watching : '');

  // Home stays mounted under other pages, so Live steps aside until it is back.
  return createPortal(
    <div className="scroller-hub" data-menu={menu ? '' : undefined} data-no-swipe data-shorts-scrollable hidden={!isHomePath(pathname)}>
      {menu}
      <main>
        {!menu && <header>
          <button type="button" onClick={onClose} aria-label={t('common.back')}><Back /></button>
          <h1>{t('scrollerMenu.live', { defaultValue: 'Live' })}</h1>
          <button type="button" onClick={() => navigate('/app/explore')} aria-label={t('common.search')}><Search /></button>
        </header>}
        {menu && <h1 className="sr-only">{t('scrollerMenu.live', { defaultValue: 'Live' })}</h1>}
        <div className="scroller-hub-topics">
          <button type="button" aria-pressed={!picked} onClick={() => setTopic('')}>{t('filters.forYou')}</button>
          {games.map(game => <button key={game.id} type="button" aria-pressed={picked?.id === game.id} onClick={() => setTopic(game.id)}>{game.name}</button>)}
          <button type="button" onClick={() => navigate('/app/stages')}>{t('stages.title')}</button>
          <button type="button" onClick={() => navigate('/app/tv')}>{t('nav.liveTv')}</button>
          <button type="button" onClick={() => navigate('/app/music?tab=radio')}>{t('music.radio')}</button>
        </div>
        {lead ? (
          <section className="scroller-hub-lead" data-keep-dark aria-label={lead.title || lead.streamer}>
            {lead.thumbnail && <img src={cdnImage(lead.thumbnail, { width: deviceWidth(1280) })} alt="" decoding="async" />}
            <div>
              <b data-on-air={lead.isLive || undefined}>{lead.isLive ? t('feed.live') : t('stories.activity.replay')}</b>
              <h2>{lead.title || lead.streamer}</h2>
              <p>{lead.streamer}{audience ? ' · ' + t('stories.spot.watching', { n: audience }) : ''}</p>
              <span>
                <button type="button" onClick={() => !menu && lead.isLive ? onSwipe() : open(lead)}><Play />{t('stories.activity.watch')}</button>
                <button type="button" onClick={goLive}><Video />{t('goLive.goLive')}</button>
              </span>
            </div>
          </section>
        ) : (
          <section className="scroller-hub-none" role="status">
            {query.isPending ? <i aria-label={t('common.loading')} /> : <>
              <Video />
              <h2>{query.isError ? t('common.retry') : t('copy.d8c1b1fc3a37')}</h2>
              <button type="button" onClick={query.isError ? () => void query.refetch() : goLive}>{query.isError ? t('common.refresh', 'Refresh') : t('goLive.goLive')}</button>
            </>}
          </section>
        )}
        {([[t('stages.liveNow'), onAir], [t('live.progress.recentTitle'), recent]] as const).map(([title, rows]) => {
          const rest = rows.filter(s => s !== lead);
          return rest.length > 0 && (
            <section key={title} className="scroller-hub-shelf">
              <h2>{title}</h2>
              <div>{rest.map(stream => <Room key={stream.id} stream={stream} onOpen={open} />)}</div>
            </section>
          );
        })}
      </main>
      {composer && <Suspense fallback={null}><GoLiveModal isOpen onClose={() => setComposer(false)} /></Suspense>}
    </div>, document.body,
  );
}
