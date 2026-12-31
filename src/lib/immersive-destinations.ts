import { matchPath } from 'react-router-dom';

// Parent links are for cold entries. History always wins inside a session.
interface Destination {
  layout: string;
  parent: string;
  paths: string[];
  standalone?: boolean;
}

const destinations: Destination[] = [
  { layout: 'people', parent: '/communities', paths: ['/friends', '/meet'] },
  { layout: 'list', parent: '/app/earnings', paths: ['/week'] },
  { layout: 'table', parent: '/arcade', paths: ['/playcoins'] },
  { layout: 'table', parent: '/profile', paths: ['/earnings'] },
  { layout: 'table', parent: '/app/earnings', paths: ['/fraction-earnings'] },
  { layout: 'channel', parent: '/app', paths: ['/profile'] },
  { layout: 'channel', parent: '/explore', paths: ['/:username'] },
  { layout: 'channel', parent: '/stores', paths: ['/stores/:storeId', '/stores/:storeId/:item'] },
  { layout: 'community', parent: '/app', paths: ['/communities'] },
  { layout: 'editor', parent: '/apps', paths: ['/apps/dev'] },
  { layout: 'editor', parent: '/apps', paths: ['/builder'], standalone: true },
  { layout: 'editor', parent: '/app', paths: ['/upload'] },
  { layout: 'editor', parent: '/app', paths: ['/feedbuilder'], standalone: true },
  { layout: 'editor', parent: '/books', paths: ['/books/new'] },
  { layout: 'editor', parent: '/builder', paths: ['/builder/games'], standalone: true },
  { layout: 'editor', parent: '/profile', paths: ['/creator'], standalone: true },
  { layout: 'editor', parent: '/creator/gallery', paths: ['/creator/remix', '/creator/remake'], standalone: true },
  { layout: 'editor', parent: '/creator', paths: ['/editor', '/creator/flow', '/creator/maboroshi'], standalone: true },
  { layout: 'feature', parent: '/app/files', paths: ['/f/:slug'] },
  { layout: 'feature', parent: '/app', paths: ['/creators', '/dehub-app'], standalone: true },
  { layout: 'feature', parent: '/books', paths: ['/book/:slug'] },
  { layout: 'feature', parent: '/cinema', paths: ['/cinema/:filmType/:filmId'] },
  { layout: 'feature', parent: '/communities', paths: ['/communities/join/:code'] },
  { layout: 'feature', parent: '/friends', paths: ['/lists/join/:token'] },
  { layout: 'feature', parent: '/creator/flow', paths: ['/creator/flow/:id'], standalone: true },
  { layout: 'feature', parent: '/docs', paths: ['/depin'], standalone: true },
  { layout: 'feature', parent: '/events', paths: ['/events/:eventNumber'] },
  { layout: 'feature', parent: '/settings', paths: ['/premium'], standalone: true },
  { layout: 'feature', parent: '/tv', paths: ['/tv-app'] },
  { layout: 'form', parent: '/app/wallet', paths: ['/buy'] },
  { layout: 'form', parent: '/bounty/:jobKey', paths: ['/bounty/:jobKey/edit'] },
  { layout: 'form', parent: '/profile', paths: ['/converter'] },
  { layout: 'form', parent: '/launchpad', paths: ['/launchpad/create'] },
  { layout: 'form', parent: '/premium', paths: ['/premium/checkout'], standalone: true },
  { layout: 'form', parent: '/pricing', paths: ['/pricing/checkout'], standalone: true },
  { layout: 'form', parent: '/settings', paths: ['/delete-account'], standalone: true },
  { layout: 'form', parent: '/stages', paths: ['/live/join/:id'] },
  { layout: 'form', parent: '/tv', paths: ['/link'] },
  { layout: 'form', parent: '/work', paths: ['/work/post'] },
  { layout: 'gallery', parent: '/app', paths: ['/images'] },
  { layout: 'gallery', parent: '/bookmarks', paths: ['/books'] },
  { layout: 'gallery', parent: '/explore', paths: ['/cinema', '/packs'] },
  { layout: 'gallery', parent: '/packs', paths: ['/packs/:slug'] },
  { layout: 'gallery', parent: '/upload', paths: ['/filters'] },
  { layout: 'game', parent: '/app', paths: ['/arcade'] },
  { layout: 'grid', parent: '/app', paths: ['/explore', '/stages', '/videos'] },
  { layout: 'grid', parent: '/creator', paths: ['/creator/gallery', '/creator/learn'], standalone: true },
  { layout: 'grid', parent: '/docs', paths: ['/docs/blog'], standalone: true },
  { layout: 'grid', parent: '/explore', paths: ['/apps', '/stores'] },
  { layout: 'grid', parent: '/post/:postId', paths: ['/post/:postId/duets'] },
  { layout: 'inbox', parent: '/app', paths: ['/messages'] },
  { layout: 'inbox', parent: '/messages', paths: ['/chat'], standalone: true },
  { layout: 'library', parent: '/app', paths: ['/bookmarks'] },
  { layout: 'list', parent: '/app/wallet', paths: ['/superpowers'] },
  { layout: 'list', parent: '/app', paths: ['/jobs', '/build', '/dao', '/work', '/notifications'] },
  { layout: 'list', parent: '/app', paths: ['/docs', '/download'], standalone: true },
  { layout: 'list', parent: '/jobs', paths: ['/jobs/post', '/careers/:slug', '/careers/:slug/:job'] },
  { layout: 'list', parent: '/build', paths: ['/feedback'] },
  { layout: 'list', parent: '/profile', paths: ['/migrate-youtube'] },
  { layout: 'list', parent: '/communities', paths: ['/moderation'] },
  { layout: 'list', parent: '/app', paths: ['/botcheck', '/share'] },
  { layout: 'list', parent: '/app', paths: ['/gpu'] },
  { layout: 'list', parent: '/dao', paths: ['/governance'] },
  { layout: 'list', parent: '/download', paths: ['/apk'], standalone: true },
  { layout: 'list', parent: '/post/:postId', paths: ['/post/:postId/info', '/post/:postId/test'] },
  { layout: 'list', parent: '/settings', paths: ['/connect'], standalone: true },
  { layout: 'list', parent: '/work', paths: ['/work/disputes'] },
  { layout: 'market', parent: '/app/wallet', paths: ['/fractions'] },
  { layout: 'market', parent: '/app', paths: ['/launchpad'] },
  { layout: 'market', parent: '/fractions', paths: ['/nftmarket'] },
  { layout: 'music', parent: '/app', paths: ['/music'] },
  { layout: 'music', parent: '/profile', paths: ['/podcasters'] },
  { layout: 'music', parent: '/music', paths: ['/music/binary-metal'] },
  { layout: 'people', parent: '/assistant', paths: ['/agents'] },
  { layout: 'people', parent: '/fractions', paths: ['/accounts'] },
  { layout: 'people', parent: '/post/:postId', paths: ['/post/:postId/reactions'] },
  { layout: 'player', parent: '/app', paths: ['/post/:postId', '/newpost/:n', '/posts/:postId', '/tv'] },
  { layout: 'player', parent: '/profile', paths: ['/stream'], standalone: true },
  { layout: 'player', parent: '/creator/gallery', paths: ['/creator/gallery/:id'], standalone: true },
  { layout: 'player', parent: '/stages', paths: ['/stage/:id', '/stages/:id'] },
  { layout: 'player', parent: '/videos', paths: ['/video/:tokenId', '/clip/:id'] },
  { layout: 'reader', parent: '/app', paths: ['/guide'], standalone: true },
  { layout: 'reader', parent: '/book/:slug', paths: ['/book/:slug/:no'] },
  { layout: 'reader', parent: '/connect', paths: ['/connect/chatgpt', '/connect/claude'], standalone: true },
  { layout: 'reader', parent: '/docs/blog', paths: ['/guides/best-decentralized-streaming-apps', '/docs/blog/:slug', '/guides/:slug'], standalone: true },
  { layout: 'reader', parent: '/docs', paths: ['/glossary'] },
  { layout: 'reader', parent: '/docs', paths: ['/admin-manual', '/docs/overview', '/docs/dapps', '/docs/games', '/docs/token/overview', '/docs/token/economics', '/docs/token/utility', '/docs/token/where-to-buy', '/docs/token/governance', '/docs/token/stake', '/docs/advertising', '/docs/team', '/docs/security', '/docs/roadmap', '/docs/contact', '/docs/terms', '/docs/terms-of-service', '/docs/privacy', '/docs/guidelines', '/docs/brand-assets', '/docs/featured-in', '/docs/brand-guidelines', '/docs/quickstart', '/docs/developers', '/docs/developers/mini-apps', '/docs/endpoints', '/docs/auth', '/docs/webhooks', '/docs/examples', '/docs/troubleshooting', '/docs/faq', '/docs/donate', '/docs/website', '/docs/app', '/docs/dehub', '/docs/x', '/docs/instagram', '/docs/architecture'], standalone: true },
  { layout: 'reader', parent: '/governance', paths: ['/governance/:proposalId'] },
  { layout: 'reader', parent: '/work', paths: ['/bounty/:jobKey'] },
  { layout: 'reel', parent: '/app', paths: ['/moment/:id', '/shorts'] },
  { layout: 'reel', parent: '/filters', paths: ['/filter/:id'] },
  { layout: 'schedule', parent: '/build', paths: ['/planned'] },
  { layout: 'schedule', parent: '/communities', paths: ['/events'] },
  { layout: 'schedule', parent: '/stages', paths: ['/debates'] },
  { layout: 'settings', parent: '/profile', paths: ['/settings'] },
  { layout: 'stage', parent: '/apps/dev', paths: ['/apps/dev/run'], standalone: true },
  { layout: 'stage', parent: '/apps', paths: ['/apps/:slug'], standalone: true },
  { layout: 'stage', parent: '/arcade', paths: ['/arcade/correspondence-chess', '/arcade/okey', '/arcade/poker', '/arcade/sillycoin', '/arcade/streamwich', '/arcade/santa-dash', '/arcade/gratitude', '/arcade/spend', '/arcade/chestard', '/arcade/splurge', '/arcade/:slug', '/arcade/kings-gambit/online'], standalone: true },
  { layout: 'stage', parent: '/builder', paths: ['/builder/preview/:id'], standalone: true },
  { layout: 'stage', parent: '/stages', paths: ['/square'], standalone: true },
  { layout: 'status', parent: '/app', paths: ['*'], standalone: true },
  { layout: 'status', parent: '/docs/blog', paths: ['/guides/*'], standalone: true },
  { layout: 'status', parent: '/docs', paths: ['/docs/*'], standalone: true },
  { layout: 'table', parent: '/app/earnings', paths: ['/affiliate'] },
  { layout: 'table', parent: '/app/playcoins', paths: ['/arcade/playcoins/:symbol'], standalone: true },
  { layout: 'table', parent: '/app/wallet', paths: ['/stake', '/dex'] },
  { layout: 'table', parent: '/app', paths: ['/stats', '/compare', '/leaderboard'] },
  { layout: 'table', parent: '/bookmarks', paths: ['/files'] },
  { layout: 'table', parent: '/profile', paths: ['/ads'] },
  { layout: 'table', parent: '/dex', paths: ['/dex/:chain/:address', '/top-100'] },
  { layout: 'table', parent: '/fractions', paths: ['/usernames'] },
  { layout: 'table', parent: '/launchpad', paths: ['/launchpad/:mintId'] },
  { layout: 'table', parent: '/premium', paths: ['/pricing'], standalone: true },
  { layout: 'table', parent: '/profile', paths: ['/command-centre'] },
  { layout: 'table', parent: '/work', paths: ['/work/history'] },
  { layout: 'thread', parent: '/app', paths: ['/assistant'] },
  { layout: 'thread', parent: '/communities', paths: ['/communities/:slug'] },
  { layout: 'thread', parent: '/posts/:postId/b', paths: ['/posts/:postId/b/:commentId'] },
  { layout: 'thread', parent: '/posts/:postId', paths: ['/posts/:postId/b'] },
  { layout: 'wallet', parent: '/profile', paths: ['/wallet'] },
];

const exact = new Map<string, Destination>();
const dynamic: Array<[string, Destination]> = [];
for (const item of destinations) {
  for (const path of item.paths) {
    if (path.includes(':') || path.includes('*')) dynamic.push([path, item]);
    else exact.set(path, item);
  }
}
// Prefer qualified paths over usernames and fallbacks.
dynamic.sort(([a], [b]) => Number(a.includes('*')) - Number(b.includes('*')) || b.length - a.length);

export function immersivePath(path: string) {
  return path.replace(/^\/app(?=\/|$)/, '').replace(/\/+$/, '') || '/';
}

export function immersiveDestination(pathname: string) {
  const path = immersivePath(pathname);
  if (path === '/' || /^\/(?:auth|oauth|overlay|r)(?:\/|$)/.test(path)
    || ['/pair', '/state-gallery', '/skill.md', '/mobile-preview', '/desktop-logo-preview', '/maintenance'].includes(path)) return null;
  const entry = exact.get(path);
  if (entry) return entry;
  for (const [pattern, target] of dynamic) {
    const match = matchPath(pattern, path);
    if (!match) continue;
    const parent = target.parent.replace(/:(\w+)/g, (_, key: string) => match.params[key] ?? '');
    return { ...target, parent };
  }
  return null;
}
