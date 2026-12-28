import { badgeStill } from './badge-still';
import { BADGE_GAP, PREMIUM_CROWN_PATHS, PREMIUM_CROWN_URL, PREMIUM_TICK_PATHS, PREMIUM_TICK_URL, placeNameBadge, type BadgeShape, type PremiumLook } from './name-badge-layout';

/** A badge ready to be drawn on a canvas; the Premium marks have no picture (`art` is null) and are drawn as shapes. */
export interface CanvasBadge { art: ImageBitmap | null; shape: BadgeShape; look?: PremiumLook }

export async function loadCanvasBadge(url: string | null | undefined, load: (src: string) => Promise<ImageBitmap | null>): Promise<CanvasBadge | null> {
  const still = badgeStill(url);
  if (!still) return null;
  if (still.src === PREMIUM_TICK_URL) return { art: null, shape: still.shape, look: 'tick' };
  if (still.src === PREMIUM_CROWN_URL) return { art: null, shape: still.shape, look: 'crown' };
  const art = await load(still.src);
  return art && { art, shape: still.shape };
}

type Ctx = CanvasRenderingContext2D;
/** The capitals of the font the name was just written in, around the line it was written on. */
function capital(ctx: Ctx) {
  const box = ctx.measureText('H');
  return { height: box.actualBoundingBoxAscent + box.actualBoundingBoxDescent, below: box.actualBoundingBoxDescent };
}
const fontSize = (ctx: Ctx) => Number(/([\d.]+)px/.exec(ctx.font)?.[1]) || 16;

/** What a badge adds to a name in the current font, the air before it included. */
export function canvasBadgeRoom(ctx: Ctx, badge: CanvasBadge | null | undefined): number {
  return badge ? fontSize(ctx) * BADGE_GAP + placeNameBadge(badge.shape, capital(ctx).height, 0, 0).width : 0;
}

/** Draws the badge of a name that was written at `y` in the current font and ends at `end`. */
export function drawCanvasBadge(ctx: Ctx, badge: CanvasBadge | null | undefined, end: number, y: number) {
  if (!badge) return;
  const { height, below } = capital(ctx);
  const spot = placeNameBadge(badge.shape, height, end + fontSize(ctx) * BADGE_GAP, y + below);
  ctx.save();
  if (badge.art) {
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(badge.art, spot.x, spot.y, spot.size, spot.size);
  } else {
    ctx.translate(spot.x, spot.y);
    ctx.scale(spot.size / badge.shape.canvas, spot.size / badge.shape.canvas);
    ctx.lineCap = ctx.lineJoin = 'round';
    if (badge.look === 'crown') {
      // The colour the name was just written in.
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = PREMIUM_CROWN_PATHS.width;
      ctx.stroke(new Path2D(PREMIUM_CROWN_PATHS.line));
      ctx.fill(new Path2D(PREMIUM_CROWN_PATHS.base));
    } else {
      ctx.fillStyle = '#1d6ff0';
      ctx.fill(new Path2D(PREMIUM_TICK_PATHS.seal));
      ctx.strokeStyle = '#fffffe';
      ctx.lineWidth = 2.3;
      ctx.stroke(new Path2D(PREMIUM_TICK_PATHS.check));
    }
  }
  ctx.restore();
}
