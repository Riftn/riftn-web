import { lazyWithRetry } from '@/lib/lazy-with-retry';

/** The whole article, for its own page only: a card in a feed never needs it. */
export const ArticleReader = lazyWithRetry(() => import('./ArticleReader').then((m) => ({ default: m.ArticleReader })));

/** An article's page opens as the article, not as the card from the feed first. A slow file holds it for a second at most. */
export const articleReaderReady = () => Promise.race([
  ArticleReader.preload().catch(() => undefined),
  new Promise((done) => setTimeout(done, 1000)),
]);
