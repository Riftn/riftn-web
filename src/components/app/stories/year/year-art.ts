import type { YearSlide } from './year';

/** The moving pictures behind a year. Drawn for it, so every year looks right whatever its owner posted. */
export type YearArt = 'silk' | 'glass' | 'eclipse' | 'blocks' | 'rings' | 'stage' | 'peaks' | 'dots' | 'streaks' | 'spot' | 'grid' | 'lights' | 'chrome';

export const artStill = (art: YearArt) => `/year/${art}.jpg`;
export const artLoop = (art: YearArt) => `/year/${art}.mp4`;

/** The one that fills a page. Pages without one are built around a face or a chart. */
export const PAGE_ART: Partial<Record<YearSlide['type'], YearArt>> = {
  clock: 'eclipse', streak: 'blocks', stayed: 'rings', hosted: 'stage', reach: 'peaks', friends: 'dots',
  post: 'glass', builds: 'streaks', badge: 'spot', games: 'grid', tips: 'lights', kind: 'chrome',
};
/** The one that shows only through a page's digits or bars. */
export const CUT_ART: Partial<Record<YearSlide['type'], YearArt>> = { cover: 'silk', card: 'silk', hours: 'silk', likers: 'silk' };

let warmed = false;
/** The stills are small. Having them all means no page ever opens on black. */
export function warmYearArt() {
  if (warmed) return;
  warmed = true;
  for (const art of new Set([...Object.values(CUT_ART), ...Object.values(PAGE_ART)])) new Image().src = artStill(art);
}
