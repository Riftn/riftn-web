/**
 * One live TV channel on one <video>.
 *
 * The swipe view keeps a single player and points it at whichever channel is
 * on screen, so changing channel is a source swap, not a new card. Sound
 * starts off (browsers refuse to autoplay with sound) and stays on across
 * channels once the viewer turns it on.
 *
 * TV is always on: a hidden tab or an unfocused window never stops it. Where
 * the browser stops it anyway, or a call did, coming back jumps to live and
 * plays by itself; a stream that died meanwhile is opened again.
 */
import { useCallback, useContext, useEffect, useRef, useState, type RefObject } from 'react';
// Type-only: the hls.js runtime loads at attach time, and not at all where the
// browser plays HLS by itself (Safari and every iOS browser).
import type Hls from 'hls.js';
import { reportBrokenChannel, type TVChannel } from '@/lib/api/live-tv';
import { catchUpToLiveEdge, onReturnToTab } from '@/lib/live-background';
import { isVideoInPictureInPicture } from '@/lib/picture-in-picture';
import { tvSound } from '@/lib/tv-sound';
import { visualActivity } from '@/lib/visual-activity';
import { videoPlaybackManager } from '@/lib/video-playback-manager';
import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';
import { trackEvent } from '@/lib/analytics';

export type TvPlayerStatus = 'idle' | 'loading' | 'playing' | 'error';

const PLAYER_ID = 'tv-swipe';
/** Mid-watch hiccups ridden out before the error screen is shown. */
const MAX_AUTO_RECOVERIES = 2;
/** This long without a hiccup, and the next one gets its own chances. */
const RECOVERY_RESET_MS = 60_000;
/** A picture that stands still this long while watched is opened again. */
const STALLED_AFTER_MS = 12_000;
/** Times in a row a channel that was playing is opened again before it counts as off the air. */
const MAX_REOPENS = 3;
const REOPEN_WAIT_MS = [500, 3000, 8000];
/** Back on the page with the picture still not moving after this: open the stream again. */
const STUCK_AFTER_MS = 5000;
/** Further behind live than this is worth a reload where the player can't tell us the live edge. */
const MAX_BEHIND_S = 8;

