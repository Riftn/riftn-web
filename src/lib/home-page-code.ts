import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { isWelcomeFocused } from '@/hooks/use-welcome-focus';
import { HomeFeed } from '@/lib/home-feed-code';

/**
 * Home's feed, in a file of its own so Messages, Explore, Settings and the
 * other stand-alone pages start without it. One shared handle: whoever warms
 * it (boot, a hover on the Home tab) and whoever draws it meet on the same
 * load, so once it is in hand Home renders like a plain import, with no
 * placeholder frame.
 */
export const HomePage = lazyWithRetry(() => import('@/pages/app/HomePage'));
export async function preloadHomePage() {
  // The first desktop welcome screen already renders FeedBodySkeleton.
  // Keep the full feed ready before first paint everywhere it is visible.
  const page = HomePage.preload();
  if (isWelcomeFocused()) return page;
  const [ready] = await Promise.all([page, HomeFeed.preload()]);
  return ready;
}
