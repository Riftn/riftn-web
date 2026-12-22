/**
 * The drawing file behind every tip gift (/public/gift-show/engine.js), loaded
 * once, the first time something needs to draw one. The app plays the same file.
 */
import { useEffect, useState } from 'react';

/** Bump when public/gift-show/engine.js changes, so nobody plays a stale copy. */
export const GIFT_SHOW_ENGINE = '/gift-show/engine.js?v=3';

export interface GiftDrawOptions {
  name?: string;
  target?: { x: number; y: number };
  lift?: number;
  /** A small gift plays big in the middle instead of along the foot. */
  stage?: boolean;
  /** For a box inside a bigger picture: nothing is dimmed and the edges fade out. */
  boxed?: boolean;
}

export interface GiftShowEngine {
  GIFT_SECONDS: Record<string, number>;
  loadGiftArt(): Promise<unknown>;
  drawGift(ctx: CanvasRenderingContext2D, key: string, seconds: number, w: number, h: number, opts?: GiftDrawOptions): void;
  playGift(canvas: HTMLCanvasElement, key: string, opts?: GiftDrawOptions): { done: Promise<void>; stop(): void };
}

let engine: Promise<GiftShowEngine | null> | null = null;
let loaded: GiftShowEngine | null = null;

export function loadGiftEngine(): Promise<GiftShowEngine | null> {
  if (!engine) {
    // A full address, so the bundler leaves this file in /public alone.
    const url = new URL(GIFT_SHOW_ENGINE, window.location.origin).href;
    engine = (import(/* @vite-ignore */ url) as Promise<GiftShowEngine>)
      .then((mod) => (loaded = mod))
      // A dropped connection must not cost every later gift its animation.
      .catch(() => (engine = null));
  }
  return engine;
}

/** The engine if it is already here, for a frame that cannot wait. */
export const giftEngine = (): GiftShowEngine | null => loaded;

/** True once gifts can be drawn. Asks for the file on mount. */
export function useGiftEngine(): boolean {
  const [ready, setReady] = useState(() => !!loaded);
  useEffect(() => {
    if (ready) return;
    let cancelled = false;
    void loadGiftEngine().then((mod) => mod?.loadGiftArt()).then(() => { if (!cancelled && loaded) setReady(true); });
    return () => { cancelled = true; };
  }, [ready]);
  return ready;
}
