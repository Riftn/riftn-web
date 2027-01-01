import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { isPhoneWelcome, isWelcomeFocused } from '@/hooks/use-welcome-focus';
import { firstFeedTab } from '@/lib/feed-tabs-code';
import { HomeFeed } from '@/lib/home-feed-code';
import { PhoneWelcomeShelf } from '@/lib/phone-welcome-code';

/**
 * Home's feed, in a file of its own so Messages, Explore, Settings and the
 * other stand-alone pages start without it. One shared handle: whoever warms
 * it (boot, a hover on the Home tab) and whoever draws it meet on the same
 * load, so once it is in hand Home renders like a plain import, with no
 * placeholder frame.
 */
export const HomePage = lazyWithRetry(() => import('@/pages/app/HomePage'));
export async function preloadHomePage() {
  // The phone welcome page mounts its own Moments row above the posts.
  const page = HomePage.preload();
  if (isPhoneWelcome()) {
    // Load the visible Moments row with Home, without mounting a temporary
    // post card and replacing it on a second layout pass.
    const shelf = PhoneWelcomeShelf.preload().catch(() => undefined);
    const ready = await page;
    // Keep the normal Suspense fallback on a slow connection. Sign-in and
    // navigation must stay usable if the row is still downloading.
    let timer: number | undefined;
    await Promise.race([shelf, new Promise<void>(resolve => { timer = window.setTimeout(resolve, 120); })]);
    window.clearTimeout(timer);
    return ready;
  }
  if (isWelcomeFocused()) return page;
  const tab = firstFeedTab(location.pathname);
  if (tab) {
    const [ready] = await Promise.all([page, tab.preload().catch(() => undefined)]);
    // Home's cards follow once the tab is up, for the first tap on Home.
    window.setTimeout(() => { void HomeFeed.preload().catch(() => undefined); }, 3000);
    return ready;
  }
  const [ready] = await Promise.all([page, HomeFeed.preload()]);
  return ready;
}
