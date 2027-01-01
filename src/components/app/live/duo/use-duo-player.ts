import { useEffect, useRef, useState, type RefObject } from 'react';
import type Hls from 'hls.js';
import type { WhepSubscription } from '@/lib/livepeer/whep';
import type { LiveStream } from '@/types/feed.types';
import { useLivePlaybackFeedback } from '@/hooks/use-live-playback-feedback';
import { rememberLiveAspect } from '@/hooks/use-media-aspect';
import { useLivePlaybackAllowed, visualActivity } from '@/lib/visual-activity';
import { catchUpToLiveEdge, onReturnToTab } from '@/lib/live-background';
import { leaveLastFrame, stashLiveSession, takeLiveSession } from '@/lib/live-handoff';
import { BIG_EVENT_HLS_CONFIG, edgeWhepEndpointFor, fetchTurnServers, isBigEventPlayback, liveSourceFromHlsUrl, whepEndpointFor } from '@/lib/live-ingest';
import { LIVE_HLS_CONFIG, playsNativeHls, takeWarmLiveHls } from '@/lib/live/hls-standby';
import { startOnKeyframe } from '@/lib/live/keyframe-start';
import { nativeLiveEdge, openNativeLiveSteady, watchLiveProgress } from '@/lib/live/stall-watchdog';
import { firstWhepRoute, hasRealPicture, preferAndroidHls, whepRecentlySilent, type WhepRoute } from '@/lib/live/whep-memory';

/** WebRTC either shows a picture in this long or HLS does it instead. */
const WHEP_PICTURE_MS = 4500;
const RETRY_MS = 3000;

export interface DuoPlayer {
  hasPicture: boolean;
  waiting: boolean;
  /** The streamer stopped sending for now. */
  paused: boolean;
  ratio: number | undefined;
  /** Leave the running session for the next page to carry on with. */
  handBack: () => void;
}

/**
 * One of the two pictures: the page's running WebRTC session when it left one,
 * a new one, or HLS. It never decides about sound, it only says when the
 * browser refused to start with it.
 */
