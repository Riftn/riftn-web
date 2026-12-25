/**
 * The drawing file behind every tip gift (/public/gift-show/engine.js), loaded
 * once, the first time something needs to draw one. The app plays the same file.
 */
import { useEffect, useState } from 'react';

/** Bump when public/gift-show/engine.js changes, so nobody plays a stale copy. */
export const GIFT_SHOW_ENGINE = '/gift-show/engine.js?v=16';

export interface GiftDrawOptions {
  name?: string;
  target?: { x: number; y: number };
  lift?: number;
  /** For a box inside a bigger picture: nothing is dimmed and the edges fade out. */
  boxed?: boolean;
  /** One still picture that fades in and out, instead of the gift playing in full. */
  calm?: boolean;
  /** Called with the first frame that is drawn: the moment the gift's sound starts. */
  onStart?: () => void;
}

export interface GiftShowEngine {
  GIFT_SECONDS: Record<string, number>;
  loadGiftArt(): Promise<unknown>;
  drawGift(ctx: CanvasRenderingContext2D, key: string, seconds: number, w: number, h: number, opts?: GiftDrawOptions): void;
  /** `seconds` is how long this one plays: the gift's own length, or the shorter still picture. */
  playGift(canvas: HTMLCanvasElement, key: string, opts?: GiftDrawOptions): { done: Promise<void>; stop(): void; seconds: number };
  /** Sends a small gift (100 to 900) up from the heart button, beside any already in the air. */
  flySmall(canvas: HTMLCanvasElement, key: string, opts?: { from?: { x: number; y: number } }): { done: Promise<void>; stop(): void; seconds: number };
  /** Sends any gift up from a post's tip button and down into its diamond's place. */
  flyInto(canvas: HTMLCanvasElement, key: string, opts: { target: () => DOMRect | null; light?: boolean; onLand?: () => void }): { done: Promise<void>; stop(): void };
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

/** Fetches the drawing file and its art ahead of the first gift, so that one plays at once. */
export function warmGiftEngine(): void {
  void loadGiftEngine().then((mod) => mod?.loadGiftArt()).catch(() => undefined);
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
