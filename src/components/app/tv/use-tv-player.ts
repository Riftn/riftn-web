/**
 * One live TV channel on one <video>.
 *
 * The swipe view keeps a single player and points it at whichever channel is
 * on screen, so changing channel is a source swap, not a new card. Sound
 * starts off (browsers refuse to autoplay with sound) and stays on across
 * channels once the viewer turns it on.
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
// Type-only: the hls.js runtime loads at attach time, and not at all where the
// browser plays HLS by itself (Safari and every iOS browser).
import type Hls from 'hls.js';
import { reportBrokenChannel, type TVChannel } from '@/lib/api/live-tv';
import { videoPlaybackManager } from '@/lib/video-playback-manager';
import { trackEvent } from '@/lib/analytics';

export type TvPlayerStatus = 'idle' | 'loading' | 'playing' | 'error';

const PLAYER_ID = 'tv-swipe';
/** Mid-watch hiccups ridden out before the error screen is shown. */
const MAX_AUTO_RECOVERIES = 2;

let soundOff = true;

export function useTvPlayer(videoRef: RefObject<HTMLVideoElement>, channel: TVChannel | null, enabled: boolean) {
  const [status, setStatus] = useState<TvPlayerStatus>('idle');
  const [muted, setMuted] = useState(soundOff);
  const [attempt, setAttempt] = useState(0);
  const attemptFor = useRef<string | null>(null);

  const id = channel?.id ?? null;
  const url = channel?.streamUrl ?? null;
  const name = channel?.name ?? '';
  const country = channel?.country ?? '';

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !id || !url || !enabled) {
      setStatus('idle');
      return;
    }
    const retried = attemptFor.current === id && attempt > 0;
    attemptFor.current = id;

    let disposed = false;
    let failed = false;
    let played = false;
    let hls: Hls | null = null;
    let recoverTimer: ReturnType<typeof setTimeout> | undefined;
    const startedAt = performance.now();

    setStatus('loading');
    video.muted = soundOff;
    videoPlaybackManager.register(PLAYER_ID, () => video.pause(), undefined, undefined, () => video);
    videoPlaybackManager.play(PLAYER_ID);
    if (!soundOff) videoPlaybackManager.claimAudio(PLAYER_ID);

    const fail = (detail: string) => {
      if (disposed || failed) return;
      failed = true;
      setStatus('error');
      trackEvent('tv_channel_error', { channel_id: id, channel: name, country, detail });
      if (retried) void reportBrokenChannel(id);
    };
    const play = () => {
      video.play().catch(() => {
        // Sound was on from an earlier channel and this start was not a tap.
        if (disposed || video.muted) return;
        video.muted = true;
        soundOff = true;
        setMuted(true);
        video.play().catch(() => {});
      });
    };
    const onPlaying = () => {
      if (failed) return;
      setStatus('playing');
      if (!played) {
        played = true;
        trackEvent('tv_channel_play', { channel_id: id, channel: name, country, ms: Math.round(performance.now() - startedAt) });
      }
    };
    const onWaiting = () => { if (!failed) setStatus('loading'); };
    const onError = () => fail(`media ${video.error?.code ?? ''}`.trim());
    video.addEventListener('playing', onPlaying);
    video.addEventListener('waiting', onWaiting);
    video.addEventListener('error', onError);

    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = url;
      play();
    } else {
      void import('hls.js').then(({ default: HlsLib }) => {
        if (disposed) return;
        if (!HlsLib.isSupported()) { fail('unsupported'); return; }
        const player = new HlsLib({
          enableWorker: true,
          backBufferLength: 30,
          fragLoadingTimeOut: 10000,
          manifestLoadingTimeOut: 10000,
          levelLoadingTimeOut: 10000,
        });
        hls = player;
        let networkRecoveries = 0;
        let mediaRecoveries = 0;
        player.on(HlsLib.Events.MANIFEST_PARSED, play);
        player.on(HlsLib.Events.ERROR, (_, data) => {
          if (disposed || !data.fatal) return;
          // A dropped connection or one damaged segment is usually over in a
          // second: once the channel has shown a picture, ride it out.
          if (played && data.type === HlsLib.ErrorTypes.NETWORK_ERROR && networkRecoveries < MAX_AUTO_RECOVERIES) {
            networkRecoveries++;
            setStatus('loading');
            recoverTimer = setTimeout(() => { if (!disposed) player.startLoad(); }, 1000);
            return;
          }
          if (played && data.type === HlsLib.ErrorTypes.MEDIA_ERROR && mediaRecoveries < MAX_AUTO_RECOVERIES) {
            mediaRecoveries++;
            setStatus('loading');
            player.recoverMediaError();
            return;
          }
          fail(data.details);
        });
        player.loadSource(url);
        player.attachMedia(video);
      }).catch(() => fail('player load'));
    }

    return () => {
      disposed = true;
      clearTimeout(recoverTimer);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('waiting', onWaiting);
      video.removeEventListener('error', onError);
      hls?.destroy();
      video.pause();
      video.removeAttribute('src');
      video.load();
      videoPlaybackManager.unregister(PLAYER_ID);
    };
  }, [videoRef, id, url, name, country, enabled, attempt]);

  const setSound = useCallback((off: boolean) => {
    soundOff = off;
    setMuted(off);
    const video = videoRef.current;
    if (video) {
      video.muted = off;
      if (!off && video.paused) video.play().catch(() => {});
    }
    if (!off) {
      videoPlaybackManager.globalMuted = false;
      videoPlaybackManager.claimAudio(PLAYER_ID);
    }
  }, [videoRef]);

  const toggleMute = useCallback(() => setSound(!soundOff), [setSound]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return { status, muted, toggleMute, setSound, retry };
}
