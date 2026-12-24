import { useCallback, useEffect, useRef, useState } from 'react';
import { getVideoPreferences } from '@/lib/video-preferences';

/**
 * Midnight, the song of the year. It is written as a circle of 76.8 seconds and the file holds a little
 * more than one round, so any stretch of exactly that length meets itself without a seam, however many
 * silent samples a decoder puts in front.
 */
const SONG = '/year/midnight-1.mp3';
const ROUND = 76.8;
const FROM = 0.5;
const LOUD = 0.7;
const KEY = 'riftn.yearSong';

/** Sent by the phone app when another of its screens covers this page, or stops covering it (`__riftnYearAway`). */
const YEAR_AWAY = 'riftn-year-away';
const away = () => document.hidden || !!(window as { __riftnYearAway?: boolean }).__riftnYearAway;

/** Their own choice for the song; until they make one, whoever keeps videos silent gets silence here too. */
const wanted = () => {
  let kept: string | null = null;
  try { kept = localStorage.getItem(KEY); } catch { /* Nothing kept. */ }
  return kept ? kept === 'on' : getVideoPreferences().mediaMuted !== true;
};

/**
 * Plays the song for as long as `open`, going on from page to page. A browser that wants a tap before
 * it lets anything sound gets one: the first touch or key starts it.
 */
export function useYearSong(open: boolean) {
  const [on, setOn] = useState(wanted);
  const [heard, setHeard] = useState(false);
  const [broken, setBroken] = useState(false);
  const deck = useRef<{ ctx: AudioContext; gain: GainNode } | null>(null);
  /** Where in the round it was silenced, to go on from there. */
  const at = useRef(0);
  const playing = open && on;

  useEffect(() => {
    if (!playing || broken) return;
    const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) return setBroken(true);
    const ctx = new Context();
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(ctx.destination);
    deck.current = { ctx, gain };
    const stop = new AbortController();
    let since: number | null = null;
    const state = () => { if (!stop.signal.aborted) setHeard(ctx.state === 'running'); };
    const wake = (e?: Event) => {
      // The sound button decides for itself.
      if (e?.target instanceof Element && e.target.closest('[data-year-sound]')) return;
      if (!away()) void ctx.resume().catch(() => {});
    };
    const seen = () => void (away() ? ctx.suspend() : ctx.resume()).catch(() => {});
    ctx.addEventListener('statechange', state);
    document.addEventListener('visibilitychange', seen);
    window.addEventListener(YEAR_AWAY, seen);
    for (const type of ['pointerup', 'touchend', 'keydown']) window.addEventListener(type, wake, { capture: true, passive: true, signal: stop.signal });
    state();
    wake();
    void (async () => {
      try {
        const res = await fetch(SONG, { signal: stop.signal });
        if (!res.ok) throw new Error(String(res.status));
        const song = await ctx.decodeAudioData(await res.arrayBuffer());
        if (stop.signal.aborted) return;
        const source = ctx.createBufferSource();
        Object.assign(source, { buffer: song, loop: true, loopStart: FROM, loopEnd: FROM + ROUND });
        source.connect(gain);
        source.start(0, FROM + at.current);
        since = ctx.currentTime;
        gain.gain.setValueAtTime(0, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(LOUD, ctx.currentTime + 1.5);
      } catch {
        if (!stop.signal.aborted) setBroken(true);
      }
    })();
    return () => {
      stop.abort();
      setHeard(false);
      deck.current = null;
      ctx.removeEventListener('statechange', state);
      document.removeEventListener('visibilitychange', seen);
      window.removeEventListener(YEAR_AWAY, seen);
      const now = ctx.currentTime;
      if (since !== null) at.current = (at.current + now - since) % ROUND;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0, now, 0.12);
      window.setTimeout(() => void ctx.close().catch(() => {}), 600);
    };
  }, [playing, broken]);

  const toggle = useCallback(() => {
    // Wanted but still waiting for a tap: this is the tap.
    if (on && deck.current && deck.current.ctx.state !== 'running') return void deck.current.ctx.resume().catch(() => {});
    try { localStorage.setItem(KEY, on ? 'off' : 'on'); } catch { /* Only this visit remembers. */ }
    setOn(!on);
  }, [on]);

  return { heard, broken, toggle };
}
