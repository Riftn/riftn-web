import { useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';
import { useCardHold } from '@/hooks/use-card-hold';
import { videoPlaybackManager } from '@/lib/video-playback-manager';
import { bindSoundWindow } from '@/lib/sound-window';
import { canWarmMedia, directStreamUrl, forgetDirectStream, resolveStreamUrl } from '@/lib/stream-direct';
import { claimHandoffAudio, getHandoffAudio, isHandoffAudioActive, raiseHandoffAudio, releaseHandoffAudio, setHandoffAudio, subscribeHandoffAudio } from '@/lib/audio-handoff';

export function useImageSoundtrack(url: string | undefined, anchor: RefObject<HTMLElement>, enabled: boolean, postId?: string) {
  const surfaceActive = useContext(CachedPageActiveContext);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  // Per post, not per song: library songs are shared by many posts, and one
  // slot per song left every card but the last one in the feed with a play
  // button that did nothing.
  const key = url ? `soundtrack:${postId ?? ''}:${url}` : '';
  const token = useRef<object | null>(null);
  const [, refresh] = useState(0);
  const owner = useId();
  const wanted = useRef(false);
  const generation = useRef(0);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  useCardHold(playing || loading);

  useLayoutEffect(() => {
    if (!key || !surfaceActive) return;
    token.current = claimHandoffAudio(key, () => anchor.current, postId);
    if (!getHandoffAudio(key, token.current)) {
      const el = new Audio();
      el.loop = true;
      bindSoundWindow(el);
      el.preload = 'none';
      setHandoffAudio(key, token.current, { el, source: null, analyser: null });
    }
    const adopt = () => {
      audioRef.current = getHandoffAudio(key, token.current)?.el ?? null;
      wanted.current = !!audioRef.current && !audioRef.current.paused;
      setPlaying(wanted.current);
      setLoading(false);
      refresh(version => version + 1);
    };
    adopt();
    const unsubscribe = subscribeHandoffAudio(key, adopt);
    return () => {
      unsubscribe();
      if (timeout.current) clearTimeout(timeout.current);
      generation.current++;
      releaseHandoffAudio(key, token.current!);
      token.current = null;
      audioRef.current = null;
    };
  }, [key, anchor, surfaceActive, postId]);

  const pause = useCallback(() => {
    if (!isHandoffAudioActive(key, token.current)) return;
    wanted.current = false;
    generation.current++;
    if (timeout.current) clearTimeout(timeout.current);
    timeout.current = null;
    audioRef.current?.pause();
    setPlaying(false);
    setLoading(false);
    videoPlaybackManager.stop(owner);
  }, [owner, key]);

  const toggle = useCallback(() => {
    if (!enabled || !url || !token.current) return;
    if (!isHandoffAudioActive(key, token.current)) raiseHandoffAudio(key, token.current);
    let audio = audioRef.current;
    if (!audio) {
      audio = new Audio();
      audio.loop = true;
      bindSoundWindow(audio);
      audio.preload = 'none';
      audioRef.current = audio;
      setHandoffAudio(key, token.current, { el: audio, source: null, analyser: null });
      refresh(version => version + 1);
    }
    if (wanted.current || !audio.paused) { pause(); return; }
    const attempt = ++generation.current;
    wanted.current = true;
    setError(false);
    setLoading(true);
    timeout.current = setTimeout(() => { pause(); setError(true); }, 15000);
    videoPlaybackManager.claimAudio(owner);
    videoPlaybackManager.play(owner);
    // Warmed while the post came into view; otherwise attach now.
    // The element belongs to this post + song (its key), so any src it holds
    // is this song, possibly by its resolved direct link.
    if (!audio.getAttribute('src') || audio.error || error) {
      if (audio.error || error) forgetDirectStream(url);
      audio.src = directStreamUrl(url) ?? url;
      audio.load();
    }
    audio.preload = 'auto';
    audio.play().then(() => {
      if (isHandoffAudioActive(key, token.current) && generation.current === attempt && !wanted.current) audio.pause();
    }).catch(() => {
      if (!isHandoffAudioActive(key, token.current) || generation.current !== attempt) return;
      pause();
      setError(true);
    });
  }, [enabled, owner, pause, url, error, key]);

  // Warm up as the post scrolls near: learn the song's direct link and its
  // length while it is close, then buffer the start of its part once it is
  // mostly on screen, so a tap plays at once. Only posts at the screen get
  // this, so a feed of photos still downloads no music.
  useEffect(() => {
    const target = anchor.current;
    if (!key || !url || !enabled || !surfaceActive || !target || typeof IntersectionObserver === 'undefined' || !canWarmMedia()) return;
    let cancelled = false;
    const warm = (level: 'metadata' | 'auto') => {
      void resolveStreamUrl(url).then(direct => {
        const audio = audioRef.current;
        if (cancelled || !audio || !isHandoffAudioActive(key, token.current) || wanted.current || !audio.paused) return;
        if (!audio.getAttribute('src')) {
          audio.preload = level;
          audio.src = direct;
        } else if (level === 'auto' && audio.preload !== 'auto') {
          audio.preload = 'auto';
        }
      });
    };
    const near = new IntersectionObserver(([entry]) => { if (entry?.isIntersecting) warm('metadata'); }, { rootMargin: '75% 0px' });
    const onScreen = new IntersectionObserver(([entry]) => { if (entry && entry.intersectionRatio >= 0.6) warm('auto'); }, { threshold: [0.6] });
    near.observe(target);
    onScreen.observe(target);
    return () => { cancelled = true; near.disconnect(); onScreen.disconnect(); };
  }, [key, url, enabled, surfaceActive, anchor]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !url || !enabled || !surfaceActive) { pause(); return; }
    const onPlaying = () => {
      if (!isHandoffAudioActive(key, token.current)) return;
      if (!wanted.current) { audio.pause(); return; }
      if (timeout.current) clearTimeout(timeout.current);
      timeout.current = null;
      setPlaying(true);
      setLoading(false);
    };
    const onPause = () => pause();
    const onWaiting = () => {
      if (!wanted.current) return;
      setLoading(true);
      if (!timeout.current) timeout.current = setTimeout(() => { pause(); setError(true); }, 15000);
    };
    const onError = () => {
      forgetDirectStream(url);
      // A warm-up that failed (an expired link) is not the listener's error.
      if (!wanted.current) { audio.removeAttribute('src'); return; }
      pause(); setError(true);
    };
    const onHidden = () => { if (document.hidden) pause(); };
    const onOtherPlay = (event: Event) => {
      const other = event.target;
      if (other instanceof HTMLMediaElement && other !== audio && !other.muted) pause();
    };
    videoPlaybackManager.register(owner, pause, (muted) => { if (muted) pause(); });
    if (!audio.paused && isHandoffAudioActive(key, token.current)) {
      videoPlaybackManager.claimAudio(owner);
      videoPlaybackManager.play(owner);
    }
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('error', onError);
    if (!audio.paused && wanted.current) onPlaying();
    document.addEventListener('visibilitychange', onHidden);
    document.addEventListener('play', onOtherPlay, true);
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) pause();
    });
    if (anchor.current) observer.observe(anchor.current);
    setError(false);
    return () => {
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('error', onError);
      document.removeEventListener('visibilitychange', onHidden);
      document.removeEventListener('play', onOtherPlay, true);
      observer.disconnect();
      videoPlaybackManager.unregister(owner);
    };
  }, [url, enabled, anchor, owner, pause, key, surfaceActive, audioRef.current]);

  return { audioRef, playing, loading, error, toggle };
}
