import { useEffect, useState } from 'react';

/**
 * How many clips of the sign-in wall play at once, decided by the machine.
 *
 * Eight clips drifting behind the form are nothing to a new laptop and bring
 * an old one down to a few frames a second, email field included. Every tile
 * already shows its still, so the wall starts with no clip playing and lets in
 * a few more for as long as frames keep coming; when they stop, the last few
 * step back out and it stays there.
 */
type Slot = (playing: boolean) => void;

const STEP = 3;
const MOST = 12;
const WINDOW_MS = 250;
/** The sheet's own arrival is not the wall's fault. */
const GRACE_MS = 500;
/** Frames a second that make room for more, and that take some away. */
const SMOOTH = 40;
const ROUGH = 28;
/** Taking a few out will not save this: all of them go. */
const CRAWL = 12;
/** How many good stretches in a row count as calm. */
const CALM = 3;
/** Long enough to let in every clip and see what the last of them cost. */
const WATCH_MS = 12_000;

export interface ClipBudget {
  /** Ask to play; the slot is told now or later, and told again if it changes. */
  want(slot: Slot): () => void;
  setLimit(limit: number): void;
  /** Whether every clip that is allowed to play has taken its place. */
  full(): boolean;
}

export function createClipBudget(): ClipBudget {
  let limit = 0;
  const playing: Slot[] = [];
  const waiting: Slot[] = [];
  const settle = () => {
    while (playing.length > limit) {
      const slot = playing.pop()!;
      waiting.unshift(slot);
      slot(false);
    }
    while (playing.length < limit && waiting.length) {
      const slot = waiting.shift()!;
      playing.push(slot);
      slot(true);
    }
  };
  return {
    want(slot) {
      waiting.push(slot);
      settle();
      return () => {
        for (const list of [playing, waiting]) {
          const at = list.indexOf(slot);
          if (at >= 0) list.splice(at, 1);
        }
        settle();
      };
    },
    setLimit(next) { limit = next; settle(); },
    full: () => playing.length >= limit,
  };
}

/** What one stretch of frames means for the limit. */
export function nextLimit(limit: number, fps: number, cap: number, full: boolean): { limit: number; cap: number } {
  if (fps < ROUGH) {
    if (limit === 0) return { limit, cap };
    const lower = fps < CRAWL ? 0 : Math.max(0, limit - STEP);
    return { limit: lower, cap: lower };
  }
  if (fps >= SMOOTH && full) return { limit: Math.min(cap, limit + STEP), cap };
  return { limit, cap };
}

// What this machine turned out to manage, for the next time the sheet opens.
let knownCap = MOST;

/**
 * Watches the frames while the wall is on screen and moves the limit.
 * Returns true when even the drifting stills are too much for the machine.
 */
export function useClipBudget(budget: ClipBudget, on: boolean): boolean {
  const [tooMuch, setTooMuch] = useState(false);
  useEffect(() => {
    if (!on) { budget.setLimit(0); return; }
    let limit = 0;
    let frames = 0;
    let rough = 0;
    let smooth = 0;
    let stops = 0;
    let began = 0;
    let since = 0;
    let raf = 0;
    const tick = (now: number) => {
      frames += 1;
      const spent = now - since;
      if (spent >= WINDOW_MS) {
        const fps = (frames * 1000) / spent;
        frames = 0;
        since = now;
        rough = fps < ROUGH ? rough + 1 : 0;
        smooth = fps >= SMOOTH ? smooth + 1 : 0;
        // Opening the sheet is the hardest second of its life. A wall that was
        // stopped by that alone gets one more go once things have calmed down.
        if (stops === 1 && smooth === CALM) setTooMuch(false);
        // One bad stretch is a clip starting; two in a row is the machine.
        if (rough !== 1) {
          if (limit === 0 && rough === 3) { stops += 1; setTooMuch(true); }
          const next = nextLimit(limit, fps, knownCap, budget.full());
          knownCap = next.cap;
          if (next.limit !== limit) {
            if (next.limit < limit) rough = 0;
            budget.setLimit(limit = next.limit);
          }
        }
      }
      if (now - began < WATCH_MS) raf = requestAnimationFrame(tick);
    };
    const start = setTimeout(() => {
      began = since = performance.now();
      raf = requestAnimationFrame(tick);
    }, GRACE_MS);
    return () => { clearTimeout(start); cancelAnimationFrame(raf); };
  }, [budget, on]);
  return tooMuch;
}
