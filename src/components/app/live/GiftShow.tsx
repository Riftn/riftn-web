/**
 * The animation a tip gift plays over a live: a heart that bursts, a box of
 * chocolates, a marching shield wall, a trophy with fireworks.
 *
 * Every gift has its own. The small ones stay in the bottom third of the
 * picture and the four biggest take the whole screen. They are drawn on one
 * canvas by /gift-show/engine.js, the same file the app plays, so a gift looks
 * the same everywhere. The file is fetched the first time a gift lands, never
 * with the page.
 *
 * One plays at a time, in the order they arrive. Nothing here takes a tap, and
 * anyone who asked for less motion gets the tip card alone.
 */
import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';
import type { GiftCelebration } from '@/components/app/live/GiftAnimationOverlay';

/** Bump when public/gift-show/engine.js changes, so nobody plays a stale copy. */
export const GIFT_SHOW_ENGINE = '/gift-show/engine.js?v=1';
/** The most gifts waiting their turn. Older ones give way in a flood. */
const MAX_WAITING = 3;

interface GiftShowOptions { name?: string; target?: { x: number; y: number }; lift?: number }
interface GiftShowEngine {
  GIFT_SECONDS: Record<string, number>;
  playGift(canvas: HTMLCanvasElement, key: string, opts?: GiftShowOptions): { done: Promise<void>; stop(): void };
}

let engine: Promise<GiftShowEngine | null> | null = null;
function loadEngine(): Promise<GiftShowEngine | null> {
  if (!engine) {
    // A full address, so the bundler leaves this file in /public alone.
    const url = new URL(GIFT_SHOW_ENGINE, window.location.origin).href;
    engine = (import(/* @vite-ignore */ url) as Promise<GiftShowEngine>).catch(() => null);
  }
  return engine;
}

/** The middle of the streamer's picture inside `canvas`, when it is on screen. */
function streamerPoint(canvas: HTMLElement): { x: number; y: number } | undefined {
  const base = canvas.getBoundingClientRect();
  const scope = canvas.closest('[data-live-frame], [data-live-card]') ?? canvas.parentElement;
  for (const el of Array.from(scope?.querySelectorAll<HTMLElement>('[data-live-streamer]') ?? [])) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const row = r.width > 96;
    return { x: (row ? r.left + 20 : r.left + r.width / 2) - base.left, y: r.top + r.height / 2 - base.top };
  }
  return undefined;
}

export function GiftShow({ items, lift = 0, className }: {
  items: GiftCelebration[];
  /** px to raise the small gifts, clear of whatever sits at the foot of the player. */
  lift?: number;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const seen = useRef(new Set<string>());
  const waiting = useRef<{ key: string; name?: string }[]>([]);
  const playing = useRef<{ stop(): void } | null>(null);
  const alive = useRef(true);
  const liftRef = useRef(lift);
  liftRef.current = lift;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      waiting.current = [];
      playing.current?.stop();
      playing.current = null;
    };
  }, []);

  useEffect(() => {
    const fresh = items.filter(item => !seen.current.has(item.id));
    if (!fresh.length) return;
    for (const item of fresh) seen.current.add(item.id);
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    for (const item of fresh) waiting.current.push({ key: item.tier.key, name: item.username });
    if (waiting.current.length > MAX_WAITING) waiting.current.splice(0, waiting.current.length - MAX_WAITING);

    const next = () => {
      if (!alive.current || playing.current) return;
      const job = waiting.current.shift();
      const el = canvas.current;
      if (!job || !el) return;
      // Held from here, so a second gift landing while the file loads waits its turn.
      const slot = { stop() {} };
      playing.current = slot;
      void loadEngine().then(mod => {
        if (!alive.current || playing.current !== slot) return;
        if (!mod || !mod.GIFT_SECONDS[job.key]) { playing.current = null; return next(); }
        const run = mod.playGift(el, job.key, { name: job.name, target: streamerPoint(el), lift: liftRef.current });
        slot.stop = run.stop;
        void run.done.then(() => {
          if (playing.current === slot) playing.current = null;
          next();
        });
      });
    };
    next();
  }, [items]);

  return <canvas ref={canvas} aria-hidden data-live-gift-show className={cn('pointer-events-none absolute inset-0 z-30 h-full w-full', className)} />;
}

export default GiftShow;
