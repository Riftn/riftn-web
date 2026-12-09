import { useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { Music2, Radio } from 'lucide-react';
import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { buildImageUrl } from '@/lib/media-url';
import { formatTime as formatDuration } from '@/lib/audio-waveform';
import {
  getLocalListening,
  getShowListening,
  subscribeLocalListening,
  useNowPlaying,
  type ListenKind,
} from '@/lib/now-playing';
import { useAudioPostPlayback } from '@/lib/audio-post-playback';
import { useOptionalRadioPlayer } from '@/hooks/use-radio-player';
import './listening-card.css';

/** What the card draws, from the API (visitors) or this device (own profile). */
export interface ListeningView {
  kind: ListenKind;
  id: string;
  title: string;
  artist: string;
  /** Ready-to-use image URL. */
  cover?: string;
  /** Seconds at `at` (ms). */
  position: number;
  at: number;
  duration: number;
  paused: boolean;
}

function coverFor(kind: ListenKind, id: string, artwork?: string | null): string | undefined {
  if (!artwork) return undefined;
  if (kind === 'radio') return /^https:\/\//i.test(artwork) ? artwork : undefined;
  return buildImageUrl(id, artwork, 160) || undefined;
}

function useLocalListening() {
  return useSyncExternalStore(subscribeLocalListening, getLocalListening, () => null);
}

/**
 * "Listening on Riftn" under a profile's bio, while its owner plays a song,
 * music video or radio station on Riftn. Visitors get "Listen along". On your
 * own profile it reads this device straight away, and says when it is hidden
 * from others (Settings > Privacy).
 */
export function ListeningCard({ address, isOwn, customs }: { address?: string | null; isOwn: boolean; customs?: Record<string, unknown> | null }) {
  const active = useContext(CachedPageActiveContext);
  const remote = useNowPlaying(address, active && !isOwn);
  const local = useLocalListening();
  // A local entry changes identity on every read; re-key on what matters.
  const localKey = local ? `${local.kind}:${local.id}:${local.paused}:${Math.round(local.position)}` : '';

  const view = useMemo<ListeningView | null>(() => {
    if (isOwn) {
      if (!local) return null;
      return {
        kind: local.kind,
        id: local.id,
        title: local.title || '',
        artist: local.artist || '',
        cover: coverFor(local.kind, local.id, local.artwork),
        position: local.position,
        at: Date.now(),
        duration: local.duration,
        paused: local.paused,
      };
    }
    const c = remote.data;
    if (!c) return null;
    return {
      kind: c.kind,
      id: c.id,
      title: c.title,
      artist: c.artist,
      cover: coverFor(c.kind, c.id, c.artwork),
      position: c.position,
      at: remote.dataUpdatedAt || Date.now(),
      duration: c.duration,
      paused: c.paused,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOwn, localKey, remote.data, remote.dataUpdatedAt]);

  if (!active || !view || !view.title) return null;
  const hidden = isOwn && !getShowListening(customs ?? null);
  return <ListeningCardView view={view} isOwn={isOwn} hiddenFromOthers={hidden} />;
}

export function ListeningCardView({ view, isOwn, hiddenFromOthers = false }: { view: ListeningView; isOwn: boolean; hiddenFromOthers?: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [now, setNow] = useState(() => Date.now());
  const [coverFailed, setCoverFailed] = useState(false);
  const [joining, setJoining] = useState(false);
  const corner = useAudioPostPlayback();
  const radio = useOptionalRadioPlayer();

  useEffect(() => {
    if (view.paused) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [view.paused, view.id]);
  useEffect(() => setCoverFailed(false), [view.cover]);

  const isRadio = view.kind === 'radio';
  const elapsed = view.paused ? view.position : view.position + Math.max(0, now - view.at) / 1000;
  const position = view.duration > 0 ? Math.min(elapsed, view.duration) : elapsed;
  const ratio = view.duration > 0 ? Math.max(0, Math.min(1, position / view.duration)) : 0;

  const alreadyHere = view.kind === 'song'
    ? corner.tokenId === view.id && corner.isPlaying
    : isRadio
      ? radio?.currentStation?.stationuuid === view.id && !!radio?.isPlaying
      : false;

  const openItem = () => {
    if (isRadio) return;
    navigate(`/app/post/${view.id}`);
  };

  const listenAlong = async () => {
    if (joining || alreadyHere) return;
    setJoining(true);
    try {
      if (view.kind === 'video') {
        navigate(`/app/post/${view.id}`);
      } else if (isRadio) {
        const { getStationsByUuid } = await import('@/lib/api/radio-browser');
        const [station] = await getStationsByUuid([view.id]);
        if (station && radio) radio.play(station);
      } else {
        const [{ getNFTInfo }, { mapNFTToVideoItem }, playback] = await Promise.all([
          import('@/lib/api/dehub/feed'),
          import('@/lib/music-feed-items'),
          import('@/lib/audio-post-playback'),
        ]);
        const nft = await getNFTInfo(view.id);
        const item = mapNFTToVideoItem(nft, 0) as { id: string | number; audioUrl?: string; title?: string; channel?: string; thumbnail?: string; channelAvatar?: string };
        if (!item?.audioUrl) {
          navigate(`/app/post/${view.id}`);
          return;
        }
        playback.playAudioQueue([{
          tokenId: String(item.id),
          audioUrl: item.audioUrl,
          title: item.title || view.title,
          artist: item.channel || view.artist,
          artworkUrl: item.thumbnail || item.channelAvatar || null,
        }]);
        // Join where they are: the engine applies it once the file has a length.
        const at = view.paused ? view.position : view.position + Math.max(0, Date.now() - view.at) / 1000;
        if (view.duration > 0 && at > 2) playback.seekAudioPost(Math.min(0.98, at / view.duration));
      }
    } catch {
      navigate(isRadio ? '/app/music' : `/app/post/${view.id}`);
    } finally {
      setJoining(false);
    }
  };

  const status = view.paused
    ? t('listening.paused', { defaultValue: 'Paused' })
    : t('listening.label', { defaultValue: 'Listening on Riftn' });

  return (
    <div data-listening-card data-paused={view.paused ? 'true' : 'false'} className="text-white" onClick={(e) => e.stopPropagation()}>
      <div className="lc-top">
        {!view.paused && <span className="lc-eq" aria-hidden><i /><i /><i /></span>}
        <span className="lc-label">{status}</span>
        {isRadio && !view.paused && <span className="lc-live">{t('listening.live', { defaultValue: 'Live radio' })}</span>}
      </div>
      <div className="lc-main">
        <button
          type="button"
          className="lc-item"
          onClick={openItem}
          disabled={isRadio}
          aria-label={isRadio ? view.title : t('listening.open', { defaultValue: 'Open {{title}}', title: view.title })}
        >
          <span className="lc-art" aria-hidden>
            {view.cover && !coverFailed
              ? <img src={view.cover} alt="" loading="lazy" onError={() => setCoverFailed(true)} />
              : isRadio ? <Radio className="h-5 w-5" /> : <Music2 className="h-5 w-5" />}
          </span>
          <span className="lc-text">
            <span className="lc-title">{view.title}</span>
            {view.artist && <span className="lc-artist">{view.artist}</span>}
          </span>
        </button>
        {!isOwn && (
          <KitButton
            variant="quiet"
            className="lc-along"
            onClick={listenAlong}
            disabled={joining || alreadyHere}
            aria-busy={joining}
          >
            {alreadyHere
              ? t('listening.alongNow', { defaultValue: 'Listening along' })
              : t('listening.along', { defaultValue: 'Listen along' })}
          </KitButton>
        )}
      </div>
      {!isRadio && view.duration > 0 && (
        <div className="lc-progress">
          <span className="lc-time">{formatDuration(position)}</span>
          <span className="lc-bar" aria-hidden><i style={{ transform: `scaleX(${ratio})` }} /></span>
          <span className="lc-time">{formatDuration(view.duration)}</span>
        </div>
      )}
      {hiddenFromOthers && (
        <p className="lc-note">
          {t('listening.hiddenOwn', { defaultValue: 'Only you can see this.' })}{' '}
          <Link to="/app/settings?tab=privacy#show-listening">{t('listening.turnOn', { defaultValue: 'Show it on my profile' })}</Link>
        </p>
      )}
    </div>
  );
}