export function useTvPlayer(videoRef: RefObject<HTMLVideoElement>, channel: TVChannel | null, enabled: boolean) {
  const [status, setStatus] = useState<TvPlayerStatus>('idle');
  const [muted, setMuted] = useState(tvSound.off);
  const [attempt, setAttempt] = useState(0);
  // Reopened without the viewer asking, so it never counts as a failed retry.
  const [reopened, setReopened] = useState(0);
  const resumeRef = useRef<() => void>(() => {});
  // The page stays mounted, and its player stopped, behind other Riftn pages.
  const pageShown = useContext(CachedPageActiveContext);
  const pageShownRef = useRef(pageShown);
  pageShownRef.current = pageShown;
  const attemptFor = useRef<string | null>(null);
  /** The channel's own drops, so one that keeps dying ends on the error screen. */
  const drops = useRef<{ id: string | null; count: number; at: number }>({ id: null, count: 0, at: 0 });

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
    let stuckTimer: ReturnType<typeof setTimeout> | undefined;
    let stallTimer: ReturnType<typeof setTimeout> | undefined;
    const startedAt = performance.now();
    let firstPicture = { at: 0, time: 0 };

    setStatus('loading');
    // May have been turned on in the activity bar since this page last played.
    setMuted(tvSound.off);
    video.muted = tvSound.off;
    videoPlaybackManager.register(PLAYER_ID, () => video.pause(), undefined, undefined, () => video, true);
    videoPlaybackManager.play(PLAYER_ID);
    if (!tvSound.off) videoPlaybackManager.claimAudio(PLAYER_ID);

    // Streams end, stall or lose their address after a while. Opening the
    // channel again carries on live, so the viewer never has to press anything.
    const openAgain = () => {
      const last = drops.current;
      if (last.id !== id || performance.now() - last.at > RECOVERY_RESET_MS) drops.current = { id, count: 0, at: 0 };
      if (!played && !drops.current.count) return false;
      if (drops.current.count >= MAX_REOPENS) return false;
      const wait = REOPEN_WAIT_MS[drops.current.count];
      drops.current = { id, count: drops.current.count + 1, at: performance.now() };
      setStatus('loading');
      clearTimeout(recoverTimer);
      recoverTimer = setTimeout(() => {
        if (disposed) return;
        // Behind another page or a call: it opens when the viewer is back.
        if (!pageShownRef.current || !visualActivity.isLivePlaybackAllowed()) { failed = true; return; }
        setReopened((n) => n + 1);
      }, wait);
      return true;
    };
    const fail = (detail: string) => {
      if (disposed || failed) return;
      if (detail !== 'unsupported' && openAgain()) return;
      failed = true;
      setStatus('error');
      trackEvent('tv_channel_error', { channel_id: id, channel: name, country, detail });
      if (retried) void reportBrokenChannel(id);
    };
    const play = () => {
      video.play().catch((error: unknown) => {
        // Paused or reloaded before it could start: not a refusal of sound.
        if ((error as DOMException | null)?.name === 'AbortError') return;
        // Sound was on from an earlier channel and this start was not a tap.
        if (disposed || video.muted) return;
        video.muted = true;
        tvSound.off = true;
        setMuted(true);
        video.play().catch(() => {});
      });
    };
    const resume = () => {
      if (disposed || !pageShownRef.current || !visualActivity.isLivePlaybackAllowed()) return;
      // Only a channel that has shown a picture: the first load has its own errors.
      const droppedOff = drops.current.id === id && drops.current.count > 0;
      if (!played && !droppedOff) return;
      if (failed) { setReopened((n) => n + 1); return; }
      videoPlaybackManager.play(PLAYER_ID);
      if (!tvSound.off) videoPlaybackManager.claimAudio(PLAYER_ID);
      // Chrome's own HLS player has no seekable range, so go by the clock.
      const behind = (performance.now() - firstPicture.at) / 1000 - (video.currentTime - firstPicture.time);
      if (!hls && !video.seekable.length && behind > MAX_BEHIND_S) { setReopened((n) => n + 1); return; }
      catchUpToLiveEdge(video, hls);
      if (video.paused) play();
      const from = video.currentTime;
      clearTimeout(stuckTimer);
      stuckTimer = setTimeout(() => {
        if (disposed || !pageShownRef.current || document.visibilityState === 'hidden' || !visualActivity.isLivePlaybackAllowed()) return;
        if (Math.abs(video.currentTime - from) < 0.5) setReopened((n) => n + 1);
      }, STUCK_AFTER_MS);
    };
    resumeRef.current = resume;
    const stopReturn = onReturnToTab(resume);
    // The window was in view but unfocused, or a call just ended.
    const stopActivity = visualActivity.subscribe(() => {
      if (document.visibilityState === 'visible' && video.paused && !isVideoInPictureInPicture(video)) resume();
    });
    const onPlaying = () => {
      if (failed) return;
      setStatus('playing');
      if (!played) {
        played = true;
        firstPicture = { at: performance.now(), time: video.currentTime };
        trackEvent('tv_channel_play', { channel_id: id, channel: name, country, ms: Math.round(performance.now() - startedAt) });
      }
    };
    const onWaiting = () => {
      if (failed) return;
      setStatus('loading');
      clearTimeout(stallTimer);
      const from = video.currentTime;
      stallTimer = setTimeout(() => {
        if (disposed || failed || video.paused || Math.abs(video.currentTime - from) > 0.5) return;
        openAgain();
      }, STALLED_AFTER_MS);
    };
    const onEnded = () => { if (!failed) openAgain(); };
    const onError = () => fail(`media ${video.error?.code ?? ''}`.trim());
    video.addEventListener('playing', onPlaying);
    video.addEventListener('waiting', onWaiting);
    video.addEventListener('error', onError);
    video.addEventListener('ended', onEnded);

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
        let recoveredAt = 0;
        player.on(HlsLib.Events.MANIFEST_PARSED, play);
        player.on(HlsLib.Events.ERROR, (_, data) => {
          if (disposed || !data.fatal) return;
          const now = performance.now();
          if (now - recoveredAt > RECOVERY_RESET_MS) { networkRecoveries = 0; mediaRecoveries = 0; }
          recoveredAt = now;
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
      clearTimeout(stuckTimer);
      clearTimeout(stallTimer);
      stopReturn();
      stopActivity();
      resumeRef.current = () => {};
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('waiting', onWaiting);
      video.removeEventListener('error', onError);
      video.removeEventListener('ended', onEnded);
      hls?.destroy();
      video.pause();
      video.removeAttribute('src');
      video.load();
      videoPlaybackManager.unregister(PLAYER_ID);
    };
  }, [videoRef, id, url, name, country, enabled, attempt, reopened]);

  // Back from another Riftn page: live again.
  useEffect(() => { if (pageShown) resumeRef.current(); }, [pageShown]);

  const setSound = useCallback((off: boolean) => {
    tvSound.off = off;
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

  const toggleMute = useCallback(() => setSound(!tvSound.off), [setSound]);
  const retry = useCallback(() => {
    drops.current = { id: null, count: 0, at: 0 };
    setAttempt((n) => n + 1);
  }, []);

  /** A tap on a stopped picture (headphones or a media key paused it). */
  const resume = useCallback(() => { if (videoRef.current?.paused) resumeRef.current(); }, [videoRef]);

  return { status, muted, toggleMute, setSound, retry, resume };
}