export function useDuoPlayer(stream: LiveStream, videoRef: RefObject<HTMLVideoElement>, { onEnded, onSoundRefused }: {
  onEnded: () => void;
  onSoundRefused: () => void;
}): DuoPlayer {
  const { streamId } = stream;
  const urlsKey = (stream.playbackUrls?.length ? stream.playbackUrls : [stream.playbackUrl]).filter(Boolean).join('\n');
  const [hasPicture, setHasPicture] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const [ratio, setRatio] = useState<number>();
  const allowed = useLivePlaybackAllowed();
  const { broadcastPaused, broadcastEnded, refreshingPlayback } = useLivePlaybackFeedback(streamId, waiting, true, stream.liveStatus);
  const hlsRef = useRef<Hls | null>(null);
  const sessionRef = useRef<WhepSubscription | null>(null);
  const keepSession = useRef(false);
  const callbacks = useRef({ onEnded, onSoundRefused });
  callbacks.current = { onEnded, onSoundRefused };
  const playRef = useRef<() => void>(() => {});
  playRef.current = () => {
    const video = videoRef.current;
    if (!video || !visualActivity.isLivePlaybackAllowed()) return;
    void video.play().catch((error: unknown) => {
      if (!(error instanceof DOMException) || error.name !== 'NotAllowedError' || video.muted) return;
      video.muted = true;
      callbacks.current.onSoundRefused();
      void video.play().catch(() => undefined);
    });
  };

  useEffect(() => { if (broadcastEnded) callbacks.current.onEnded(); }, [broadcastEnded]);

  useEffect(() => {
    const video = videoRef.current;
    const urls = urlsKey.split('\n').filter(Boolean);
    if (!video || !urls.length || broadcastPaused || refreshingPlayback) return;
    let gone = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let urlIndex = 0;
    let attaching = false;
    const play = () => playRef.current();
    const stopSteady = openNativeLiveSteady(video);

    const dropSession = () => {
      const session = sessionRef.current;
      sessionRef.current = null;
      session?.setStateListener(undefined);
      if (session) void session.stop();
      if (video.srcObject) video.srcObject = null;
    };

    const retryHls = () => {
      if (gone || retry) return;
      retry = setTimeout(() => {
        retry = undefined;
        if (gone) return;
        urlIndex = (urlIndex + 1) % urls.length;
        void startHls();
      }, RETRY_MS);
    };
    const startHls = async () => {
      if (gone || attaching) return;
      attaching = true;
      hlsRef.current?.destroy();
      hlsRef.current = null;
      const url = urls[urlIndex];
      try {
        if (playsNativeHls(video, url)) { video.src = url; play(); return; }
        const warm = await takeWarmLiveHls(url);
        const HlsCtor = warm?.Hls ?? (await import('hls.js')).default;
        if (gone) { warm?.hls.destroy(); return; }
        if (!HlsCtor.isSupported()) { video.src = url; play(); return; }
        const hls = warm?.hls ?? new HlsCtor(startOnKeyframe(HlsCtor, { ...LIVE_HLS_CONFIG, ...(isBigEventPlayback(url) ? BIG_EVENT_HLS_CONFIG : {}) }));
        hlsRef.current = hls;
        hls.on(HlsCtor.Events.MEDIA_ATTACHED, play);
        hls.on(HlsCtor.Events.ERROR, (_event, data) => {
          if (!data.fatal || gone) return;
          if (data.type === HlsCtor.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError();
          else retryHls();
        });
        if (!warm) hls.loadSource(url);
        hls.attachMedia(video);
      } catch {
        retryHls();
      } finally {
        attaching = false;
      }
    };

    const source = liveSourceFromHlsUrl(urls[0]);
    const selfHosted = source?.provider === 'mediamtx';
    const show = (session: WhepSubscription) => {
      sessionRef.current = session;
      video.srcObject = session.stream;
      session.setStateListener((state) => {
        if (state !== 'failed' || gone || sessionRef.current !== session) return;
        dropSession();
        void startHls();
      });
      play();
    };
    const pictureWithin = async (ms: number) => {
      for (const until = Date.now() + ms; !gone && Date.now() < until;) {
        if (hasRealPicture(video)) return true;
        await new Promise((done) => setTimeout(done, 100));
      }
      return false;
    };
    const tryWhep = async (route: WhepRoute): Promise<boolean> => {
      if (!source) return false;
      const stop = new AbortController();
      const timer = setTimeout(() => stop.abort(), WHEP_PICTURE_MS);
      try {
        const iceServers = route === 'relay' ? await fetchTurnServers() : undefined;
        if (gone || (route === 'relay' && !iceServers?.length)) return false;
        const { subscribeToWhep } = await import('@/lib/livepeer/whep');
        const session = await subscribeToWhep({
          playbackId: source.playbackId,
          endpoint: (route === 'relay' ? edgeWhepEndpointFor : whepEndpointFor)(source),
          iceServers,
          signal: stop.signal,
        });
        clearTimeout(timer);
        if (gone) { void session.stop(); return true; }
        show(session);
        if (await pictureWithin(WHEP_PICTURE_MS)) return true;
        if (!gone && sessionRef.current === session) dropSession();
        return false;
      } catch {
        return false;
      } finally {
        clearTimeout(timer);
      }
    };

    const start = async () => {
      const handed = takeLiveSession(source?.playbackId);
      if (handed) { show(handed); return; }
      const mayWhep = source && !isBigEventPlayback(urls[0]) && typeof RTCPeerConnection !== 'undefined' &&
        !preferAndroidHls() && !whepRecentlySilent(source.playbackId);
      const route = mayWhep ? firstWhepRoute(selfHosted) : null;
      if (route && await tryWhep(route)) return;
      if (route === 'direct' && selfHosted && !gone && await tryWhep('relay')) return;
      if (!gone) await startHls();
    };
    void start();

    const onError = () => { if (!video.srcObject && !hlsRef.current && video.currentSrc) retryHls(); };
    video.addEventListener('error', onError);
    video.addEventListener('ended', onError);
    const stopWatch = watchLiveProgress(video, {
      stallMs: 6000,
      preferVideoFrames: () => !!video.srcObject || hasRealPicture(video),
      watchWhilePaused: true,
      shouldWatch: () => !gone && hasRealPicture(video) && visualActivity.isLivePlaybackAllowed() && navigator.onLine !== false,
      onProgress: () => { clearTimeout(retry); retry = undefined; },
      onStall: (count) => {
        if (video.paused && count === 1) { play(); return; }
        if (video.srcObject) { dropSession(); void startHls(); return; }
        const edge = hlsRef.current?.liveSyncPosition ?? nativeLiveEdge(video);
        if (count === 1 && edge != null && Number.isFinite(edge) && edge > video.currentTime + 0.25) video.currentTime = edge;
        else void startHls();
      },
    });

    return () => {
      gone = true;
      clearTimeout(retry);
      stopWatch();
      stopSteady();
      video.removeEventListener('error', onError);
      video.removeEventListener('ended', onError);
      hlsRef.current?.destroy();
      hlsRef.current = null;
      if (keepSession.current) sessionRef.current = null;
      else dropSession();
      video.srcObject = null;
      video.removeAttribute('src');
      video.load();
    };
  }, [urlsKey, broadcastPaused, refreshingPlayback, videoRef]);

  useEffect(() => { if (allowed && videoRef.current?.paused) playRef.current(); }, [allowed, videoRef]);

  useEffect(() => onReturnToTab(() => {
    const video = videoRef.current;
    if (!video) return;
    catchUpToLiveEdge(video, hlsRef.current);
    if (video.paused) playRef.current();
  }), [videoRef]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onPicture = () => {
      if (!hasRealPicture(video)) return;
      const next = video.videoWidth / video.videoHeight;
      setHasPicture(true);
      setRatio(next);
      if (streamId) rememberLiveAspect(streamId, next);
    };
    const onPlaying = () => { setWaiting(false); onPicture(); };
    const onWaiting = () => setWaiting(true);
    const onCanPlay = () => { if (video.paused) playRef.current(); };
    video.addEventListener('playing', onPlaying);
    video.addEventListener('waiting', onWaiting);
    video.addEventListener('canplay', onCanPlay);
    video.addEventListener('loadedmetadata', onPicture);
    video.addEventListener('resize', onPicture);
    return () => {
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('waiting', onWaiting);
      video.removeEventListener('canplay', onCanPlay);
      video.removeEventListener('loadedmetadata', onPicture);
      video.removeEventListener('resize', onPicture);
    };
  }, [streamId, videoRef]);

  const handBack = () => {
    const video = videoRef.current;
    const id = liveSourceFromHlsUrl(urlsKey.split('\n')[0])?.playbackId;
    if (!video || !id) return;
    if (!sessionRef.current) { leaveLastFrame(id, video); return; }
    keepSession.current = true;
    stashLiveSession(id, sessionRef.current, video);
  };

  return { hasPicture, waiting, paused: broadcastPaused, ratio, handBack };
}
