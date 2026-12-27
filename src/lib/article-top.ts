/**
 * What a guide's top says and how its cover sits. Shared by the article page
 * and the early copy index.html draws (src/boot/first-article.ts), so the two
 * can't drift apart. Keep it free of imports: that copy runs before the app.
 */

export const formatDate = (dateString: string, locale = 'en-US'): string =>
  new Date(dateString).toLocaleDateString(locale.replace('_', '-'), {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });

/** The guide at the top of the blog. */
export const FRONT_GUIDE = 'open-appeal-binance-recover-876-bnb-pioneer-burn';
/** What its card says, written into the page by the build. */
export interface FrontGuide { title: string; date: string; minutes: number; text: string; cover: string; newest?: { title: string; cover: string } }
/** How wide a card's cover is asked for on the blog: one column on a phone, two on a computer. */
export const CARD_COVER = { widths: [360, 480, 736, 1100], sizes: '(min-width: 1024px) 560px, 100vw' };
/** The docs' first page: the words of its list in English, and how wide the newest article's cover is asked for. */
export const DOCS_HOME = {
  links: ['Get started', 'Start building', 'Token launching soon', 'Riftn app', 'Download app'],
  widths: [480, 736, 1100, 1440],
  sizes: '(min-width: 1024px) 900px, 100vw',
};

export interface ArticleDates {
  slug: string;
  publishedAt: string;
  updatedAt?: string;
}

/** The dates in the byline. */
export function articleDates({ slug, publishedAt, updatedAt }: ArticleDates, language?: string) {
  // Only a rewrite on a later day counts, so a same-day fix doesn't add a second date.
  const revised = updatedAt && Date.parse(updatedAt) - Date.parse(publishedAt) > 86_400_000;
  return {
    displayDate: formatDate(slug === 'dream-big-the-1m-home-crypto-raffle-by-dehub' ? '2022-07-11T12:00:00Z' : publishedAt, language),
    revisedDate: revised ? formatDate(updatedAt!, language) : undefined,
  };
}

// Every blog banner sits in the same 1200x630 frame as our share cards, so
// cards, related posts and the post hero all line up. Banners close to that
// shape fill the frame; very wide or very tall ones are shown whole over a
// blurred copy of themselves so their text is never cropped off.
const FRAME_RATIO = 40 / 21;
const FILL_TOLERANCE = 0.2;

/** The 3:1 artwork whose crop keeps the full wordmark and prism split. */
export const PRISM_BANNER = '/media/riftn-fansite-prism-banner.png';

export const fillsFrame = (width: number, height: number): boolean =>
  Math.abs(width / height / FRAME_RATIO - 1) <= FILL_TOLERANCE;
