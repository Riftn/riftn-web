/**
 * The pages whose loading placeholder is measured (scripts/page-bones.mjs):
 * placeholder key -> the path that opens it. Keys of cached pages match
 * PersistentPageCache; keys of route pages match src/lib/page-bones-routes.ts.
 */
export const CACHED = {
  explore: '/explore', assistant: '/assistant', leaderboard: '/leaderboard', settings: '/settings',
  'command-centre': '/command-centre', wallet: '/app/wallet', music: '/music', stages: '/stages', tv: '/tv',
  buy: '/buy', agents: '/agents', features: '/build', governance: '/governance', dao: '/dao', careers: '/jobs',
  glossary: '/glossary', stats: '/stats', 'live-studio': '/live-studio', planned: '/planned', feedback: '/feedback',
  stake: '/stake', 'top-100': '/top-100', communities: '/communities', events: '/events',
  stores: '/stores', fractions: '/fractions', usernames: '/usernames', accounts: '/accounts', work: '/work',
  affiliate: '/affiliate', ads: '/ads', arcade: '/arcade',
};

export const ROUTES = {
  'creator-gallery': '/creator/gallery', 'creator-gallery-item': '/creator/gallery/52b914dc-1747-4411-ac79-e4cb179355a9',
  creator: '/creator', 'creator-learn': '/creator/learn',
  feedbuilder: '/feedbuilder', premium: '/premium', pricing: '/pricing',
  depin: '/depin', connect: '/connect', 'connect-chatgpt': '/connect/chatgpt',
  'connect-claude': '/connect/claude', advertise: '/advertise', download: '/download', stream: '/stream',
  'dehub-app': '/dehub-app', 'admin-manual': '/admin-manual', 'correspondence-chess': '/arcade/correspondence-chess',
  okey: '/arcade/okey', poker: '/arcade/poker', sillycoin: '/arcade/sillycoin', streamwich: '/arcade/streamwich',
  playcoin: '/arcade/playcoins/NOOM', gratitude: '/arcade/gratitude', spend: '/arcade/spend',
  chestard: '/arcade/chestard', splurge: '/arcade/splurge', 'chess-online': '/arcade/kings-gambit/online',
  guide: '/guide', compare: '/compare', community: '/communities/dehub-debates', converter: '/converter',
  cinema: '/cinema', apps: '/apps', 'apps-dev': '/apps/dev', dex: '/dex', 'migrate-youtube': '/migrate-youtube',
  'tv-app': '/tv-app', gpu: '/gpu', podcasters: '/podcasters', files: '/app/files', books: '/books', 'books-new': '/books/new',
  book: '/book/pride-and-prejudice', moderation: '/moderation', packs: '/packs', pack: '/packs/riftn-reactions',
  superpowers: '/superpowers', playcoins: '/app/playcoins', week: '/app/week', friends: '/app/friends',
  earnings: '/app/earnings', 'fraction-earnings': '/app/fraction-earnings',
  store: '/stores/9d16ede8-d57c-4df1-9d5c-0441faff7ab8', 'work-post': '/work/post', 'work-disputes': '/work/disputes',
  'work-history': '/work/history', bounty: '/bounty/29', filters: '/filters', debates: '/debates',
  nftmarket: '/nftmarket', 'post-info': '/post/8092/info', 'post-reactions': '/post/8092/reactions',
  duets: '/post/8092/duets', launchpad: '/launchpad', 'link-tv': '/link',
  jackpot: '/christmasjackpot', 'binary-metal': '/music/binary-metal', wrapup: '/maldoteth/2026wrapup',
};

/**
 * Pages that are a different page once signed in, or that send a visitor
 * away: measured with an account, under "<key>@in".
 */
export const SIGNED_IN = [
  'stake', 'ads', 'correspondence-chess', 'streamwich', 'sillycoin', 'books-new', 'packs', 'playcoins',
  'friends', 'work-history', 'link-tv', 'settings', 'assistant', 'wallet', 'buy', 'affiliate', 'agents',
  'earnings', 'fraction-earnings', 'files',
];
