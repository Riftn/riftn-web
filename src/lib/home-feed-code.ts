import { lazyWithRetry } from '@/lib/lazy-with-retry';

// The visible Home page and its preloader must share one resolved component.
export const HomeFeed = lazyWithRetry(() =>
  import('@/components/app/feeds/HomeFeed').then(({ HomeFeed }) => ({ default: HomeFeed })),
);
