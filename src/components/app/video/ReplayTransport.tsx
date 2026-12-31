import { useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import Minimize from '@/components/ui/cut-icons/exit-fullscreen';
import PictureInPicture2 from '@/components/ui/cut-icons/picture-in-picture';
import Volume2 from '@/components/ui/cut-icons/volume';
import VolumeX from '@/components/ui/cut-icons/mute';
import Maximize from '@/components/ui/cut-icons/fullscreen';
import Play from '@/components/ui/cut-icons/play';
import Pause from '@/components/ui/cut-icons/pause';
import Repeat from '@/components/ui/cut-icons/repost';
import { MediaControlIcon } from '@/components/app/video/MediaControlIcon';
import { VideoVolumeControl } from '@/components/app/video/VideoVolumeControl';
import { cn } from '@/lib/utils';

const SPEEDS = [1, 1.25, 1.5, 2];
const HIDE_MS = 2500;

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  const s = Math.floor(seconds % 60).toString().padStart(2, '0');
  const m = Math.floor(seconds / 60) % 60;
  const h = Math.floor(seconds / 3600);
  return h > 0 ? `${h}:${m.toString().padStart(2, '0')}:${s}` : `${m}:${s}`;
}

interface Props {
  videoRef: RefObject<HTMLVideoElement>;
  /** The element pointer activity is read from (the player frame). */
  frameRef: RefObject<HTMLElement>;
  playing: boolean;
  onTogglePlay: () => void;
  position: number;
  duration: number;
  muted: boolean;
  volume: number;
  volumeOpen: boolean;
  onVolumeOpenChange: (open: boolean) => void;
  onToggleMute: () => void;
  onVolume: (level: number) => void;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
}

/**
 * A live replay's transport: the same bare row and scrub line every video
 * post plays with (VideoCard's desktop overlay controls), over the picture,
 * fading out while it plays. Replaces the browser's own control bar.
 */
