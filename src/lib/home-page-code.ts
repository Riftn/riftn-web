import { lazyWithRetry } from '@/lib/lazy-with-retry';

/**
 * Home's feed, in a file of its own so Messages, Explore, Settings and the
 * other stand-alone pages start without it. One shared handle: whoever warms
 * it (boot, a hover on the Home tab) and whoever draws it meet on the same
 * load, so once it is in hand Home renders like a plain import, with no
 * placeholder frame.
 */
export const HomePage = lazyWithRetry(() => import('@/pages/app/HomePage'));
export const preloadHomePage = () => HomePage.preload();
