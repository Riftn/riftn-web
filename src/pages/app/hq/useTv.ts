import { useCallback, useEffect, useMemo, useState, type RefObject } from 'react';
import type { enter } from './scene';
import type { useSound } from './sound';
import type { TvState } from './tv';

/** The same channels Riftn TV has. The second one is on when the first is not. */
const CHANNELS = ['https://hls.botflix.tv/tv/index.m3u8', 'https://hls.botflix.tv/radioo/index.m3u8'];
const AGAIN_MS = 20000;

/** The television over the door: off until somebody turns it on, and then it stays on. */
export function useTv({ game, sound, words }: { game: RefObject<ReturnType<typeof enter> | null>; sound: ReturnType<typeof useSound>; words: Record<Exclude<TvState, 'on'>, string> }) {
  const [on, setOn] = useState(false), [state, setState] = useState<TvState>('off');
  const { film } = sound;
  useEffect(() => {
    if (!on) { setState('off'); return; }
    const room = game.current; let over = false, stop = () => {}, timer = 0, turn = 0;
    const video = document.createElement('video');
    video.crossOrigin = 'anonymous'; video.playsInline = true; video.preload = 'auto';
    const quiet = film(video);
    const start = () => video.play().catch(() => {
      // No sound without a tap in this browser yet: the picture first, the sound with the next tap.
      if (over) return;
      video.muted = true;
      void video.play().catch(() => undefined);
      const louder = () => { video.muted = false; void video.play().catch(() => undefined); };
      addEventListener('pointerup', louder, { once: true }); addEventListener('keydown', louder, { once: true });
      const before = stop; stop = () => { before(); removeEventListener('pointerup', louder); removeEventListener('keydown', louder); };
    });
    const shown = () => { if (!over) { room?.tv.play(video); setState('on'); } };
    const lost = () => {
      if (over) return;
      stop(); stop = () => {}; clearTimeout(timer);
      turn++;
      // Every channel had its turn: say so on the screen, and look again in a while.
      const round = turn % CHANNELS.length === 0;
      if (round) setState('gone');
      timer = window.setTimeout(() => void tune(), round ? AGAIN_MS : 0);
    };
    const tune = async () => {
      const url = CHANNELS[turn % CHANNELS.length], { default: Hls } = await import('hls.js');
      if (over) return;
      if (Hls.isSupported()) {
        const hls = new Hls({ enableWorker: true, maxBufferLength: 12, maxMaxBufferLength: 20, backBufferLength: 10, liveSyncDurationCount: 3 });
        let healed = 0;
        hls.on(Hls.Events.ERROR, (_, { fatal, type }) => {
          if (!fatal) return;
          if (type === Hls.ErrorTypes.MEDIA_ERROR && healed++ < 3) hls.recoverMediaError(); else lost();
        });
        hls.on(Hls.Events.MANIFEST_PARSED, () => void start());
        hls.loadSource(url); hls.attachMedia(video);
        stop = () => hls.destroy();
      } else { video.src = url; void start(); }
    };
    setState('waiting');
    video.addEventListener('playing', shown);
    video.addEventListener('error', lost);
    void tune().catch(lost);
    // A live picture that stands still for too long is tuned in again.
    let at = -1, still = 0;
    const watch = setInterval(() => {
      still = video.currentTime === at ? still + 1 : 0; at = video.currentTime;
      if (still === 3 && video.paused) void start();
      if (still > 8) { still = 0; lost(); }
    }, 1500);
    return () => {
      over = true; clearInterval(watch); clearTimeout(timer); stop(); quiet();
      video.removeEventListener('playing', shown); video.removeEventListener('error', lost);
      room?.tv.play(null); video.pause(); video.removeAttribute('src'); video.load();
    };
  }, [on, film, game]);
  const { off, waiting, gone } = words;
  useEffect(() => { game.current?.tv.say(state, state === 'off' ? off : state === 'gone' ? gone : waiting); }, [state, off, waiting, gone, game]);
  const toggle = useCallback(() => setOn(now => !now), []), start = useCallback(() => setOn(true), []);
  return useMemo(() => ({ on, toggle, start }), [on, toggle, start]);
}
