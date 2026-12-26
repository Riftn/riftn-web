/**
 * Badge colours
 * =============
 * Every milestone badge and every creator/business category has its own
 * colour, so badges read apart at a glance (Requests 9659bb18): a purple
 * 50 videos, a gold 10K followers, a red first live. Same table in the app
 * (libs/badgeColours.ts).
 *
 * A badge face is a glossy gradient of its colour; the glyph on it is white,
 * or ink when the colour is too light for white to read.
 */

export type Rgb = readonly [number, number, number];

/** One colour per milestone step. */
const MILESTONE: Record<string, Rgb> = {
  views_1k: [20, 184, 166], // teal
  views_10k: [59, 130, 246], // blue
  views_100k: [139, 92, 246], // violet
  views_1m: [217, 70, 239], // fuchsia
  videos_10: [148, 163, 184], // silver
  videos_50: [168, 85, 247], // purple
  videos_200: [245, 158, 11], // gold
  followers_100: [14, 165, 233], // sky
  followers_1k: [16, 185, 129], // emerald
  followers_10k: [234, 179, 8], // crown gold
  likes_1k: [244, 63, 94], // rose
  first_live: [239, 68, 68], // red
  live_10h: [6, 182, 212], // cyan
};

/** One colour per account category (and per type when no category is set). */
const CATEGORY: Record<string, Rgb> = {
  artist: [236, 72, 153],
  musician: [168, 85, 247],
  gamer: [34, 197, 94],
  streamer: [239, 68, 68],
  writer: [245, 158, 11],
  podcaster: [139, 92, 246],
  educator: [234, 179, 8],
  athlete: [249, 115, 22],
  photographer: [6, 182, 212],
  video_creator: [59, 130, 246],
  comedian: [250, 204, 21],
  developer: [16, 185, 129],
  public_figure: [245, 158, 11],
  brand: [225, 29, 72],
  shop: [249, 115, 22],
  restaurant: [234, 88, 12],
  cafe: [180, 120, 60],
  agency: [14, 165, 233],
  community: [20, 184, 166],
  media: [99, 102, 241],
  app: [59, 130, 246],
  project: [139, 92, 246],
  nonprofit: [236, 72, 153],
  local_business: [13, 148, 136],
  creator: [99, 102, 241],
  business: [100, 116, 139],
  other: [99, 102, 241],
};

const FALLBACK: Rgb = [99, 102, 241];

export const milestoneColour = (id: string): Rgb => MILESTONE[id] ?? FALLBACK;
export const categoryColour = (id: string): Rgb => CATEGORY[id] ?? FALLBACK;

export const rgb = ([r, g, b]: Rgb, a = 1): string => (a >= 1 ? `rgb(${r} ${g} ${b})` : `rgb(${r} ${g} ${b} / ${a})`);
export const rgbVars = ([r, g, b]: Rgb): string => `${r} ${g} ${b}`;

export const mixRgb = (a: Rgb, b: Rgb, p: number): Rgb =>
  [0, 1, 2].map((i) => Math.round(a[i] * (1 - p) + b[i] * p)) as unknown as Rgb;

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];

function luminance([r, g, b]: Rgb): number {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** The three stops of a badge face, lit from the top left. */
export function faceStops(c: Rgb): [string, string, string] {
  return [rgb(mixRgb(c, WHITE, 0.42)), rgb(c), rgb(mixRgb(c, BLACK, 0.4))];
}

/** White on the face, or ink when the colour is light (yellow, silver). */
export function glyphOn(c: Rgb): string {
  return luminance(c) > 0.45 ? 'rgb(20 16 10)' : 'rgb(255 255 255)';
}

/**
 * A rosette: a circle with soft scalloped edges, for earned badges. `bumps`
 * scallops, `depth` how far each dips in (share of the radius).
 */
export function rosettePath(size: number, bumps = 12, depth = 0.07): string {
  const c = size / 2;
  const R = size / 2;
  const steps = bumps * 12;
  let d = '';
  for (let i = 0; i <= steps; i += 1) {
    const a = (i / steps) * Math.PI * 2 - Math.PI / 2;
    const r = R * (1 - depth * (0.5 - 0.5 * Math.cos(bumps * a)));
    const x = c + r * Math.cos(a);
    const y = c + r * Math.sin(a);
    d += `${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`;
  }
  return `${d}Z`;
}
