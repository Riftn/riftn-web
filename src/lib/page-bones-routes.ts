/**
 * Route page -> its measured placeholder (src/data/page-bones). Read only by
 * PageBones, so it stays off the boot path. Paths are matched without a
 * leading /app; the first match wins.
 */
const EXACT: Record<string, string> = {
  '/creator/gallery': 'creator-gallery', '/creator': 'creator', '/editor': 'creator', '/creator/learn': 'creator-learn',
  '/connect/chatgpt': 'connect-chatgpt', '/connect/claude': 'connect-claude',
  '/apk': 'download', '/arcade/correspondence-chess': 'correspondence-chess', '/arcade/kings-gambit/online': 'chess-online',
  '/apps/dev': 'apps-dev', '/books/new': 'books-new', '/work/post': 'work-post', '/work/disputes': 'work-disputes',
  '/work/history': 'work-history', '/launchpad/create': 'launchpad', '/link': 'link-tv',
  '/christmasjackpot': 'jackpot', '/music/binary-metal': 'binary-metal',
};
for (const page of ['feedbuilder', 'premium', 'pricing', 'depin', 'raffle', 'connect', 'advertise', 'download', 'stream',
  'dehub-app', 'admin-manual', 'guide', 'compare', 'converter', 'cinema', 'apps', 'dex', 'migrate-youtube', 'tv-app',
  'gpu', 'podcasters', 'files', 'books', 'moderation', 'packs', 'superpowers', 'playcoins', 'week', 'friends', 'earnings',
  'fraction-earnings', 'filters', 'debates', 'nftmarket', 'launchpad']) EXACT[`/${page}`] = page;
for (const game of ['okey', 'sillycoin', 'streamwich', 'gratitude', 'spend', 'chestard', 'splurge']) EXACT[`/arcade/${game}`] = game;

const PATTERNS: [RegExp, string][] = [
  [/^\/creator\/gallery\/[^/]+$/, 'creator-gallery-item'],
  [/^\/arcade\/playcoins\/[^/]+$/, 'playcoin'],
  [/^\/communities\/[^/]+$/, 'community'],
  [/^\/stages?\/[^/]+$/, 'stage'],
  [/^\/book\/[^/]+$/, 'book'],
  [/^\/packs\/[^/]+$/, 'pack'],
  [/^\/events\/[^/]+$/, 'events'],
  [/^\/stores\/[^/]+$/, 'store'],
  [/^\/bounty\/[^/]+$/, 'bounty'],
  [/^\/post\/[^/]+\/info$/, 'post-info'],
  [/^\/post\/[^/]+\/reactions$/, 'post-reactions'],
  [/^\/post\/[^/]+\/duets$/, 'duets'],
  [/^\/[^/]+\/2026wrapup$/, 'wrapup'],
];

export function routeBonesKey(pathname: string): string | null {
  const path = (pathname.replace(/\/+$/, '').replace(/^\/app(?=\/)/, '') || '/').toLowerCase();
  if (Object.prototype.hasOwnProperty.call(EXACT, path)) return EXACT[path];
  return PATTERNS.find(([pattern]) => pattern.test(path))?.[1] ?? null;
}

/** Full-screen games and mini apps paint their own canvas; no page layout stands in for them. */
export function isFullScreenPlay(pathname: string): boolean {
  return /^(?:\/app)?\/(?:square\/?$|(?:arcade|apps(?!\/dev(?:\/|$)))\/.+)/i.test(pathname);
}
