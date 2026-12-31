import { badgeHoverArt } from './badge-hover-art';
import { badgeInk } from './badge-poster-bounds';
import { badgeSmallSrcSet } from './badge-small-art';
import { PREMIUM_CROWN_SHAPE, PREMIUM_CROWN_URL, PREMIUM_TICK_SHAPE, PREMIUM_TICK_URL, type BadgeShape } from './name-badge-layout';
import { BADGE_ORDER, badgeImage, riftnGoldBadge } from './staking-badges';

export interface BadgeStill { src: string; srcSet?: string; name: string; shape: BadgeShape }

const known = new Map<string, BadgeStill>();

/** The still drawn beside a name for a badge address, with the edges it is placed by. */
export function badgeStill(url: string | null | undefined): BadgeStill | null {
  if (!url) return null;
  if (!known.size) {
    known.set(PREMIUM_TICK_URL, { src: PREMIUM_TICK_URL, name: 'Premium', shape: PREMIUM_TICK_SHAPE });
    known.set(PREMIUM_CROWN_URL, { src: PREMIUM_CROWN_URL, name: 'Premium', shape: PREMIUM_CROWN_SHAPE });
    known.set(riftnGoldBadge, { src: riftnGoldBadge, srcSet: badgeSmallSrcSet('Riftn Gold'), name: 'Megalodon', shape: { canvas: 128, bounds: [1, 1, 127, 123], ink: badgeInk['Riftn Gold'] } });
    for (const tier of BADGE_ORDER) {
      const art = badgeHoverArt(tier);
      const image = badgeImage(tier);
      if (!art || !image) continue;
      // Killer Whale keeps its original still, as it does in BadgeIcon.
      const original = tier === 'Killer Whale';
      const { left, top, right, bottom } = art.posterBounds;
      const still: BadgeStill = { src: original ? image : art.poster, srcSet: badgeSmallSrcSet(tier), name: tier,
        shape: { canvas: 128, bounds: original ? [19, 17, 109, 121] : [left, top, right, bottom], ink: badgeInk[tier] } };
      known.set(image, still);
      known.set(art.poster, still);
    }
  }
  return known.get(url) ?? { src: url, name: '', shape: { canvas: 1, bounds: [0, 0, 1, 1] } };
}
