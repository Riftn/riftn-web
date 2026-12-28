/**
 * Where a badge sits beside a name. One rule for every place that draws one:
 * the site, the share pictures, the wrap up and the video endings.
 *
 * Every badge (animal, gold, blue tick, streamer, pet) shows the same height,
 * 1.27 capitals of the name, and its last visible row rests on the name's
 * baseline. Nothing else may pick a size or an offset of its own.
 *
 * Keep aligned with BADGE_CAP_SCALE in the mobile app (libs/misc.ts).
 */
export const BADGE_CAP_SCALE = 1.27;
/** Manrope's capitals, in em, for drawing without a browser to ask. */
export const MANROPE_CAP = 0.72;
/** Air between a name and its badge, and between two badges, in em. */
export const BADGE_GAP = 0.26;
export const BADGE_BETWEEN = 0.2;

export interface BadgeShape {
  /** Side of the square the artwork is drawn on. */
  canvas: number;
  /** Visible artwork on that square: left, top, right, bottom. */
  bounds: readonly number[];
  /** First and last row that count for the height; the whole artwork when absent. */
  ink?: readonly number[] | null;
}

/** The artwork's square for a badge whose visible left edge is `x` and whose name stands on `baseline`. */
export function placeNameBadge(shape: BadgeShape, capHeight: number, x: number, baseline: number) {
  const [left, top, right, bottom] = shape.bounds;
  const [inkTop, inkBottom] = shape.ink ?? [top, bottom];
  const scale = (capHeight * BADGE_CAP_SCALE) / (inkBottom - inkTop);
  return {
    x: x - left * scale,
    y: baseline - inkBottom * scale,
    size: shape.canvas * scale,
    /** Visible width: the next badge starts after this. */
    width: (right - left) * scale,
  };
}

/** The blue tick: art and edges, for places that draw it without React. */
export const PREMIUM_TICK_PATHS = {
  seal: 'M8.32 3.11A3.9 3.9 0 0 1 15.68 3.11A3.9 3.9 0 0 1 20.89 8.32A3.9 3.9 0 0 1 20.89 15.68A3.9 3.9 0 0 1 15.68 20.89A3.9 3.9 0 0 1 8.32 20.89A3.9 3.9 0 0 1 3.11 15.68A3.9 3.9 0 0 1 3.11 8.32A3.9 3.9 0 0 1 8.32 3.11Z',
  check: 'M7.5 12.4L10.7 15.6L16.7 8.9',
} as const;
export const PREMIUM_TICK_SHAPE: BadgeShape = { canvas: 24, bounds: [0.5, 0.5, 23.5, 23.5] };
export const PREMIUM_TICK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24" fill="none"><path d="${PREMIUM_TICK_PATHS.seal}" fill="#1d6ff0"/><path d="${PREMIUM_TICK_PATHS.check}" stroke="#fffffe" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/** The crown, the other mark a paying member can wear. Drawn in the colour of the name it stands by. */
export const PREMIUM_CROWN_PATHS = {
  line: 'M4 8L10 14L16 4L22 14L28 8V23H10Q4 23 4 17Z',
  base: 'M5 27H23Q28 27 28 29H10Q5 29 5 27Z',
  width: 2.6,
} as const;
export const PREMIUM_CROWN_SHAPE: BadgeShape = { canvas: 32, bounds: [2.6, 2.4, 29.4, 29.2] };
const PREMIUM_CROWN_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 32 32" fill="none"><path d="${PREMIUM_CROWN_PATHS.line}" stroke="#fffffe" stroke-width="${PREMIUM_CROWN_PATHS.width}" stroke-linejoin="round"/><path d="${PREMIUM_CROWN_PATHS.base}" fill="#fffffe"/></svg>`;

/** The same height for the page: `cap` is the capitals of the name's own font, `em` stands in on old browsers. */
export const nameBadgeHeight = (scale = 1) =>
  typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('height', '1cap')
    ? `${BADGE_CAP_SCALE * scale}cap` : `${0.93 * scale}em`;

/** A tap area around a badge that leaves the row's height and the badge's line alone. */
export const BADGE_TAP_AREA = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  minWidth: 24, minHeight: 24, marginBlock: -2, marginInline: -2, alignSelf: 'center',
} as const;
/** Centred on the name, a line as tall as the name's own puts the badge on its baseline. */
export const BADGE_TAP_LINE = { lineHeight: '20px', whiteSpace: 'nowrap' } as const;
/** The tick as a picture, wherever a badge is passed around as an address. */
export const PREMIUM_TICK_URL = `data:image/svg+xml,${encodeURIComponent(PREMIUM_TICK_SVG)}`;
/** White, for dark pictures and videos. Pages and canvases draw it in the name's colour instead. */
export const PREMIUM_CROWN_URL = `data:image/svg+xml,${encodeURIComponent(PREMIUM_CROWN_SVG)}`;
/** Which mark a paying member wears. */
export type PremiumLook = 'tick' | 'crown';
export const premiumMarkUrl = (look: PremiumLook) => (look === 'crown' ? PREMIUM_CROWN_URL : PREMIUM_TICK_URL);
