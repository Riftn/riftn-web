/**
 * The full gift art for the tip alert, painted into the overlay.
 *
 * The art clears the canvas it draws on, so each gift is drawn on a canvas of
 * its own and then laid over the picture: one the size of the alert's box for
 * the small flying gifts, one the size of the picture for every other gift,
 * which plays over the whole of it as it does on a viewer's player.
 */
import { giftEngine, loadGiftEngine } from '@/lib/live/gift-engine';
import type { GiftTier } from '@/lib/live/gift-tiers';

/** Fetch the art ahead of the first tip. */
export function preloadGiftArt(): void {
  void loadGiftEngine().then((engine) => engine?.loadGiftArt()).then(() => { artReady = !!giftEngine(); }).catch(() => undefined);
}

let artReady = false;
let boxSurface: HTMLCanvasElement | null = null;
let wholeSurface: HTMLCanvasElement | null = null;
/** The widest the whole-picture art is drawn before it is stretched: a 1080p frame does not pay for 1080p art. */
const WHOLE_ART_WIDTH = 1280;

/** How long the gift plays, or 0 while the art is not here yet. */
export const giftArtMs = (tier: GiftTier): number => (artReady ? (giftEngine()?.GIFT_SECONDS[tier.key] ?? 0) * 1000 : 0);

/**
 * Draw the gift `elapsed` ms in. False when there is no art to draw. `whole`
 * is a gift over the whole picture: the picture under it dims, as on a player.
 */
export function paintGiftArt(
  ctx: CanvasRenderingContext2D, tier: GiftTier, name: string | undefined,
  x: number, y: number, w: number, h: number, elapsed: number, whole = false,
): boolean {
  const engine = artReady ? giftEngine() : null;
  const shrink = whole ? Math.min(1, WHOLE_ART_WIDTH / Math.max(w, h)) : 1;
  const pw = Math.round(w * shrink);
  const ph = Math.round(h * shrink);
  if (!engine || pw < 1 || ph < 1) return false;
  if (elapsed >= giftArtMs(tier)) return true;
  const surface = whole ? (wholeSurface ??= document.createElement('canvas')) : (boxSurface ??= document.createElement('canvas'));
  if (surface.width !== pw || surface.height !== ph) {
    surface.width = pw;
    surface.height = ph;
  }
  const own = surface.getContext('2d');
  if (!own) return false;
  engine.drawGift(own, tier.key, elapsed / 1000, pw, ph, { name, boxed: !whole });
  ctx.globalAlpha = 1;
  ctx.drawImage(surface, x, y, w, h);
  return true;
}
