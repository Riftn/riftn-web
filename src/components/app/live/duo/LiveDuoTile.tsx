import { Suspense, lazy, useEffect, useImperativeHandle, useLayoutEffect, useRef, type CSSProperties, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import Maximize from '@/components/ui/cut-icons/fullscreen';
import Minimize from '@/components/ui/cut-icons/exit-fullscreen';
import Eye from '@/components/ui/cut-icons/visibility';
import Volume2 from '@/components/ui/cut-icons/volume';
import VolumeX from '@/components/ui/cut-icons/mute';
import X from '@/components/ui/cut-icons/close';
import { LiveTileBadge } from '@/components/app/cards/LiveReel';
import { ShortAvatar } from '@/components/app/cards/ShortsReel';
import { BadgedName } from '@/components/app/BadgedName';
import { MediaControlIcon } from '@/components/app/video/MediaControlIcon';
import { LiveBufferRing } from '@/components/app/live/LiveBufferRing';
import { LiveReactionFlow, type SelfReaction } from '@/components/app/live/LiveReactionFlow';
import { useStreamPresence } from '@/hooks/use-stream-presence';
import { useFeedViewTracking } from '@/hooks/use-view-tracking';
import { formatCount } from '@/lib/format-count';
import { cdnImage, deviceWidth } from '@/lib/media-url';
import { cn } from '@/lib/utils';
import type { DuoBox } from '@/lib/live/duo-layout';
import type { LiveStream } from '@/types/feed.types';
import { useDuoPlayer } from './use-duo-player';

// Only decoration: after a deploy an open tab can no longer fetch it, and that
// must not take the picture down with it.
const LiveVideoGifts = lazy(() => import('@/components/app/live/LiveVideoGifts').catch(() => ({ default: () => null })));
const ICON = 'grid h-10 w-10 shrink-0 place-items-center text-white';

export interface DuoTileHandle {
  /** Straight on the element, inside the press, which is what lets a browser play sound. */
  setMuted: (muted: boolean) => void;
  pause: () => void;
  video: () => HTMLVideoElement | null;
}

interface LiveDuoTileProps {
  stream: LiveStream;
  box: DuoBox & { turned?: boolean };
  /** Slide to a new place instead of being there at once. */
  glide: boolean;
  hidden: boolean;
  /** This is the one you hear. */
  heard: boolean;
  soundOn: boolean;
  solo: boolean;
  /** Its buttons are out of the way (full screen, nothing touched for a while). */
  quiet: boolean;
  poster?: string;
  reaction: SelfReaction | null;
  handle: Ref<DuoTileHandle>;
  /** Read when the room closes: leave the running picture for the next page. */
  keep: () => boolean;
  onPress: () => void;
  onSound: () => void;
  onSolo: () => void;
  onClose: () => void;
  onShape: (ratio: number) => void;
  onEnded: () => void;
  onSoundRefused: () => void;
}

export function LiveDuoTile({
  stream, box, glide, hidden, heard, soundOn, solo, quiet, poster, reaction, handle, keep,
  onPress, onSound, onSolo, onClose, onShape, onEnded, onSoundRefused,
}: LiveDuoTileProps) {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement>(null);
  const viewRef = useFeedViewTracking(stream.tokenId || stream.id);
  const watching = useStreamPresence(stream.streamId, true);
  const player = useDuoPlayer(stream, videoRef, { onEnded, onSoundRefused });
  const muted = !heard || !soundOn;
  const name = stream.streamer || stream.creatorUsername || '';
  const picture = poster ?? (stream.thumbnail ? cdnImage(stream.thumbnail, { width: deviceWidth(640) }) : undefined);

  useImperativeHandle(handle, () => ({
    setMuted: (next) => { if (videoRef.current) videoRef.current.muted = next; },
    pause: () => videoRef.current?.pause(),
    video: () => videoRef.current,
  }), []);
  useLayoutEffect(() => { if (videoRef.current) videoRef.current.muted = muted; }, [muted]);

  const leaving = useRef({ keep, handBack: player.handBack });
  leaving.current = { keep, handBack: player.handBack };
  // A layout cleanup, so it runs before the player lets go of its session.
  useLayoutEffect(() => () => { if (leaving.current.keep()) leaving.current.handBack(); }, []);

  const shapeRef = useRef(onShape);
  shapeRef.current = onShape;
  useEffect(() => { if (player.ratio) shapeRef.current(player.ratio); }, [player.ratio]);

  const soundLabel = muted ? t('liveMini.unmute', 'Unmute') : t('liveMini.mute', 'Mute');
  const soloLabel = solo ? t('calls.roomExitFullScreen', 'Exit full screen') : t('calls.roomFullScreen', 'Full screen');
  const style: CSSProperties = {
    left: box.x, top: box.y, width: box.w, height: box.h,
    transform: box.turned ? 'rotate(90deg)' : undefined,
  };

  return (
    <div
      ref={viewRef}
      data-live-duo-tile
      data-glide={glide || undefined}
      data-hidden={hidden || undefined}
      data-solo={solo || undefined}
      aria-hidden={hidden || undefined}
      className="live-duo-tile text-white"
      style={style}
    >
      <video ref={videoRef} playsInline muted={muted} className="absolute inset-0 h-full w-full object-contain" />
      {picture && (
        <img alt="" src={picture} data-gone={player.hasPicture || undefined} className="live-duo-poster" />
      )}
      <Suspense fallback={null}>
        {stream.streamId && <LiveVideoGifts streamId={stream.streamId} creatorId={stream.creatorId} watching={!hidden} onTop={!hidden} muted={muted} />}
      </Suspense>
      <LiveReactionFlow streamId={stream.streamId} enabled={!hidden} bottom={52} self={reaction} />
      <span className="absolute inset-0 grid place-items-center">
        {player.paused
          ? <span className="rounded bg-black/60 px-2 py-1 text-sm text-white/80">{t('copy.91b75d1b48f9', { defaultValue: 'Live paused' })}</span>
          : <LiveBufferRing show={player.waiting} size={56} />}
      </span>
      <button
        type="button"
        aria-pressed={heard}
        aria-label={t('live.duoListen', { defaultValue: 'Listen to {{name}}', name })}
        onClick={onPress}
        className="absolute inset-0 touch-manipulation select-none"
      />
      <div data-quiet={quiet || undefined} className="live-duo-chrome">
        <span className="absolute left-2.5 top-2.5 flex items-center gap-2 text-xs font-medium [text-shadow:0_1px_2px_rgb(0_0_0/0.5)]">
          <LiveTileBadge isLive />
          {watching != null && <span className="inline-flex items-center gap-1 tabular-nums"><Eye className="h-3.5 w-3.5" />{formatCount(watching)}</span>}
        </span>
        {!solo && (
          <button type="button" data-media-icon data-on-media onClick={onClose} aria-label={t('liveMini.close', 'Close live')} title={t('liveMini.close', 'Close live')}
            className={cn(ICON, 'pointer-events-auto absolute right-0.5 top-0.5')}>
            <MediaControlIcon icon={X} />
          </button>
        )}
        <span className="absolute inset-x-0 bottom-0 flex items-center gap-2 pb-0.5 pl-2.5 pr-0.5 [text-shadow:0_1px_2px_rgb(0_0_0/0.5)]">
          <span className="live-duo-face"><ShortAvatar avatar={stream.avatar} username={name} /></span>
          <span className="flex min-w-0 flex-1">
            <BadgedName address={stream.creatorId} lookupId={stream.creatorUsername || stream.creatorId || name} username={stream.creatorUsername || name}
              wrapperClassName="text-[13px] leading-4" className="font-semibold">
              {name}
            </BadgedName>
          </span>
          <button type="button" data-media-icon data-on-media onClick={onSolo} aria-label={soloLabel} title={soloLabel} className={cn(ICON, 'pointer-events-auto -mr-2')}>
            <MediaControlIcon icon={solo ? Minimize : Maximize} />
          </button>
          <button type="button" data-media-icon data-on-media onClick={onSound} aria-label={soundLabel} title={soundLabel} className={cn(ICON, 'pointer-events-auto')}>
            <MediaControlIcon icon={muted ? VolumeX : Volume2} />
          </button>
        </span>
      </div>
    </div>
  );
}
