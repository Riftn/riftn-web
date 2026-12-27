import { lazyWithRetry } from '@/lib/lazy-with-retry';

/**
 * Home's tabs with an address of their own. A visit that starts on one of them
 * waits for its code instead of Home's cards (preloadHomePage), so the tab is
 * part of the first drawing and not a second one after an empty frame.
 */
export const VideosFeed = lazyWithRetry(() => import('@/components/app/feeds/VideosFeed').then((m) => ({ default: m.VideosFeed })));
export const ImagesFeed = lazyWithRetry(() => import('@/components/app/feeds/ImagesFeed').then((m) => ({ default: m.ImagesFeed })));
export const ShortsFeed = lazyWithRetry(() => import('@/components/app/feeds/ShortsFeed').then((m) => ({ default: m.ShortsFeed })));

/** The tab a visit starts on, or undefined on Home. Immersive opens its player on /shorts, not the tab. */
export function firstFeedTab(pathname: string) {
  const name = pathname.replace(/\/$/, '');
  if (name === '/shorts') return document.documentElement.dataset.theme === 'immersive' ? undefined : ShortsFeed;
  return { '/videos': VideosFeed, '/images': ImagesFeed }[name];
}