export function ReplayTransport({
  videoRef, frameRef, playing, onTogglePlay, position, duration, muted, volume, volumeOpen, onVolumeOpenChange,
  onToggleMute, onVolume, fullscreen, onToggleFullscreen,
}: Props) {
  const { t } = useTranslation();
  const [active, setActive] = useState(false);
  const [rate, setRate] = useState(1);
  const [looping, setLooping] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const wake = () => {
      setActive(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setActive(false), HIDE_MS);
    };
    const leave = () => {
      if (timer.current) clearTimeout(timer.current);
      setActive(false);
    };
    frame.addEventListener('pointermove', wake);
    frame.addEventListener('pointerenter', wake);
    frame.addEventListener('pointerleave', leave);
    return () => {
      frame.removeEventListener('pointermove', wake);
      frame.removeEventListener('pointerenter', wake);
      frame.removeEventListener('pointerleave', leave);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [frameRef]);

  const visible = !playing || active || volumeOpen;
  const progress = duration > 0 ? Math.min(1, position / duration) * 100 : 0;
  const stop = (event: React.SyntheticEvent) => event.stopPropagation();

  const togglePlay = (event: React.MouseEvent) => {
    event.stopPropagation();
    onTogglePlay();
  };
  const cycleRate = (event: React.MouseEvent) => {
    event.stopPropagation();
    const next = SPEEDS[(SPEEDS.indexOf(rate) + 1) % SPEEDS.length];
    setRate(next);
    if (videoRef.current) videoRef.current.playbackRate = next;
  };
  const toggleLoop = (event: React.MouseEvent) => {
    event.stopPropagation();
    setLooping(on => {
      if (videoRef.current) videoRef.current.loop = !on;
      return !on;
    });
  };
  const pictureInPicture = (event: React.MouseEvent) => {
    event.stopPropagation();
    const video = videoRef.current;
    if (!video) return;
    if (document.pictureInPictureElement) void document.exitPictureInPicture().catch(() => undefined);
    else void video.requestPictureInPicture?.().catch(() => undefined);
  };

  // Inside a [data-video-card] scope so the shared player styles
  // (media-controls.css) paint it exactly like a video post's controls.
  return (
    <div data-video-card className="contents">
    <div
      data-video-controls
      data-replay-transport
      data-no-swipe
      data-no-navigate
      data-controls-hidden={visible ? undefined : 'true'}
      data-video-scrubber="line"
      onClick={stop}
      className="absolute bottom-0 left-0 right-0 z-10 bg-gradient-to-t from-black/60 to-transparent pb-1.5 pt-8 transition-opacity duration-200"
    >
      <div data-video-scrub-surface className="absolute bottom-0 left-0 right-0 h-16 touch-pan-y" />
      <div data-video-button-row className="flex items-center justify-between gap-1 px-2">
        <div data-video-transport className="flex items-center gap-1">
          <button data-video-bare type="button" aria-label={t(playing ? 'audioPost.pause' : 'audioPost.play')}
            className="flex h-8 w-8 items-center justify-center text-white" onClick={togglePlay}>
            <MediaControlIcon icon={playing ? Pause : Play} plain />
          </button>
          <div data-video-volume>
            <VideoVolumeControl
              layout="beside"
              volume={volume} muted={muted || volume === 0}
              onToggleMute={(event) => { event.stopPropagation(); onToggleMute(); }}
              onVolume={onVolume}
              open={volumeOpen} onOpenChange={onVolumeOpenChange}
              label={muted ? t('copy.ce4ee4efc5e3', { defaultValue: 'Unmute' }) : t('copy.8dd6857baf02', { defaultValue: 'Mute' })}
              sliderLabel={t('videoPlayer.volume')}
              buttonData={{ 'data-video-bare': true }}
              buttonClassName="h-8 w-8 text-white flex items-center justify-center"
            >
              {muted || volume === 0 ? <MediaControlIcon icon={VolumeX} plain /> : <MediaControlIcon icon={Volume2} plain />}
            </VideoVolumeControl>
          </div>
          <span data-video-bare data-video-time data-keep-dark className="min-w-[36px] text-center text-xs font-medium tabular-nums text-white">
            {formatTime(Math.max(0, Math.ceil(duration - position)))}
          </span>
        </div>
        <div data-video-inline-tools className="ml-auto flex shrink-0 items-center gap-1">
          <button data-on-media data-video-speed type="button" onClick={cycleRate}
            className="flex h-8 w-[44px] items-center justify-center tabular-nums text-white"
            style={{ fontFamily: 'Manrope, sans-serif', touchAction: 'manipulation' }}
            aria-label={t('copy.afec2b22114c', { defaultValue: 'Playback speed' })}>
            <span>{rate}x</span>
          </button>
          <button data-on-media type="button" onClick={toggleLoop} aria-pressed={looping}
            className="flex h-8 w-8 items-center justify-center text-white"
            aria-label={looping ? t('copy.5178a4089a25', { defaultValue: 'Disable loop' }) : t('copy.833dcdfad12f', { defaultValue: 'Enable loop' })}>
            <MediaControlIcon icon={Repeat} active={looping} plain />
          </button>
          {typeof document !== 'undefined' && document.pictureInPictureEnabled && (
            <button data-on-media type="button" onClick={pictureInPicture}
              className="flex h-8 w-8 items-center justify-center text-white"
              aria-label={t('copy.c49677dc5ccd', { defaultValue: 'Picture in picture' })}>
              <MediaControlIcon icon={PictureInPicture2} plain />
            </button>
          )}
          <button data-video-bare type="button" onClick={(event) => { event.stopPropagation(); onToggleFullscreen(); }}
            aria-label={t(fullscreen ? 'stages.exitFullscreen' : 'stages.fullscreen', fullscreen ? 'Exit fullscreen' : 'Fullscreen')}
            className="flex h-8 w-8 shrink-0 items-center justify-center text-white">
            <MediaControlIcon icon={fullscreen ? Minimize : Maximize} plain />
          </button>
        </div>
      </div>
      <input
        type="range"
        min={0}
        max={duration || 100}
        step="any"
        value={position}
        disabled={duration <= 0}
        onClick={stop}
        onChange={(event) => {
          const video = videoRef.current;
          if (video) video.currentTime = Number(event.currentTarget.value);
        }}
        aria-label={t('copy.fbf43b093f92', { defaultValue: 'Video progress' })}
        data-scrubber-line=""
        className={cn('flex-1 h-6 cursor-pointer touch-pan-y appearance-none rounded-full bg-transparent',
          '[&::-webkit-slider-thumb]:appearance-none [&::-moz-range-thumb]:border-0')}
        style={{
          backgroundImage: `linear-gradient(to right, var(--video-strip-ink, white) ${progress}%, var(--video-strip-track, rgba(255,255,255,0.3)) ${progress}%), linear-gradient(var(--video-strip-rim, rgba(0,0,0,0.65)), var(--video-strip-rim, rgba(0,0,0,0.65)))`,
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
          backgroundSize: '100% 4px',
        }}
      />
    </div>
    </div>
  );
}
