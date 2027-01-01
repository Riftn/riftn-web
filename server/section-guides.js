import { chromeLabel } from './public-page-locales.js';

/**
 * The guides each section page points its readers to. The sections hold most
 * of the site's own links, so this is how that weight reaches the guides that
 * answer what people search for. Two or three each, closest topic first.
 */
const PLATFORMS = 'best-decentralized-social-media-platforms';
const ALTERNATIVES = 'top-10-alternative-social-media-apps';
const EXPLAINED = 'what-is-decentralized-social-media';
const PROTOCOL = 'what-is-a-social-media-protocol';
const USER_BUILT = 'first-user-built-social-network';
const USER_OWNED = 'first-user-owned-social-network';
const TOP_50 = 'top-50-decentralized-social-apps';
const STATISTICS = 'decentralized-social-media-statistics';
const LIVE = 'web3-live-streaming-decentralised-twitch-alternative';

export const SECTION_GUIDES = {
  '/explore': [PLATFORMS, ALTERNATIVES, 'social-networks-with-chronological-feeds-2026'],
  '/videos': ['youtube-features-users-want-2026', 'creators-guide-leaving-youtube', ALTERNATIVES],
  '/shorts': ['creators-guide-leaving-tiktok', ALTERNATIVES],
  '/images': ['creators-guide-leaving-instagram', ALTERNATIVES],
  '/stream': [LIVE, 'how-to-stream-on-riftn', 'livestream-revenue-share-what-creators-keep-from-1000'],
  '/live-studio': ['how-to-stream-on-riftn', LIVE],
  '/stages': ['ready-to-debate-your-side-bring-it-to-dehub', LIVE],
  '/communities': ['riftn-vs-discord-and-telegram-for-a-private-community', 'open-source-social-networks-for-community-led-moderation', PLATFORMS],
  '/build': [USER_BUILT, USER_OWNED, TOP_50],
  '/builder': [USER_BUILT, PROTOCOL],
  '/feedback': [USER_BUILT],
  '/agents': [USER_BUILT, PROTOCOL],
  '/assistant': [USER_BUILT, ALTERNATIVES],
  '/governance': [USER_OWNED, USER_BUILT, EXPLAINED],
  '/stake': [USER_OWNED, 'decentralization-spectrum-social-media'],
  '/buy': [USER_OWNED, EXPLAINED],
  '/creators': ['creator-payout-thresholds-compared-2026', 'livestream-revenue-share-what-creators-keep-from-1000', ALTERNATIVES],
  '/creator': ['moving-from-youtube-or-instagram-without-losing-your-audience', ALTERNATIVES],
  '/pricing': ['creator-payout-thresholds-compared-2026', 'how-to-keep-more-creator-revenue-when-a-platform-takes-30'],
  '/affiliate': ['how-monetization-works-on-social-media-apps', ALTERNATIVES],
  '/migrate-youtube': ['moving-from-youtube-or-instagram-without-losing-your-audience', 'creators-guide-leaving-youtube'],
  '/leaderboard': ['what-is-watch-to-earn', TOP_50],
  '/top-100': ['top-100-crypto-projects-2026', TOP_50],
  '/stats': [STATISTICS, TOP_50, PLATFORMS],
  '/moderation': ['open-source-social-networks-for-community-led-moderation', 'bluesky-vs-mastodon-for-feed-control-and-content-ownership'],
  '/feedbuilder': ['social-networks-with-chronological-feeds-2026', PLATFORMS],
  '/jobs': [USER_BUILT],
  '/download': [ALTERNATIVES, USER_BUILT, 'is-riftn-legit'],
  '/apps': [ALTERNATIVES, USER_BUILT],
  '/dehub-app': ['is-riftn-the-same-as-dehub', ALTERNATIVES],
  '/arcade': ['best-free-browser-games-no-download-2026'],
  '/arcade/gods-eye': ['tanrinin-gozu-nedir', USER_BUILT, PLATFORMS],
  '/glossary': [EXPLAINED, PROTOCOL, 'decentralization-spectrum-social-media'],
  '/docs': [EXPLAINED, PROTOCOL, PLATFORMS],
  '/docs/overview': [PROTOCOL, USER_OWNED, PLATFORMS],
  '/docs/dapps': [USER_BUILT, ALTERNATIVES, 'what-is-the-fediverse'],
  '/docs/faq': ['is-riftn-legit', 'is-riftn-the-same-as-dehub', EXPLAINED],
  '/docs/roadmap': [USER_BUILT, PLATFORMS],
  '/docs/team': [USER_BUILT, 'what-is-dehub'],
  '/docs/token/overview': [USER_OWNED, 'what-is-dehub'],
};

const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

/** The guide links for a section page, in the page's language where the guide
 *  is translated, and in English otherwise. */
export function sectionGuidesHtml(route, lang, table) {
  const items = (Object.hasOwn(SECTION_GUIDES, route) ? SECTION_GUIDES[route] : []).flatMap(slug => {
    const path = '/guides/' + slug;
    const guide = table[path];
    if (!guide?.en) return [];
    const local = lang && lang !== 'en' && guide[lang];
    const label = (local && guide[lang].h1) || guide.en.h1 || guide.en.title;
    return ['<li><a href="https://riftn.com' + path + (local ? '?hl=' + lang : '') + '">' + escapeHtml(label) + '</a></li>'];
  });
  if (!items.length) return '';
  return '<nav aria-label="Related guides"><h2>' + escapeHtml(chromeLabel('Related guides', lang)) + '</h2><ul>' + items.join('') + '</ul></nav>';
}
