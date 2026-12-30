/**
 * How each page sits beside the Scroller menu on desktop.
 *
 * mini: the menu folds to icons and the page keeps the whole window (chat,
 * reading, a game, an editor). Everything else keeps the full menu.
 * The width is how wide the page's own content may grow: grids and tables use
 * all of it, forms and lists stop where a line is still easy to follow.
 */
export type ScrollerPageLayout = 'mini' | 'full';
export type ScrollerPageWidth = 'full' | 'wide' | 'list' | 'read';

const base = (pathname: string) => pathname.replace(/^\/app(?=\/)/, '').replace(/\/+$/, '') || '/';

const MINI = [/^\/messages$/, /^\/chat$/, /^\/assistant$/, /^\/live-studio$/, /^\/book\/[^/]+\/[^/]+$/];

const WIDTHS: Record<string, ScrollerPageWidth> = {
  // Two columns side by side: money pages and dashboards.
  wallet: 'wide', stake: 'wide', earnings: 'wide', 'fraction-earnings': 'wide', affiliate: 'wide', superpowers: 'wide',
  playcoins: 'wide', stats: 'full', week: 'wide', dao: 'wide', governance: 'wide', moderation: 'wide', ads: 'wide',
  // One list or form.
  buy: 'list', settings: 'wide', friends: 'wide', notifications: 'list', feedback: 'list', planned: 'wide',
  converter: 'list', 'migrate-youtube': 'list', link: 'list', upload: 'list', compare: 'wide', glossary: 'read',
  jobs: 'wide', bounty: 'wide', work: 'full', podcasters: 'wide', gpu: 'wide', botcheck: 'list', meet: 'list', share: 'list', christmasjackpot: 'wide', post: 'full', video: 'full', posts: 'full',
};

export function scrollerPageLayout(pathname: string): ScrollerPageLayout {
  const path = base(pathname);
  return MINI.some(rule => rule.test(path)) ? 'mini' : 'full';
}

export function scrollerPageWidth(pathname: string): ScrollerPageWidth {
  return WIDTHS[base(pathname).split('/')[1]] ?? 'full';
}

/** First part of the address, for page-specific styles. A bare handle is a profile. */
export function scrollerPageKey(pathname: string): string {
  return base(pathname).split('/')[1] || 'home';
}
