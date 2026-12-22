/**
 * The full gift art for the tip alert, painted into the overlay.
 *
 * The art clears the canvas it draws on, so each gift is drawn on a canvas of
 * its own the size of the alert's box and then laid over the picture.
 */
import { giftEngine, loadGiftEngine } from '@/lib/live/gift-engine';
import type { GiftTier } from '@/lib/live/gift-tiers';

/** Fetch the art ahead of the first tip. */
export function preloadGiftArt(): void {
  void loadGiftEngine().then((engine) => engine?.loadGiftArt()).then(() => { artReady = !!giftEngine(); }).catch(() => undefined);
}

let artReady = false;
let surface: HTMLCanvasElement | null = null;

/** How long the gift plays, or 0 while the art is not here yet. */
export const giftArtMs = (tier: GiftTier): number => (artReady ? (giftEngine()?.GIFT_SECONDS[tier.key] ?? 0) * 1000 : 0);

/** Draw the gift `elapsed` ms in. False when there is no art to draw. */
export function paintGiftArt(
  ctx: CanvasRenderingContext2D, tier: GiftTier, name: string | undefined,
  x: number, y: number, w: number, h: number, elapsed: number,
): boolean {
  const engine = artReady ? giftEngine() : null;
  const pw = Math.round(w);
  const ph = Math.round(h);
  if (!engine || pw < 1 || ph < 1) return false;
  if (elapsed >= giftArtMs(tier)) return true;
  surface ??= document.createElement('canvas');
  if (surface.width !== pw || surface.height !== ph) {
    surface.width = pw;
    surface.height = ph;
  }
  const own = surface.getContext('2d');
  if (!own) return false;
  engine.drawGift(own, tier.key, elapsed / 1000, pw, ph, { name, stage: true, boxed: true });
  ctx.globalAlpha = 1;
  ctx.drawImage(surface, x, y, w, h);
  return true;
}
