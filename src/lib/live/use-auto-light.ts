import { useEffect, useRef, useState } from 'react';
import { onWeakConnection, stallCounter } from './light-copy';

/** No picture after this long: the link is too slow for the full stream. */
const SLOW_START_MS = 4_000;
/** The next lives opened within this long ask for the light copy right away. */
const SLOW_LINK_MS = 10 * 60_000;
let slowStartAt = -Infinity;

/** Only count distinct interruptions. A settling seek can emit a second wait. */
export function qualitySession(now = Date.now) {
  const stalls = stallCounter(now);
  let last = -Infinity;
  let stable = 0;
  let triedSource = false;
  return {
    stall() {
      stable = 0;
      if (now() - last < 2000) return false;
      last = now();
      return stalls.note();
    },
    sample(playing: boolean) {
      stable = playing ? stable + 1 : 0;
      return !triedSource && stable >= 18 && stable % 18 === 0;
    },
    upgraded() {
      triedSource = true;
      stalls.reset();
    },
  };
}

/**
 * Keep the original playing during the readiness check. Allow one upgrade
 * after 90 seconds of uninterrupted playback to avoid quality oscillation.
 * `waiting` is true while the viewer wants this live and has no picture yet.
 */
export function useAutoLight(url: string | null | undefined, onLight: boolean, playing: () => boolean, waiting: () => boolean) {
  const [requested, setRequested] = useState<string | null>(null);
  const session = useRef(qualitySession());
  const isPlaying = useRef(playing);
  isPlaying.current = playing;
  const isWaiting = useRef(waiting);
  isWaiting.current = waiting;

  useEffect(() => {
    session.current = qualitySession();
    setRequested(null);
    if (!url) return;
    if (Date.now() - slowStartAt < SLOW_LINK_MS) setRequested(url);
    let cancelled = false;
    void Promise.resolve(onWeakConnection()).then((weak) => {
      if (weak && !cancelled) setRequested(url);
    });
    return () => { cancelled = true; };
  }, [url]);

  // A live that never gets going has no stalls to count.
  useEffect(() => {
    if (!url) return;
    let waited = 0;
    const timer = setInterval(() => {
      if (isPlaying.current()) return clearInterval(timer);
      waited = isWaiting.current() ? waited + 1000 : 0;
      if (waited < SLOW_START_MS) return;
      clearInterval(timer);
      slowStartAt = Date.now();
      setRequested(url);
    }, 1000);
    return () => clearInterval(timer);
  }, [url]);

  useEffect(() => {
    if (!url || !onLight || requested !== url) return;
    let cancelled = false;
    let checking = false;
    const timer = setInterval(async () => {
      if (checking || !session.current.sample(isPlaying.current())) return;
      checking = true;
      const weak = await onWeakConnection();
      if (!cancelled && !weak && isPlaying.current()) {
        session.current.upgraded();
        slowStartAt = -Infinity;
        setRequested(null);
      }
      checking = false;
    }, 5000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [url, onLight, requested]);

  return {
    wanted: !!url && requested === url,
    stall: () => {
      if (url && session.current.stall() && !onLight) setRequested(url);
    },
  };
}
