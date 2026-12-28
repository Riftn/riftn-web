import { useInlineBadgeFont } from '@/hooks/use-inline-badge-font';
import { badgeStill } from '@/lib/badge-still';
import { PremiumCrown } from '@/components/premium/PremiumArt';
import { BADGE_CAP_SCALE, PREMIUM_CROWN_URL, nameBadgeHeight, placeNameBadge } from '@/lib/name-badge-layout';

/** NameBadge as a plain picture, for rows and pages where the whole thing is one button: same size, same line. */
export function NameBadgeStill({ src }: { src?: string | null }) {
  const ref = useInlineBadgeFont();
  const still = badgeStill(src);
  if (!still) return null;
  const spot = placeNameBadge(still.shape, 1, 0, 0);
  const caps = (value: number) => nameBadgeHeight(value / BADGE_CAP_SCALE);
  return (
    <span ref={ref} data-name-badge-still
      style={{ position: 'relative', display: 'inline-block', flex: 'none', alignSelf: 'baseline', verticalAlign: 'baseline', lineHeight: 0, margin: 0, overflow: 'visible', width: caps(spot.width), height: caps(BADGE_CAP_SCALE) }}>
      {still.src === PREMIUM_CROWN_URL
        // Drawn in the page, so it takes the colour of the name.
        ? <PremiumCrown role="img" aria-hidden={undefined} aria-label={still.name} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
        : <img src={still.src} srcSet={still.srcSet} alt={still.name} draggable={false}
          style={{ position: 'absolute', maxWidth: 'none', left: caps(spot.x), top: caps(BADGE_CAP_SCALE + spot.y), width: caps(spot.size), height: caps(spot.size) }} />}
    </span>
  );
}
