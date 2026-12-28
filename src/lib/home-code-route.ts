/**
 * App pages that open without the Home feed behind them.
 *
 * Home's code (the feed and its video, image and post cards) is about two
 * thirds of what the app layout used to carry, and every one of these pages
 * downloaded and compiled it before drawing itself. They now start without it;
 * it is fetched when the page is idle, or the moment someone heads for Home.
 *
 * Only pages listed here skip it. Anything else (Home, a post, a profile, an
 * address nobody has listed) loads Home's code with the layout as before, so a
 * missing entry costs speed, never a blank feed.
 *
 * index.html reads the same pattern (written in at build, vite.config.ts), so
 * the page shell and the app agree on what to ask for.
 */
export const PAGES_WITHOUT_HOME = [
  'explore', 'notifications', 'messages', 'assistant', 'leaderboard', 'bookmarks', 'settings',
  'command-centre', 'wallet', 'music', 'stages', 'tv', 'agents', 'governance', 'dao', 'jobs',
  'glossary', 'stats', 'live-studio', 'planned', 'feedback', 'stake',
  'top-100', 'communities', 'events', 'stores', 'fractions', 'usernames', 'accounts',
  'work', 'affiliate', 'ads', 'arcade', 'apps', 'books', 'christmasjackpot', 'cinema', 'converter',
  'debates', 'dex', 'earnings', 'files', 'filters', 'friends', 'launchpad', 'moderation', 'nftmarket',
  'compare', 'gpu', 'packs', 'playcoins', 'podcasters', 'superpowers', 'tv-app', 'week',
] as const;

/**
 * Pages outside the app's frame: no menus, no feed around them. They start with
 * their own code alone; the frame and Home come once the page has settled.
 */
export const PAGES_ALONE = [
  'premium', 'pricing', 'advertise', 'download', 'apk', 'guide', 'raffle', 'depin', 'connect', 'feedbuilder', 'creator',
] as const;

export function standsAlone(pathname: string): boolean {
  return new RegExp(`^/(?:${PAGES_ALONE.join('|')})/?$`).test(pathname);
}

/** `/app/messages`, `/messages`, `/app/settings/privacy`, someone's wrap up (it covers the screen); never `/wallet`, which is a member's handle. */
export const PAGES_WITHOUT_HOME_PATTERN =
  `^/(?:app/(?:${PAGES_WITHOUT_HOME.join('|')})|(?:${PAGES_WITHOUT_HOME.filter((page) => page !== 'wallet').join('|')})|build)(?:/|$)|^/(?:${PAGES_ALONE.join('|')})/?$|^/[^/]+/2026wrapup/?$`;

export function opensWithoutHome(pathname: string): boolean {
  return new RegExp(PAGES_WITHOUT_HOME_PATTERN).test(pathname);
}
