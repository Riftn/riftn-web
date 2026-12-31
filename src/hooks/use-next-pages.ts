import { useEffect } from 'react';
import { onFirstInteraction } from '@/hooks/use-boot-settled';
import { getLiteMode } from '@/hooks/use-connection-quality';
import { afterFeedRests } from '@/lib/feed-scroll-activity';

/** What the first swipe brings in itself (clips, pictures) goes first. */
const AFTER_SWIPE_MS = 1500;
/** Somebody who only reads the first post may well tap it. */
const UNTOUCHED_MS = 6000;

/**
 * The pages a tap here opens most, got ready one after the other while the
 * page lies still. Opening a profile asked for over a hundred files after the
 * tap, a second and more on a phone far from the server. Each page comes in
 * pieces of at most 40 ms on a slow phone, and never during a swipe.
 */
export function useNextPages(...pages: Array<() => Promise<unknown>>): void {
  useEffect(() => {
    if (getLiteMode()) return;
    const left = [...pages];
    let stop: (() => void) | undefined;
    let gone = false;
    let timer = 0;
    const next = () => {
      const warm = left.shift();
      if (!warm || gone) return;
      stop = afterFeedRests(() => { void warm().catch(() => {}).then(next); });
    };
    const start = (wait: number) => {
      clearTimeout(timer);
      timer = window.setTimeout(() => { off(); next(); }, wait);
    };
    const off = onFirstInteraction(() => start(AFTER_SWIPE_MS));
    if (!timer) start(UNTOUCHED_MS);
    return () => {
      gone = true;
      clearTimeout(timer);
      off();
      stop?.();
    };
    // The pages of a screen are always the same ones.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}
