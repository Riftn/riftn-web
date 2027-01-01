import { guideCompanions, guidesInTopic } from './src/components/blog/guide-companions.js';
import { MEDIA_ORIGIN, onMedia, RIFTN_MEDIA_ORIGIN, SPACES_ORIGIN } from './server/media-origin.js';
import { discoveryLinks, languageLinks, publicArchive } from './server/public-archives.js';
import { sectionGuidesHtml } from './server/section-guides.js';
import planCatalog from './supabase/functions/_shared/ai-plan-offers.json';
import { serveLocaleAsset } from './server/locale-assets.js';
import { renderLocaleBody } from './src/lib/seo/locale-routes.js';
import { serveBroadcastDashboard } from './server/broadcast-dashboard.mjs';
import { jobsDirectoryCopy, localizePublicChrome, localizeStructuredData } from './server/public-page-locales.js';
import { handleWorkReceipt } from './server/work-receipts.ts';
import { handleEditorPresence } from './server/editor-presence.ts';
import { INVITE_EDITION, inviteImageUrl, resolveInviteProfile } from './server/invite-share-card.js';
import { passStyle, backgroundId, withPass } from './src/lib/guestPass.ts';
import { stageShareImageUrl } from './server/stage-share-card.js';
import { entityShareImageUrl } from './server/entity-share-card.js';
import { jobCardFacts } from './server/job-share-card.js';
import { findJob, jobCardUrl, jobPath } from './src/lib/careers-links.ts';
import { yearShareImageUrl } from './server/year-share-card.js';
import { publicThreadAllowed, applyPostShareImage, applyProfileShareImage, postShareImageUrl, profileShareImageUrl } from './server/post-share-card.js';
import { readableSlug, listingPreview, proposalSummary, requestPreview, searchCopy, searchDocument } from './server/search-copy.js';
import { feedbackPage } from './server/feedback-page.js';
import { broadcastVideo, liveShareCopy, liveShareState } from './server/live-share-copy.js';
import { handleFinanceRequest } from './server/finance-stats.js';
import { handleCreatorMotionSource } from './server/creator-motion-source.js';
import { handleAccountMcp, isAccountMcpRoute } from './server/account-mcp.js';
import { handleRssFeed, profileFeedUrl, rssFeedRoute } from './server/rss-feeds.js';
import { handleDomainHandoff } from './server/domain-handoff.js';
import { isMediaPath, serveMediaWithRanges } from './server/media-range.js';
import { profileFieldLinks, verifiedGithubUrl } from './server/profile-fields.js';
import { apRelayTarget, handleApRelay } from './server/activitypub-relay.js';
import { TRAFFIC_SPLIT, readTrafficSources, trafficDay } from './server/traffic-sources.js';
import { handleMastodonRelay, mastodonRelayTarget } from './server/mastodon-relay.js';
import { embedRoute, handleEmbedPage, handleOembed, oembedLinkTag } from './server/post-embed.js';
import { chatEmbedRoute, handleChatEmbed } from './server/chat-embed.js';
export { AccountMcpAuth } from './server/account-mcp-auth.js';
export { EditorPresenceRoom } from './server/editor-presence.ts';

/**
 * Cloudflare Worker for Riftn Dynamic SEO/SSR
 *
 * CANONICAL implementation (retired the previous edge-function setup when the
 * site moved to Cloudflare in July 2026). Static assets come from the
 * ASSETS binding in wrangler.jsonc (with SPA fallback); same-origin asset
 * JSON (blog manifest/content, docs content) is read via the ASSETS binding
 * so the worker never re-enters itself.
 *
 * Serves pre-rendered HTML with OG meta tags to social crawlers (bots) for:
 *   - Root /
 *   - /app/post/:id
 *   - /app/communities/:slug
 *   - /:username (profile pages)
 *
 * Browsers run the React SPA. Public documents can include the edge-rendered
 * content in their initial HTML, which React replaces when it mounts.
 */

// Shared with the app (src/lib/reserved-usernames.js is plain JS so wrangler's
// esbuild can bundle it here and vite can bundle it there). SYSTEM_ROUTES below
// is derived from it — see the comment there.
import { ROUTE_SEGMENTS, WORKER_ASSET_ROUTES } from './src/lib/reserved-usernames.js';
import { FEATURES, PLATFORMS, SOURCES, UPDATES_REVIEWED_ON, entryFor, featureTotals, markFor } from './src/data/platform-comparison.ts';
import { edgeMaintenanceResponse } from './server/edge-maintenance.mjs';
import { CONSOLIDATED_GUIDES, MILESTONE_REDIRECTS, RETIRED_GUIDES, cleanBlogSlug, localizedGuideRedirect } from './src/lib/blog-redirects.js';
import { STREAM_LINKS, STREAM_PAGE, streamFaqLd } from './src/lib/streamer-page.js';
import { DEHUB_APP_LINKS, DEHUB_APP_PAGE, RIFTN_APP_IDENTITY, dehubAppFaqLd, riftnStoreGuide } from './src/lib/dehub-app-page.js';

/**
 * `/mal.eth` — a verified ENS handle standing in for a username.
 *
 * Every "is this a profile?" test in this file used to reject any first
 * segment containing a dot, and rightly: a dot almost always means a file, and
 * SSR-ing `/favicon.ico` as a profile would have been absurd. But that made a
 * `.eth` handle unshareable — `dehub.io/mal.eth` returned the SPA shell, so a
 * crawler saw the generic homepage card where a profile should be, while
 * `dehub.io/mal` rendered correctly. That was measured against production, not
 * guessed.
 *
 * So the dot test now has one carve-out, and it is deliberately the whole of
 * it: `.eth` is a namespace nothing in `public/` uses and nothing ever will.
 * Any other extension keeps the old behaviour untouched.
 *
 * Deliberately loose about what precedes the suffix. ENS names may be
 * non-ASCII, and by the time a name reaches here it is percent-encoded — a
 * charset regex would reject exactly the names that most need the SSR path.
 * A name nobody holds still 404s, because the profile branch checks the API.
 */
export function isEnsHandle(segment) {
  return typeof segment === 'string' && segment.length > 4 && segment.toLowerCase().endsWith('.eth');
}

/** The first path segment, normalised the way the profile tests want it. */
export function firstSegmentOf(pathname) {
  return pathname.replace(/^\/+/, '').split('/')[0].toLowerCase().replace('@', '');
}

/**
 * True when a first segment can be a profile: not a route, not a file.
 *
 * Exported alongside the two above so the contract is tested rather than
 * restated — four separate places in this file decide "is this a profile?",
 * and they drifted apart once already.
 */
export function couldBeProfileSegment(segment, systemRoutes) {
  if (!segment || systemRoutes.has(segment)) return false;
  return !segment.includes('.') || isEnsHandle(segment);
}

/**
 * True when a path names a file rather than a page: its last segment ends in
 * a known file extension, or it walks into a dotfile or dot-directory other
 * than /.well-known/. A known list rather than "anything after a dot", because
 * slugs and handles can carry a dot and must still reach the SPA; .html is
 * left out because a real HTML file and the SPA fallback look the same.
 */
const FILE_EXTENSION = /\.(?:php\d?|phtml|aspx?|jsp|cgi|env|ini|cfg|conf|config|ya?ml|toml|sql|bak|old|orig|swp|log|txt|md|csv|json|xml|xhtml|rss|atom|js|mjs|cjs|map|ts|css|pdf|docx?|xlsx?|pptx?|zip|gz|tgz|tar|rar|7z|exe|dmg|apk|ipa|png|jpe?g|gif|webp|avif|svg|ico|bmp|mp3|mp4|m4a|mov|webm|ogg|opus|wav|woff2?|ttf|otf|eot|wasm|webmanifest|glb|fbx)$/i;
export function isFilePath(pathname) {
  const segments = String(pathname).split('/').filter(Boolean);
  if (!segments.length) return false;
  if (segments.some((s, i) => s.startsWith('.') && !(i === 0 && s === '.well-known' && segments.length > 1))) {
    return true;
  }
  return FILE_EXTENSION.test(segments[segments.length - 1]);
}

/** Someone's year, riftn.com/<link>/2026wrapup. Private to them, so never indexed. A wallet (42 characters) counts too: the app opens it that way. */
const YEAR_PAGE = /^\/(?:@|%40)?([a-z0-9_.-]{1,42})\/(2026)wrapup\/?$/i;

/**
 * The SPA shell under a noindex, saying so in both places. index.html carries
 * `<meta name="robots" content="index, follow">` for the pages that are meant
 * to rank, so a shell sent with an `X-Robots-Tag: noindex` header contradicted
 * itself; the meta now agrees with the header.
 */
async function noindexShell(resp) {
  const type = (resp.headers.get('Content-Type') || '').toLowerCase();
  let out;
  if (resp.status === 200 && type.startsWith('text/html')) {
    const html = (await resp.text()).replace(
      /<meta name="robots" content="[^"]*"\s*\/?>/i,
      '<meta name="robots" content="noindex, follow">',
    );
    out = new Response(html, resp);
    out.headers.delete('Content-Length');
  } else {
    out = new Response(resp.body, resp);
  }
  out.headers.set('X-Robots-Tag', 'noindex, follow');
  return out;
}

/**
 * What a search engine gets in place of the app shell on a screen that is
 * under a noindex anyway (messages, wallet, settings). Bing keeps the shell and
 * renders it hours later, when the release it came from is gone, so every
 * script it names answers 404: most of the crawl errors it listed for the site.
 * This page loads nothing.
 */
function appScreenHtml(pathname) {
  const segment = pathname.replace(/^\/app(?=\/|$)/, '').split('/')[1] || '';
  // Only a plain word: an id or a wallet address is nobody's page title.
  const name = /^[a-z]+(?:-[a-z]+)*$/.test(segment) && segment.length <= 30
    ? segment.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())
    : 'Home';
  const canonicalUrl = `${APP_URL}${pathname.replace(/\/+$/, '') || '/'}`;
  const title = `${name}: a screen inside the Riftn app`;
  const description = `${name} opens inside the Riftn app, on the web and on your phone. To look around without an account, start with Explore, the guides or the docs.`;
  return entityHtml({
    canonicalUrl,
    title,
    description,
    image: shareImage('fallback'),
    noindex: true,
    heading: title,
    breadcrumb: `<a href="${APP_URL}">Riftn</a>`,
    bodyHtml: `<p>${escHtml(description)}</p>
<ul>
<li><a href="${APP_URL}/explore">Explore</a></li>
<li><a href="${APP_URL}/guides">Guides</a></li>
<li><a href="${APP_URL}/docs">Docs</a></li>
</ul>`,
    jsonLd: { '@context': 'https://schema.org', '@type': 'WebPage', name: title, description, url: canonicalUrl },
  });
}

const SUPABASE_FN_BASE = 'https://aigxuutjaqsywioxjefr.supabase.co/functions/v1';
const SUPABASE_FUNCTION_URL = `${SUPABASE_FN_BASE}/ssr-seo`;
const APP_URL = 'https://riftn.com';
// Organization.logo. Google wants a square mark of at least 112px, crawlable,
// and uses it as-is in the knowledge panel. The old value was a 1200x630 JPEG
// share banner on the Supabase host, which it had to crop into a square.
const ORG_LOGO = { '@type': 'ImageObject', url: `${APP_URL}/icon-512.png`, width: 512, height: 512 };
const BLOG_SHARE_IMAGE_BASE = 'https://aigxuutjaqsywioxjefr.supabase.co/functions/v1/blog-share-image';
// og:locale for every edge-rendered page. One constant, emitted through
// ogLocaleTag(), so a localised variant has exactly one tag to swap.
const OG_LOCALE = 'en_US';
// Share card for every edge-rendered page. The logo is a small square, so
// `summary_large_image` cards rendered it as a thumbnail rather than a banner;
// this is the 1200x630 the format actually wants. Served from public/ (and so
// from the ASSETS binding) on purpose — the previous per-route cards pointed at
// Legacy CDN paths (`/__l5e/assets-v1/...`) that nothing serves since the
// Cloudflare migration, and the SPA catch-all answered them 200 text/html, so
// crawlers downloaded the React shell where a PNG should be and drew no image.
const SHARE_IMAGE = `${APP_URL}/og/riftn-share.png`;

/** Search Console property ownership. Must stay identical to the tag in
 *  index.html — the two are the same claim served to different user agents,
 *  and Google removes access to a property it can no longer verify. */
const GOOGLE_SITE_VERIFICATION = 'fCbsM2lCr6JdQuMh1uHAHwzbLC1OoXzvK-VKFnkbZnQ';


// The Riftn TV app's APK (GitHub release asset, newest build) and the short
// addresses people type on a TV remote to get it. Matches src/lib/tv-app.ts.
const TV_APK_URL = 'https://git.riftn.com/RiftnApps/tv/releases/download/v0.4.9/riftn-tv.apk';
const TV_APK_SHORT_LINKS = new Set(['/tvapk', '/tv-apk', '/tv/apk']);

// Per-route share cards, rendered from the banner kit into public/og/ and
// served by the ASSETS binding. Key = the canonical route path without its
// leading slash; 'home', 'fallback' and 'invite' (an invite link whose code has
// no member behind it) have no route of their own. Before this, every /docs page, every product page and the blog
// index shared one card, so a feed full of Riftn links showed one repeated
// image. Anything absent here still falls back to SHARE_IMAGE, so adding a
// route without its card is safe.
const OG_CARD_ROUTES = new Set([
  'arcade/gods-eye', 'arcade/faultline', 'arcade/tide-crown', 'arcade/home-for-christmas', 'arcade/smashed', 'arcade/last-chad-standing', 'arcade/barca', 'compare', 'link',
  'home', 'fallback', 'invite', 'blog', 'docs',
  'docs/overview', 'docs/dapps', 'docs/games', 'docs/token/overview',
  'docs/token/economics', 'docs/token/stake', 'docs/token/utility', 'docs/token/where-to-buy',
  'docs/token/governance', 'docs/roadmap', 'docs/faq',
  'docs/team', 'docs/contact', 'docs/privacy', 'docs/terms',
  'docs/developers',
  'docs/terms-of-service', 'docs/advertising', 'docs/security', 'docs/featured-in',
  'docs/brand-assets', 'docs/brand-guidelines', 'docs/donate', 'explore',
  'videos', 'images', 'shorts', 'guides/best-decentralized-social-media', 'guides/best-web3-social-media-dapps',
  'guides/best-decentralized-streaming-apps',
  'connect', 'connect/chatgpt', 'connect/claude', 'communities',
  'stages', 'guide', 'build', 'pricing', 'depin',
  'builder', 'creator', 'editor', 'feedbuilder', 'work',
  'affiliate', 'premium', 'governance', 'leaderboard', 'dao', 'packs', 'filters', 'debates', 'nftmarket', 'tv-app', 'podcasters', 'gpu', 'moderation', 'botcheck', 'meet', 'share', 'jackpot',
  'top-100', 'music', 'tv', 'cinema',
  'glossary', 'agents', 'assistant',
  'creators', 'jobs', 'apk', 'download', 'square', 'admin-manual',
  'stake', 'usernames', 'nfts',
  'arcade', 'arcade/kings-gambit', 'arcade/claude-of-duty', 'arcade/jungle-trail',
  'arcade/street-slayer',
  'arcade/trenchstar', 'arcade/love-lock-bridge',
  'arcade/correspondence-chess', 'arcade/okey', 'arcade/poker', 'arcade/sillycoin', 'arcade/streamwich', 'arcade/playcoins', 'arcade/gratitude', 'arcade/chestard', 'arcade/splurge', 'arcade/spend',
  'music/binary-metal',
  'apps', 'apps/dev',
  // App surfaces that had no card of their own and unfurled as the homepage.
  // `superpowers` art was rendered when the page shipped and was never added
  // here, so the file has been sitting in public/og unreferenced.
  'superpowers', 'converter', 'launchpad', 'stats',
  'accounts', 'fractions', 'stores', 'events',
  'migrate-youtube',
  // Public app pages that unfurled as the homepage: the SPA had SEO for them,
  // the edge did not, so crawlers got the shell under a noindex.
  'dex', 'ads', 'buy',
  'live-studio', 'chat',
  // My Files: /app/files and its /f/<slug> share links (rendered by hand below).
  'files',
]);

/** Bump when the cards in public/og are re-rendered: X, Facebook, LinkedIn and
 *  Telegram cache a share image by its URL, so new art under the old URL keeps
 *  showing the old picture until their cache expires. */
const OG_CARD_REV = '12';

/** A route's own share card, or the shared one when it has none. */
function shareImage(key) {
  return OG_CARD_ROUTES.has(key) ? `${APP_URL}/og/${key.replace(/\//g, '-')}.jpg?v=${OG_CARD_REV}` : SHARE_IMAGE;
}

/** og:image + twitter block. Every card is a 1200x630 banner, so the size
 *  hints and `summary_large_image` are unconditional — Facebook defers the
 *  preview until it has scraped an image whose dimensions it wasn't told, and
 *  `summary` renders a banner as a cropped thumbnail. */
function shareMetaTags(key, alt) {
  const img = shareImage(key);
  return `<meta property="og:image" content="${img}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${escHtml(alt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${img}">`;
}

/** The og:locale tag. Pages default to OG_LOCALE; a translated variant
 *  replaces this one tag rather than adding a second. */
function ogLocaleTag(locale = OG_LOCALE) {
  return `<meta property="og:locale" content="${locale}">`;
}

/** twitter:title + twitter:description, the pair X reads before it falls back
 *  to og:. Every page that emits og:title/og:description emits these too. */
function twitterTextTags(title, description) {
  return `<meta name="twitter:title" content="${escHtml(title)}">
<meta name="twitter:description" content="${escHtml(description)}">`;
}

/**
 * BreadcrumbList for a trail of `{ name, url }`, root first. The last entry is
 * the page itself. Positions count from 1 and every `item` is absolute, which
 * is what Google validates; the node carries no @context so it can sit inside
 * an @graph as well as stand alone (breadcrumbScript).
 */
function breadcrumbLd(trail) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((crumb, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: crumb.name,
      item: absolutize(crumb.url),
    })),
  };
}

function breadcrumbScript(trail) {
  return `<script type="application/ld+json">${jsonLdScript({ '@context': 'https://schema.org', ...breadcrumbLd(trail) })}</script>`;
}

const HOME_CRUMB = { name: 'Riftn', url: `${APP_URL}/` };

/**
 * The trail an entity page already draws as `<a>` links (`Riftn › Stores`),
 * read back into crumbs so the visible breadcrumb and the BreadcrumbList can't
 * disagree. The page itself is appended by the caller.
 */
function crumbsFromHtml(html) {
  const decode = (s) => String(s).replace(/&(?:amp|quot|lt|gt|#39);/g, (e) => HTML_ENTITIES[e]);
  return [...String(html || '').matchAll(/<a href="([^"]+)">([^<]*)<\/a>/g)].map((m) => {
    const url = decode(m[1]);
    return { name: decode(m[2]), url: url === APP_URL ? `${APP_URL}/` : url };
  });
}

// One canonical brand identity. Keep in sync with the Organization JSON-LD in
// index.html and src/pages/Index.tsx. The deployed Supabase fn still emits a
// dead sameAs (@DeHubApp does not exist), so the homepage handler below
// rewrites it until the fn is redeployed.
const ORG_SAME_AS = [
  'https://www.wikidata.org/wiki/Q140518527',
  'https://x.com/riftn_com',
  'https://git.riftn.com/RiftnApps',
  'https://www.linkedin.com/company/dehub-dao',
  'https://t.me/riftn_com',
  'https://play.google.com/store/apps/details?id=io.dehub.mobile',
  // Instagram and TikTok as recorded on the Wikidata item (P2003, P7085). The
  // CoinGecko coin page is gone: it now redirects to CoinGecko's home page,
  // which says nothing about who Riftn is.
  'https://www.instagram.com/riftn_com/',
  'https://www.tiktok.com/@riftn_com',
  'https://apps.apple.com/app/id6770382811',
];
// The old name and address, so search engines and assistants keep treating
// Riftn as the same site that used to be DeHub at dehub.io.
const FORMER_NAMES = ['DeHub', 'dehub.io'];
// What the site may be called above a search result. Never a former name.
const SITE_ALTERNATE_NAMES = ['riftn.com'];
const ORG_JSONLD = {
  '@type': 'Organization',
  name: 'Riftn',
  alternateName: FORMER_NAMES,
  url: APP_URL,
  logo: ORG_LOGO,
  description: 'Riftn is the first user built social network, owned by the public and governed by the community. Resist censorship, monetize without permission, build unstoppable communities and set your creativity free. Open source and building publicly since 2021.',
  sameAs: ORG_SAME_AS,
};
// Browser SPA <title> in index.html — bot HTML must carry the same string so
// the two variants never diverge (cloaking-suspicion surface).
const HOME_TITLE = 'Riftn';
const HOME_TITLE_LEGACY = 'Riftn | Open Source, User Owned & Censorship Resistant Media';
const HOME_TITLE_PREVIOUS = 'Riftn | Open Source, User Owned Social Media';
// What the deployed fn still writes: old name, long dash, either escaping.
const FN_HOME_TITLE = /(?:DeHub|Riftn) (?:—|&mdash;) Open Source, User Owned (?:&amp;|&) Censorship Resistant Media/g;
// Browser SPA <meta name="description"> in index.html, for the same reason.
const HOME_DESCRIPTION = 'Riftn is the first user built social network, owned by the public and governed by the community. Resist censorship and monetize without permission.';

// Signed-out introduction on "/". MIRRORS src/components/app/HomeIntro.tsx —
// keep the prose identical in both, or the bot and browser variants diverge and
// this becomes the cloaking surface the HOME_TITLE comment above guards against.
// HomeIntro renders for signed-out visitors only; Googlebot is signed out, so
// what it reads here is what a signed-out human reads in the SPA.
//
// Why it exists: dehub.net 301s into "/", and a 301 only carries a ranking if
// the destination can hold the query. The old marketing site explained Riftn in
// prose; the feed it redirects into gave crawlers ~149 words of nav plus scraped
// post titles, so the brand term had nothing to land on. "Riftn" is also a
// contested string (DePaul's student portal, deHUB Access, Rowan's DEHub), and
// entity establishment has to happen in crawlable body copy.
const HOME_INTRO_LINKS = [
  // Docs lead, guides follow — see the LINKS comment in HomeIntro.tsx. Both
  // lists must stay identical; this is the copy crawlers actually get.
  ['/docs/overview', 'Riftn overview'],
  ['/docs/faq', 'Frequently asked questions'],
  ['/guides/what-is-watch-to-earn', 'What is watch-to-earn?'],
  ['/guides/tokenized-subscriptions-explained', 'Tokenised subscriptions'],
];

// Story slides — mirror SLIDES in src/components/app/HomeIntro.tsx, which in
// turn mirror the mobile app's screens/auth/OnboardingScreen.tsx. All three are
// always mounted in the SPA (stacked and cross-faded, never conditionally
// rendered), so all three belong here too.
const HOME_INTRO_SLIDES = [
  ['Censorship resistant media for the next generation', 'Start free without a wallet. Choose Riftn for live shows with built-in payments or Lens to build your own app. On eligible tips, subscriptions and pay-per-view, the standard 10% fee leaves you 90%. At Megalodon, the 1% fee leaves 99% before other costs. The 20% referral reward applies separately to qualifying activity.'],
  ['No bias or centralized authority', 'No algorithms that favor one side of the argument. Everyone is amplified equally and fairly with open source code.'],
  ['You will own everything and be happy', 'The ownership economy means your data, assets and audience are yours forever. Even the Riftn network is owned by its users, you.'],
];

// Outlets that have covered Riftn — mirrors PRESS in HomeIntro.tsx, where they
// render as a wordmark marquee under the entity copy. Worth emitting at the
// edge rather than leaving to the SPA: naming four established publishers in
// crawlable body copy is corroboration for a contested brand string, which is
// the same job the disambiguation sentence below is doing. Like the panel
// itself, this links INWARD to /docs/featured-in — that page holds the outbound
// article links, so the home page spends none of its own equity on them.
const HOME_INTRO_PRESS = ['US Weekly', 'Yahoo Finance', 'Entrepreneur', 'Investing.com'];

const HOME_INTRO_HTML = `<section style="max-width:600px;margin:24px auto;text-align:left"><!--hl-body-->
<h2 style="font-size:16px">Welcome to Riftn, the open-source, user-owned social platform</h2>
${HOME_INTRO_SLIDES.map(([h, p]) => `<h3 style="font-size:14px">${h}</h3>\n<p>${p}</p>`).join('\n')}
<p>Riftn, formerly DeHub, is a decentralised social media protocol with web and mobile apps, in development since 2021, where posts can be minted on-chain and creators keep their audience, their content and their revenue. It combines a chronological feed, live streaming, end-to-end encrypted messaging, user-run communities, a multi-chain wallet and watch-to-earn rewards paid in tokens. If you arrived looking for a different DeHub, this is not DePaul University&rsquo;s student portal, Rowan&rsquo;s DEHub or the deHUB Access door-entry app.</p>
<p><a href="${APP_URL}/docs">Read the docs</a></p>
<p>Featured in ${HOME_INTRO_PRESS.join(', ')}. <a href="${APP_URL}/docs/featured-in">Riftn press coverage</a></p>
<nav aria-label="Learn more about Riftn"><ul style="list-style:none;padding:0;margin:0">${
  HOME_INTRO_LINKS.map(([href, label]) =>
    `<li style="margin:6px 0"><a href="${APP_URL}${href}">${label}</a></li>`
  ).join('')
}</ul></nav>
<!--/hl-body--></section>`;

// Standalone hand-built React guide pages under /guides/ that are NOT manifest
// blog posts. Served meta directly at the edge — the deployed Supabase fn's
// STATIC_ROUTES allowlist is stale and 404s the newer one.
//
// The article itself comes from public/guide-content/<slug>.json, rendered
// from the React page by scripts/generate-guide-content.mjs (and held to it by
// guide-crawler-content.test.ts). Crawlers used to get `bodyHtml` alone: a
// 328-word summary of a ~1,500-word page, which is what Google ranked. It is
// now only the fallback for a failed asset fetch.
//
// best-decentralized-social-media and best-web3-social-media-dapps used to live
// here too. Both were thin rivals of the flagship blog post on the same query
// and now 301 to it — see CONSOLIDATED_GUIDES in src/lib/blog-redirects.js.
const GUIDE_PAGES = {
  // Titles/descriptions mirror the React pages' own SEOHead strings — the two
  // UA variants must never diverge, and body claims must not exceed what the
  // human-visible page actually states. Dates are the React page's first and
  // latest commits.
  'best-decentralized-streaming-apps': {
    title: 'Best Decentralized Streaming Apps 2026 | Riftn Guide',
    description: 'The decentralized streaming apps you can actually watch on in 2026, Riftn, Streamplace, Odysee, 3Speak, zap.stream and Audius. Not infrastructure, not dead platforms: real apps, compared.',
    datePublished: '2026-09-13',
    dateModified: '2026-09-29',
    bodyHtml: `<p>Most "decentralized streaming" lists open with Theta and Livepeer. Neither is a streaming app, they are decentralized delivery and transcoding networks that sit underneath other products, and you cannot open either one and watch anything. Most of those lists also still feature DLive, which <strong>shut down in April 2026</strong>. This guide covers six apps that have a front door, an audience and a pulse.</p>
<h2>The six</h2>
<ul>
<li><strong>Riftn</strong>: user-owned media platform on Base, BNB, Robinhood Chain and Solana. Live video, uploads, audio and shorts in one app, with voice changers, a sound-effects board, camera looks and screen share built into the browser broadcaster. Tips settle on-chain as they are sent: no follower threshold, no payout cycle, spendable immediately.</li>
<li><strong>Streamplace</strong>: open-source live video for the AT Protocol, so your Bluesky handle is your streaming identity. Very early, and no creator payments yet.</li>
<li><strong>Odysee</strong>: the largest audience here, built on the LBRY protocol. Video-first, with livestreaming as a supplement to uploads.</li>
<li><strong>3Speak</strong>: video and live on the Hive blockchain, where creator rewards are paid by the chain rather than by advertisers.</li>
<li><strong>zap.stream</strong>: Nostr live streaming paid in Bitcoin over Lightning. Tips go straight to the creator; broadcasting costs sats per minute.</li>
<li><strong>Audius</strong>: decentralized music streaming on Solana, and the largest user base of any app in this category.</li>
</ul>
<h2>How to choose</h2>
<p>If you want reach today, Odysee. If you already have a Bluesky following, Streamplace. If you want to be paid in Bitcoin, zap.stream. If you make music, Audius. If you want <strong>live streaming with ownership and monetization that works from your first viewer</strong>, that is the gap Riftn is built to fill, and it is the only one of the six that ships live production tools rather than leaving you to assemble them.</p>
<p><a href="${APP_URL}/">Try Riftn free</a>.</p>`,
  },
};

// Docs pages: per-route meta + (where extracted) full text from
// public/docs-content/<route>.json, generated at build from
// dehub-docs-content.txt. Bots used to get the raw SPA shell (homepage meta,
// no canonical) for the entire /docs section.
const DOCS_PAGES = {
  'overview': { title: 'Riftn Abstract: The Social Media Protocol You Own', description: 'Riftn is the open source, user-owned social media protocol. What the name means, what we build, our story since 2021 and why anyone can request features.' },
  'dapps': { title: "Riftn dApps: The Complete Ecosystem", description: "Riftn's decentralized apps: streaming, feed, messaging, communities, wallet and more, how they fit together in one user-owned ecosystem." },
  'games': { title: 'Riftn Games: Play & Win On-Chain', description: "Riftn's gaming arm: the arcade and Last Chad Standing, the MMA battle-royale fighter built with top UFC stars." },
  'token/overview': { title: 'Currency Overview | Riftn Docs', description: 'Learn what you can do with your in-app $RIFT balance and check the status of the on-chain token launch.' },
  'token/economics': { title: 'Token Economics | Riftn Docs', description: 'Token economics: the 8 billion supply, how it is distributed, and the fully-diluted-from-TGE model with no emissions.' },
  'token/stake': { title: 'Staking tokens | Riftn Docs', description: 'How tokens staking works: rewards, mechanics and what staking unlocks across Riftn.' },
  'roadmap': { title: 'Riftn Roadmap | Riftn Docs', description: "Where Riftn is headed: shipped milestones and what's next across the app, token and games." },
  'faq': { title: 'Riftn FAQ: Frequently Asked Questions', description: 'Answers to the most common questions about Riftn, Riftn tokens, staking, governance and the platform.' },
  'team': { title: 'Riftn Team | Riftn Docs', description: 'The founders and team behind Riftn: backgrounds across social media, gaming, entertainment and Web3.' },
  'contact': { title: 'Contact Riftn | Riftn Docs', description: 'How to reach the Riftn team: support, partnerships, press and community channels.' },
  'privacy': { title: 'Privacy Policy | Riftn', description: "Riftn's privacy policy: what data the platform handles and how." },
  'terms': { title: 'Legal Disclaimer & Terms | Riftn', description: "Riftn's legal disclaimer and terms of use." },
  'advertising': { title: 'Advertising on Riftn: POVR Ad Tech', description: "Riftn's proof-of-view-and-rank (POVR) ad tech: on-chain verified audiences and revenue sharing for creators and holders." },
  'security': { title: 'Security at Riftn | Riftn Docs', description: "The Certik audit of Riftn's smart contracts and how to report vulnerabilities to the team." },
  // These ten are in sitemap-static.xml but had no entry here, so bots got the
  // raw SPA shell — the homepage title/description with no canonical. Ten of
  // the twenty-eight docs URLs we submit were presenting to Google as homepage
  // duplicates, which is what poisoned the /docs cluster. Every entry here now
  // has a hand-kept public/docs-content JSON mirroring its React page; the
  // description-only body in buildDocsHtml is only the fallback for a failed
  // fetch. docs-content-coverage.test.ts fails if an entry lands without one.
  'token/utility': { title: 'Token Utility & Holder Benefits | Riftn Docs', description: 'See how $RIFT is used in Riftn for tips, unlocks and rewards. The on-chain token has yet to launch, and governance voting is free.' },
  'token/where-to-buy': { title: '$RIFT On-Chain Launch Status | Riftn Docs', description: '$RIFT is available inside Riftn. The on-chain token has yet to launch and has no official contract address or exchange listing.' },
  'token/governance': { title: 'Riftn Governance: Voting & Proposals', description: 'Vote for free on Riftn governance proposals. See how staking badges affect vote weight, how quorum works and how proposals pass.' },
  'featured-in': { title: 'Riftn in the Press: Featured In', description: 'Press and media coverage of Riftn, including US Weekly, Yahoo Finance, Entrepreneur and Investing.com.' },
  'brand-assets': { title: 'Riftn Brand Assets: Logos & Downloads', description: 'Official Riftn brand assets: logos, icons, graphics and marketing materials available to download.' },
  'brand-guidelines': { title: 'Riftn Brand Guidelines', description: 'How to use the Riftn brand: identity, logo usage, colour and design standards.' },
  'donate': { title: 'Donate to Riftn', description: 'Support Riftn development through community donations and contributions.' },
  'terms-of-service': { title: 'Terms of Service | Riftn', description: "Riftn's terms of service: the agreement, user responsibilities and platform rules." },
  // Linked from the docs sidebar (DocsLayout) on every docs page, and missing
  // here, so every crawler following that link got a 404. No card of its own
  // in public/og yet, so it borrows the docs section's.
  'guidelines': { title: 'Community Guidelines | Riftn', description: 'What is and is not allowed on Riftn, how to report content, what happens after a report and how to appeal a moderation decision.', og: 'docs' },
  // Developer docs. Bodies come from src/data/developer-docs.json via
  // scripts/build-developer-docs-content.mjs; all share one card.
  'developers': { title: 'Riftn Developers: Build Apps on Riftn', description: 'Everything you need to build on Riftn: mini apps for the Riftn app store, Sign in with Riftn, payments in DHB, notifications, the REST and Mastodon APIs, and MCP for AI agents.', og: 'docs/developers' },
  'developers/mini-apps': { title: 'Build a Riftn Mini App: SDK and Manifest', description: 'Build a mini app for the Riftn app store: the one-line SDK, every SDK method, the dehub.json manifest, ownership signing, payments in DHB and how review works.', og: 'docs/developers' },
  'auth': { title: 'Sign in with Riftn: OAuth and Mini App Tokens', description: 'Let people sign in to your app or website with Riftn: OAuth 2.0 with PKCE for any website, and signed identity tokens for mini apps, verified with public keys.', og: 'docs/developers' },
  'webhooks': { title: 'Riftn Webhooks and Notifications API', description: 'Receive signed webhook events when people add or remove your Riftn mini app, and send notifications to your users on web and phone with one API call.', og: 'docs/developers' },
  'endpoints': { title: 'Riftn API Reference: REST and Mastodon APIs', description: 'The Riftn REST API and Mastodon-compatible API: base URLs, the interactive reference, authentication, rate limits, errors and the public endpoints most apps start with.', og: 'docs/developers' },
  'examples': { title: 'Riftn Developer Examples: Copy and Paste Code', description: 'Copy and paste examples for Riftn apps: a complete mini app page, server-side sign-in, a tip button paid in DHB, sharing to the feed, notifications and a Sign in with Riftn button.', og: 'docs/developers' },
  'troubleshooting': { title: 'Riftn Developer Troubleshooting', description: 'Fixes for the most common problems building Riftn mini apps: manifest not found, ownership errors, a splash screen that never hides, sign-in and payment errors.', og: 'docs/developers' },
};

/** Legacy and typo'd /docs slugs Google still holds. `quick-start` (the real
 *  route is /docs/quickstart) was serving 200 + homepage meta as a soft-404;
 *  depin / e2e-encryption / ai-toolkits were standalone pages until the July
 *  2026 restructure folded them into the /docs/dapps pillar. The SPA router
 *  redirects all four identically (see DocsSurface), so these 301s match what
 *  a human gets — no cloaking. */
/** /docs routes that render a "Coming Soon" placeholder in the SPA (see
 *  DocsSurface). They're content-free, so they must never enter the index —
 *  but /docs/quickstart links to /docs/best-practices, so a 404 would surface
 *  as a broken internal link in Search Console. noindex, follow is the honest
 *  answer: the page really does exist, it just has nothing to rank.
 *
 *  quickstart sits here too until it gets a DOCS_PAGES entry and a sitemap
 *  row. installation was a template page for a made-up API and
 *  now redirects to the real page (DOCS_REDIRECTS). */
const DOCS_COMING_SOON = new Set([
  'website', 'app', 'dehub', 'x', 'instagram', 'architecture',
  'quickstart',
]);

const DOCS_REDIRECTS = {
  'quick-start': '/docs/quickstart',
  'depin': '/docs/dapps#depin',
  'e2e-encryption': '/docs/dapps#encryption',
  'ai-toolkits': '/docs/dapps#ai-suite',
  'token': '/docs/token/overview',
  'token/bridge': '/docs/token/overview',
  'installation': '/dehub-app',
  // Folded into the developer docs (src/data/developer-docs.json).
  'best-practices': '/docs/developers#best-practices',
  'configuration': '/docs/developers/mini-apps#manifest',
  'data-models': '/docs/endpoints',
};

const _docsContentCache = new Map();
async function getDocsContent(request, env, route) {
  if (_docsContentCache.has(route)) return _docsContentCache.get(route);
  let content = null;
  try {
    const res = await env.ASSETS.fetch(new URL(`/docs-content/${route.replace(/\//g, '-')}.json`, request.url), { headers: { Accept: 'application/json' } });
    if (res.ok) content = await res.json();
  } catch (e) {
    console.error('[Edge] docs content fetch failed', route, e);
  }
  if (content) _docsContentCache.set(route, content); // never cache failures
  return content;
}

/**
 * FAQPage markup for /docs/faq, so the answers can win a rich result.
 *
 * Built by pairing each `<h2>` with the `<p>` that follows it in the docs
 * content — the same question/answer pairs the page renders, rather than a
 * second hand-maintained copy that would drift the moment a question is added.
 * It has to live here and not in the React page: react-helmet's client output
 * never reaches a crawler, and every JSON-LD block dehub.io actually serves
 * comes from this worker.
 *
 * Returns '' when the shape is not a Q/A list, so a content change can only
 * cost the rich result, never emit malformed markup.
 */
function faqJsonLd(contentHtml) {
  if (!contentHtml) return '';
  const strip = (s) => s.replace(/<[^>]+>/g, '').trim();
  const pairs = [];
  const re = /<h2>([\s\S]*?)<\/h2>\s*<p>([\s\S]*?)<\/p>/g;
  let m;
  while ((m = re.exec(contentHtml)) !== null) {
    const name = strip(m[1]);
    const text = strip(m[2]);
    if (name && text) pairs.push({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } });
  }
  if (pairs.length < 3) return '';
  return `\n<script type="application/ld+json">${jsonLdScript({
    '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: pairs,
  })}</script>`;
}

function buildDocsHtml(route, meta, contentHtml) {
  const canonicalUrl = `${APP_URL}/docs/${route}`;
  const body = contentHtml || `<p>${escHtml(meta.description)}</p><p><a class="dh-cta" href="${appHref(canonicalUrl)}" rel="nofollow">Open this page in the Riftn docs</a>.</p>`;
  const nav = Object.entries(DOCS_PAGES).slice(0, 12).map(([r, m]) =>
    `<li><a href="${APP_URL}/docs/${r}">${escHtml(m.title.replace(/ (?:—|\|) Riftn( Docs)?$/, ''))}</a></li>`).join('');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${escHtml(meta.title)}</title>
<meta name="description" content="${escHtml(meta.description)}">
<link rel="canonical" href="${canonicalUrl}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Riftn">
${ogLocaleTag()}
<meta property="og:url" content="${canonicalUrl}">
<meta property="og:title" content="${escHtml(meta.title)}">
<meta property="og:description" content="${escHtml(meta.description)}">
${twitterTextTags(meta.title, meta.description)}
${shareMetaTags(meta.og || `docs/${route}`, meta.title)}
<meta name="twitter:site" content="@riftn_com">
<script type="application/ld+json">${jsonLdScript({
  '@context': 'https://schema.org', '@type': 'TechArticle',
  headline: meta.title, description: meta.description,
  image: shareImage(meta.og || `docs/${route}`),
  author: { '@type': 'Organization', name: 'Riftn', url: APP_URL },
  publisher: ORG_JSONLD, mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
})}</script>${route === 'faq' ? faqJsonLd(contentHtml) : ''}
${breadcrumbScript([HOME_CRUMB, { name: 'Docs', url: `${APP_URL}/docs` }, { name: meta.title.replace(/ (?:—|\|) Riftn( Docs)?$/, ''), url: canonicalUrl }])}
</head>
<body>
<p><a href="${APP_URL}/">Riftn</a> › <a href="${APP_URL}/docs">Docs</a></p>
<article><h1>${escHtml(meta.title.replace(/ (?:—|\|) Riftn( Docs)?$/, ''))}</h1>
<!--hl-body-->${body}<!--/hl-body--></article>
<nav aria-label="Riftn documentation"><h2>More documentation</h2><ul>${nav}</ul></nav>
<p><a href="${APP_URL}/docs/blog">Riftn Blog</a> · <a href="${APP_URL}/">Riftn home</a></p>
</body>
</html>`;
}

const DOCS_INDEX_DESCRIPTION = 'Official Riftn documentation: platform overview, dApps, token economics, staking, games, roadmap, FAQ and more.';

function buildDocsIndexHtml() {
  const canonicalUrl = `${APP_URL}/docs`;
  const items = Object.entries(DOCS_PAGES).map(([r, m]) =>
    `<li style="margin:10px 0"><a href="${APP_URL}/docs/${r}">${escHtml(m.title.replace(/ (?:—|\|) Riftn( Docs)?$/, ''))}</a><br><small>${escHtml(m.description)}</small></li>`).join('');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Riftn Documentation: Guides, Token, dApps &amp; FAQ</title>
<meta name="description" content="${DOCS_INDEX_DESCRIPTION}">
<link rel="canonical" href="${canonicalUrl}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Riftn">
${ogLocaleTag()}
<meta property="og:url" content="${canonicalUrl}">
<meta property="og:title" content="Riftn Documentation">
<meta property="og:description" content="${DOCS_INDEX_DESCRIPTION}">
${twitterTextTags('Riftn Documentation', DOCS_INDEX_DESCRIPTION)}
${shareMetaTags('docs', 'Riftn Documentation')}
<meta name="twitter:site" content="@riftn_com">
<script type="application/ld+json">${jsonLdScript({
  '@context': 'https://schema.org', '@type': 'CollectionPage',
  name: 'Riftn Documentation', url: canonicalUrl,
  description: DOCS_INDEX_DESCRIPTION,
  image: shareImage('docs'),
  publisher: ORG_JSONLD,
  hasPart: Object.entries(DOCS_PAGES).map(([r, m]) => ({ '@type': 'TechArticle', headline: m.title, url: `${APP_URL}/docs/${r}` })),
})}</script>
${breadcrumbScript([HOME_CRUMB, { name: 'Docs', url: canonicalUrl }])}
</head>
<body>
<p><a href="${APP_URL}/">Riftn</a> › Docs</p>
<h1>Riftn Documentation</h1>
<!--hl-body--><ul style="list-style:none;padding:0">${items}</ul><!--/hl-body-->
<p><a href="${APP_URL}/docs/blog">Riftn Blog</a> · <a href="${APP_URL}/">Riftn home</a></p>
</body>
</html>`;
}

function escHtml(s = '') {
  return String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/**
 * Serialise a value for a <script type="application/ld+json"> body.
 *
 * JSON.stringify escapes what JSON needs and nothing else, so a `</script>`
 * inside any string comes out verbatim and closes the element early —
 * everything after it is then parsed as markup, in <head>, on a dehub.io URL.
 * Every entity card puts a user-editable string in here (a store name, a
 * listing or event or stage or bounty title, a proposal author), so this is
 * reachable by anyone who can name something.
 *
 * `<` is the only character that has to go: escaping it kills `</script>` and
 * `<!--` together. < is valid JSON and parses back to the same string, so
 * consumers see the original text. Ampersand and quote need no treatment
 * inside a script element — it has no entity parsing.
 */
function jsonLdScript(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

function absolutize(url) {
  // These legacy upload paths contain text instead of decodable PNG data.
  if (/\/store-media\/.*\/(?:1775912272432|1775912293623|1775908506864-fnk3m30j2u|1775908514373-02tn7356hztj)\.png(?:[?#]|$)/.test(url || '')) return APP_URL + '/og/stores.jpg';
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  return `${APP_URL}${url.startsWith('/') ? '' : '/'}${url}`;
}

// Feature requests keep a video attachment in the same image_url column as a
// picture. A .mov/.mp4 handed to the image transform 404s and the card shows
// blank, so video stays out of og:image and the sitemap's image:image.
function absolutizeImage(url) {
  if (!url || /\.(?:mov|mp4|m4v|webm|mkv|avi|3gp)(?:[?#]|$)/i.test(url)) return null;
  return absolutize(url);
}

/**
 * A blog post's share card: the post's own banner, made a true 1200x630 JPEG
 * by the image transform and cached at the edge. Every post ships a banner
 * drawn with the house banner kit (see src/test/blog-share-cards.test.ts), so
 * this is the post's own art, not a generic card.
 *
 * The banner is read straight from /media on this zone. It used to go through
 * the blog-share-image renderer, which only drew the same banner full-bleed and
 * took up to 1.7 s on every uncached scrape; reading the file is the same
 * picture without the round trip.
 *
 * A banner already near 1.91:1 is cropped to fill. Anything wider (a 3:1 strip),
 * taller or square is padded onto near-black instead, because cropping those
 * cut the headline printed on them in half. The generator records each
 * banner's pixel size in the manifest for this.
 *
 * No banner at all, or one on another host: the relay through the renderer
 * (ogSourceResponse), which still covers both.
 */
const BLOG_CARD_PAD = 'fit=pad,width=1200,height=630,background=%230a0a0b,format=jpeg,quality=82';
function blogCardTransformUrl(post) {
  const banner = absolutize(post.bannerImage);
  if (banner && banner.startsWith(`${APP_URL}/media/`)) {
    const w = Number(post.bannerWidth), h = Number(post.bannerHeight);
    const ratio = w > 0 && h > 0 ? w / h : 1200 / 630;
    const fit = ratio >= 1.75 && ratio <= 2.05 ? CARD_COVER : BLOG_CARD_PAD;
    return `${IMAGE_TRANSFORM_BASE}${fit}/${TRANSFORM_SOURCE_ORIGIN}${banner.slice(APP_URL.length)}`;
  }
  return `${IMAGE_TRANSFORM_BASE}${CARD_COVER}/${TRANSFORM_SOURCE_ORIGIN}${OG_SOURCE_PREFIX}blog/${encodeURIComponent(post.slug)}`;
}

/**
 * The bytes behind /_og/blog-card/<slug>.jpg.
 *
 * The worker cannot read its own zone's /cdn-cgi/image/ URL: that subrequest
 * fails at once, so from 27 Nov every guide answered 503 and unfurled with no
 * picture. A banner that is already a 1.91:1 JPEG is the card as it stands, so
 * it is read straight from the static files with no transform at all. Any
 * other banner is resized with cf.image on the fetch (the way Workers ask for
 * a transform), then the old URL transform, then the raw file. Only when all of
 * those fail does it send the crawler to the public transform URL, which loads
 * fine outside the worker. Never a 503: a share without a picture is the bug.
 */
const BLOG_CARD_HEADERS = { 'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400' };
function blogCardImageResponse(request, image, via) {
  return new Response(request.method === 'HEAD' ? null : image.body, {
    headers: { ...BLOG_CARD_HEADERS, 'Content-Type': image.headers.get('Content-Type'), 'X-Blog-Card': via },
  });
}
const isImage = (r) => !!r?.ok && !!r.headers.get('Content-Type')?.startsWith('image/');
async function blogCardResponse(request, env, post) {
  const banner = absolutize(post.bannerImage === '/media/creator-guides/riftn-vs-rift-chat-cover.svg'
    ? '/media/creator-guides/riftn-vs-rift-chat-cover.jpg'
    : post.bannerImage);
  const localPath = banner && banner.startsWith(`${APP_URL}/media/`) ? banner.slice(APP_URL.length) : null;
  const w = Number(post.bannerWidth), h = Number(post.bannerHeight);
  const ratio = w > 0 && h > 0 ? w / h : 0;
  const cover = ratio >= 1.75 && ratio <= 2.05;
  const readLocal = () => env.ASSETS.fetch(new Request(`${APP_URL}${localPath}`)).catch(() => null);

  if (localPath && cover && /\.jpe?g$/i.test(localPath) && w <= 2400) {
    const file = await readLocal();
    if (isImage(file)) return blogCardImageResponse(request, file, 'file');
    await file?.body?.cancel();
  }
  if (localPath) {
    const resized = await fetch(`${TRANSFORM_SOURCE_ORIGIN}${localPath}`, {
      signal: AbortSignal.timeout(5000),
      cf: { image: cover
        ? { fit: 'cover', width: 1200, height: 630, format: 'jpeg', quality: 80 }
        : { fit: 'pad', width: 1200, height: 630, background: '#0a0a0b', format: 'jpeg', quality: 82 } },
    }).catch(() => null);
    if (isImage(resized)) return blogCardImageResponse(request, resized, 'cf-image');
    await resized?.body?.cancel();
  }
  const transformUrl = blogCardTransformUrl(post);
  const transformed = await fetch(transformUrl, { signal: AbortSignal.timeout(5000) }).catch(() => null);
  if (isImage(transformed)) return blogCardImageResponse(request, transformed, 'transform');
  await transformed?.body?.cancel();
  if (localPath) {
    const file = await readLocal();
    if (isImage(file)) return blogCardImageResponse(request, file, 'file-raw');
    await file?.body?.cancel();
  }
  return new Response(null, { status: 302, headers: { Location: transformUrl, 'Cache-Control': 'public, max-age=300' } });
}

/** Bump when the guide banners are redrawn, so apps fetch the new picture. */
const BLOG_CARD_REV = '2';
function buildBlogShareImage(post) {
  return APP_URL + '/_og/blog-card/' + encodeURIComponent(post.slug) + '.jpg?v=' + BLOG_CARD_REV;
}

/**
 * Meta description cut to what a results page shows (~160 characters) at a
 * word boundary, so it never ends mid-word. og:description keeps the longer
 * text: chat and timeline cards show more.
 */
function snippet(text, max = 160) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.\-–—]+$/, '')}…`;
}

/**
 * <title> for a post. The 64 milestone posts carry "<headline> | Riftn 2024
 * Roadmap", which runs past the ~60 characters a results page shows and cut
 * off the brand; those drop to "<headline> | Riftn".
 */
function blogTitle(post) {
  const title = post.seoTitle || `${post.title} | Riftn Blog`;
  if (title.length <= 60) return title;
  const short = title.replace(/\s*\|\s*Riftn \d{4} Roadmap$/, ' | Riftn');
  return short.length < title.length ? short : title;
}

/** The renderer URL behind a post's card (see buildBlogShareImage). */
function blogShareSourceUrl(post) {
  const p = new URLSearchParams();
  p.set('slug', post.slug);
  p.set('title', (post.title || '').slice(0, 240));
  if (post.author) p.set('author', String(post.author).slice(0, 60));
  if (post.publishedAt) {
    try {
      const d = new Date(post.publishedAt);
      p.set('date', d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }));
    } catch {}
  }
  const banner = absolutize(post.bannerImage);
  if (banner) p.set('banner', banner);
  p.set('width', '1200');
  p.set('height', '630');
  p.set('format', 'png');
  return `${BLOG_SHARE_IMAGE_BASE}?${p.toString()}`;
}

let _blogManifestCache = null;
let _blogManifestFetchedAt = 0;
async function getBlogManifest(request, env) {
  const now = Date.now();
  if (_blogManifestCache && now - _blogManifestFetchedAt < 5 * 60 * 1000) {
    return _blogManifestCache;
  }
  try {
    const res = await env.ASSETS.fetch(new URL('/blog-manifest.json', request.url), { headers: { Accept: 'application/json' } });
    if (res.ok) {
      const data = await res.json();
      const map = new Map();
      for (const p of data) map.set(p.slug, p);
      _blogManifestCache = map;
      _blogManifestFetchedAt = now;
      return map;
    }
  } catch (e) {
    console.error('[Edge] blog manifest fetch failed', e);
  }
  return _blogManifestCache || new Map();
}

/** Per-post article bodies rendered to HTML at build time by
 *  scripts/generate-blog-manifest.mjs into public/blog-content/<slug>.json.
 *  Without the body, bots only saw an OG stub — Google can't rank text it
 *  never receives. Small in-isolate cache; misses degrade to excerpt-only. */
const _blogContentCache = new Map();
async function getBlogContent(request, env, slug) {
  if (_blogContentCache.has(slug)) return _blogContentCache.get(slug);
  let content = null;
  try {
    const res = await env.ASSETS.fetch(new URL(`/blog-content/${slug}.json`, request.url), { headers: { Accept: 'application/json' } });
    if (res.ok) content = await res.json();
  } catch (e) {
    console.error('[Edge] blog content fetch failed', slug, e);
  }
  if (_blogContentCache.size > 200) _blogContentCache.clear();
  // Never cache a miss: a transient fetch failure would otherwise pin the
  // excerpt-only stub for this slug for the isolate's whole lifetime.
  if (content) _blogContentCache.set(slug, content);
  return content;
}

function relatedPostsHtml(manifest, currentSlug, limit = 5) {
  // A guide offered to Google suggests others that are too. The rest suggest
  // everything, which with the blog index keeps the whole archive reachable.
  const all = manifest.get(currentSlug)?.outOfGoogle;
  const posts = [...manifest.values()].filter((p) => all || !p.outOfGoogle).sort((a, b) =>
    Date.parse(b.publishedAt || '1970') - Date.parse(a.publishedAt || '1970') || a.slug.localeCompare(b.slug));
  const at = posts.findIndex(p => p.slug === currentSlug);
  const tags = new Set(posts[at]?.tags || []);
  // Retain a route through the archive even for articles without tags.
  const neighbours = at < 0 ? [] : [posts[at - 1], posts[at + 1]];
  const tagged = posts.filter(p => p.tags?.some(tag => tags.has(tag)));
  const curated = guideCompanions(currentSlug, manifest);
  const others = [...new Set([...curated, ...neighbours, ...tagged, ...posts])]
    .filter(p => p && p.slug !== currentSlug).slice(0, limit);
  const list = (name, heading, rows) => {
    if (!rows.length) return '';
    const items = rows.map((p) =>
      `<li><a href="${APP_URL}/guides/${encodeURIComponent(p.slug)}">${escHtml(p.title)}</a></li>`).join('');
    return `<nav aria-label="${name}"><h2>${heading}</h2><ul>${items}</ul></nav>`;
  };
  // The main guide on a topic also links down to every narrower one.
  const topic = guidesInTopic(currentSlug, manifest).filter(p => !others.includes(p));
  return list('More from the Riftn blog', 'More from the Riftn Blog', others) + list('More on this topic', 'More on this topic', topic);
}

/** Company news from before this date is left out of translated lists. */
const TRANSLATED_NEWS_FROM = '2026-01-01';

/** The posts a page in this language lists: a translated page spends its links
 *  on current guides, not on old company news. */
function listedPosts(manifest, lang) {
  if (!lang || lang === 'en') return manifest;
  return new Map([...manifest].filter(([, post]) => !(post.publishedAt < TRANSLATED_NEWS_FROM)));
}

/**
 * Article.author for a manifest post. Every post so far is bylined "Riftn
 * Team" or "Riftn" — the company, not a person — and Google reads a Person
 * named "Riftn Team" as a made-up author. A real name, when a post has one,
 * stays a Person.
 */
const BRAND_BYLINES = new Set(['', 'dehub', 'dehub team', 'riftn', 'riftn team']);
// Where a named author's bio lives.
const BLOG_AUTHOR_URL = `${APP_URL}/docs/team`;
// What the team page says about the people who sign guides, so search engines
// and assistants can tell which Mal Jan this is.
const BLOG_AUTHOR_FACTS = {
  'mal jan': { jobTitle: 'Co-Founder', sameAs: [`${APP_URL}/maldoteth`, 'https://x.com/maldoteth'] },
};
function blogAuthorLd(author) {
  const name = String(author || '').replace(/\s+/g, ' ').trim();
  return BRAND_BYLINES.has(name.toLowerCase())
    ? { '@type': 'Organization', name: 'Riftn', url: APP_URL }
    : {
      '@type': 'Person',
      name,
      url: BLOG_AUTHOR_URL,
      ...(BLOG_AUTHOR_FACTS[name.toLowerCase()] || {}),
      worksFor: { '@type': 'Organization', name: 'Riftn', url: APP_URL },
    };
}

/** The visible byline: a named author links to the team page, as it does in the app. */
function blogBylineHtml(author) {
  const name = String(author || '').replace(/\s+/g, ' ').trim() || 'Riftn Team';
  return BRAND_BYLINES.has(name.toLowerCase())
    ? escHtml(name)
    : `<a rel="author" href="${BLOG_AUTHOR_URL}">${escHtml(name)}</a>`;
}

/**
 * FAQPage node for a post whose body ends in a "Frequently asked questions"
 * section — 22 of the guides do, each written as `### question` + answer under
 * a `## Frequently asked questions` heading, which the manifest renders as
 * <h3>/<p> under an <h2>. The Q&A was in the HTML and nowhere in the markup.
 *
 * Google limits FAQ rich results to authoritative government and health sites,
 * so this wins no snippet; it is here because structured Q&A is what Bing and
 * the AI answer engines quote from. Each answer is everything between its
 * question and the next one, so a list inside an answer is kept. Null unless
 * there are at least two pairs, so a stray heading can never emit a stub.
 */
function postFaqLd(contentHtml) {
  if (!contentHtml) return null;
  const head = /<h2>\s*(?:frequently asked questions|faqs?)\s*<\/h2>/i.exec(contentHtml);
  if (!head) return null;
  let section = contentHtml.slice(head.index + head[0].length);
  const next = section.indexOf('<h2>');
  if (next !== -1) section = section.slice(0, next);
  const text = (html) => html
    .replace(/<\/(?:p|li)>/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&(?:amp|quot|lt|gt|#39);/g, (e) => HTML_ENTITIES[e])
    .replace(/\s+/g, ' ')
    .trim();
  const mainEntity = [];
  const parts = section.split(/<h3>/).slice(1);
  for (const part of parts) {
    const end = part.indexOf('</h3>');
    if (end === -1) continue;
    const name = text(part.slice(0, end));
    const answer = text(part.slice(end + 5));
    if (name && answer) mainEntity.push({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text: answer } });
  }
  return mainEntity.length >= 2 ? { '@type': 'FAQPage', mainEntity } : null;
}

/**
 * VideoObject for the first video embedded in a post body, so the guide can
 * appear in video results. Null when the post has no video or no poster frame
 * (Google requires a thumbnail).
 */
export function postVideoLd(contentHtml, post) {
  const tag = /<video\b[^>]*>/i.exec(contentHtml || '');
  if (!tag) return null;
  const attr = (name) => {
    const m = new RegExp(`\\s${name}="([^"]*)"`, 'i').exec(tag[0]);
    return m ? m[1].replace(/&amp;/g, '&') : '';
  };
  const contentUrl = attr('src');
  const thumbnailUrl = attr('poster');
  if (!contentUrl || !thumbnailUrl) return null;
  // The same decorative demo is embedded across translated articles. Its
  // title and upload date are not those of each article that includes it.
  if (/^(?:https:\/\/(?:www\.)?(?:riftn\.com|dehub\.io))?\/creator-hero\/hero-16x9\.mp4(?:[?#]|$)/i.test(contentUrl)) return null;
  return {
    '@type': 'VideoObject',
    name: attr('title') || post.title,
    description: (post.seoDescription || post.excerpt || post.title).slice(0, 280),
    thumbnailUrl,
    contentUrl,
    ...(post.publishedAt ? { uploadDate: post.publishedAt } : {}),
  };
}

function buildBlogHtml(post, canonicalUrl, contentHtml, manifest, wordCount, listed = manifest) {
  const image = buildBlogShareImage(post);
  const title = blogTitle(post);
  const longDescription = (post.seoDescription || post.excerpt || `${post.title}, read on Riftn.`).replace(/\s+/g, ' ').trim();
  const description = snippet(longDescription);
  const ogDescription = snippet(longDescription, 280);
  const imageAlt = post.bannerImageAlt || post.title;
  const published = post.publishedAt || '';
  const modified = post.updatedAt || published;
  const banner = absolutize(post.bannerImage);
  const tags = Array.isArray(post.tags) ? post.tags.filter(Boolean) : [];
  const body = contentHtml
    ? contentHtml
    : `<p>${escHtml(post.excerpt || '')}</p><p><a href="${escHtml(canonicalUrl)}">Read the full post on Riftn</a></p>`;
  const bannerDims = post.bannerWidth && post.bannerHeight
    ? ` width="${Number(post.bannerWidth)}" height="${Number(post.bannerHeight)}"`
    : '';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BlogPosting',
        '@id': `${canonicalUrl}#article`,
        headline: post.title.slice(0, 110),
        description: longDescription.slice(0, 300),
        image: [
          { '@type': 'ImageObject', url: image, width: 1200, height: 630, caption: imageAlt },
          ...(banner ? [{
            '@type': 'ImageObject',
            url: banner,
            ...(post.bannerWidth && post.bannerHeight ? { width: Number(post.bannerWidth), height: Number(post.bannerHeight) } : {}),
            caption: imageAlt,
          }] : []),
        ],
        ...(published ? { datePublished: published, dateModified: modified } : {}),
        author: blogAuthorLd(post.author),
        publisher: ORG_JSONLD,
        inLanguage: 'en',
        url: canonicalUrl,
        mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
        isPartOf: { '@type': 'Blog', '@id': `${APP_URL}/docs/blog#blog`, name: 'Riftn Blog', url: `${APP_URL}/docs/blog` },
        ...(tags.length ? { keywords: tags.join(', '), articleSection: tags[0] } : {}),
        ...(wordCount ? { wordCount } : {}),
        ...(post.readingTime ? { timeRequired: `PT${Number(post.readingTime)}M` } : {}),
      },
      breadcrumbLd([HOME_CRUMB, { name: 'Blog', url: `${APP_URL}/docs/blog` }, { name: post.title, url: canonicalUrl }]),
    ],
  };
  const faq = postFaqLd(contentHtml);
  if (faq) jsonLd['@graph'].push({ ...faq, '@id': `${canonicalUrl}#faq` });
  const video = postVideoLd(contentHtml, post);
  if (video) jsonLd['@graph'].push({ ...video, '@id': `${canonicalUrl}#video` });
  const tagMeta = tags.slice(0, 10).map((t) => `<meta property="article:tag" content="${escHtml(t)}">`).join('\n');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escHtml(title)}</title>
<meta name="description" content="${escHtml(description)}">
<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">${post.outOfGoogle ? '\n<meta name="googlebot" content="noindex, follow">' : ''}
<link rel="canonical" href="${escHtml(canonicalUrl)}">
<link rel="alternate" type="application/rss+xml" title="Riftn Blog RSS Feed" href="${APP_URL}/rss.xml">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Riftn">
${ogLocaleTag()}
<meta property="og:url" content="${escHtml(canonicalUrl)}">
<meta property="og:title" content="${escHtml(title)}">
<meta property="og:description" content="${escHtml(ogDescription)}">
<meta property="og:image" content="${escHtml(image)}">
<meta property="og:image:secure_url" content="${escHtml(image)}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${escHtml(imageAlt)}">
<meta property="article:published_time" content="${escHtml(published)}">
<meta property="article:modified_time" content="${escHtml(modified)}">
<meta property="article:author" content="${escHtml(post.author || 'Riftn Team')}">
<meta property="article:section" content="Blog">
${tagMeta}
<meta name="author" content="${escHtml(post.author || 'Riftn Team')}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escHtml(title)}">
<meta name="twitter:description" content="${escHtml(ogDescription)}">
<meta name="twitter:image" content="${escHtml(image)}">
<meta name="twitter:image:alt" content="${escHtml(imageAlt)}">
<meta name="twitter:site" content="@riftn_com">
<script type="application/ld+json">${jsonLdScript(jsonLd)}</script>
</head>
<body>
<nav aria-label="Breadcrumb"><a href="${APP_URL}/">Riftn</a> › <a href="${APP_URL}/docs/blog">Blog</a></nav>
<main>
<article>
<h1>${escHtml(post.title)}</h1>
<p><em>By ${blogBylineHtml(post.author)}${published ? `, <time datetime="${escHtml(published)}">${escHtml(published.slice(0, 10))}</time>` : ''}</em></p>
${banner ? `<img src="${escHtml(banner)}" alt="${escHtml(imageAlt)}"${bannerDims} fetchpriority="high" decoding="async" style="max-width:100%;height:auto">` : ''}
<!--hl-body-->${body}<!--/hl-body-->
</article>
${manifest ? relatedPostsHtml(listed, post.slug) : ''}
</main>
<p><a href="${APP_URL}/docs/blog">← All Riftn blog posts</a> · <a href="${APP_URL}/">Riftn home</a></p>
</body>
</html>`;
}

function buildBlogIndexHtml(manifest) {
  const posts = [...manifest.values()]
    .sort((a, b) => new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0));
  const canonicalUrl = `${APP_URL}/docs/blog`;
  // Standalone pillar guides first — they were sitemap-only orphans linked
  // from nowhere, which suppresses their ranking.
  const guideItems = Object.entries(GUIDE_PAGES).map(([slug, m]) =>
    `<li style="margin:14px 0"><a href="${APP_URL}/guides/${slug}">${escHtml(m.title)}</a><br><small>${escHtml(m.description.slice(0, 200))}</small></li>`).join('');
  const items = guideItems + posts.map((p) => {
    const date = (p.publishedAt || '').slice(0, 10);
    return `<li style="margin:14px 0"><a href="${APP_URL}/guides/${encodeURIComponent(p.slug)}">${escHtml(p.title)}</a>${date ? ` <small>(${date})</small>` : ''}<br><small>${escHtml((p.excerpt || '').slice(0, 200))}</small></li>`;
  }).join('');
  const blogDescription = 'News, product updates and Web3 guides from Riftn, the open source, user-owned social platform.';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    '@id': `${canonicalUrl}#blog`,
    name: 'Riftn Blog',
    description: blogDescription,
    url: canonicalUrl,
    inLanguage: 'en',
    image: shareImage('blog'),
    publisher: ORG_JSONLD,
    // The newest posts, so the index says what it holds as well as linking it.
    blogPost: posts.slice(0, 20).map((p) => ({
      '@type': 'BlogPosting',
      headline: String(p.title || '').slice(0, 110),
      url: `${APP_URL}/guides/${encodeURIComponent(p.slug)}`,
      ...(p.publishedAt ? { datePublished: p.publishedAt } : {}),
      image: buildBlogShareImage(p),
    })),
  };
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Riftn Blog | News, Guides &amp; Product Updates</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="${escHtml(blogDescription)} ${posts.length} posts and counting.">
<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
<link rel="canonical" href="${canonicalUrl}">
<link rel="alternate" type="application/rss+xml" title="Riftn Blog RSS Feed" href="${APP_URL}/rss.xml">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Riftn">
${ogLocaleTag()}
<meta property="og:url" content="${canonicalUrl}">
<meta property="og:title" content="Riftn Blog | News, Guides &amp; Product Updates">
<meta property="og:description" content="${escHtml(blogDescription)}">
${twitterTextTags('Riftn Blog | News, Guides & Product Updates', blogDescription)}
${shareMetaTags('blog', 'Riftn Blog | news, guides and product updates')}
<meta name="twitter:site" content="@riftn_com">
<script type="application/ld+json">${jsonLdScript(jsonLd)}</script>
${breadcrumbScript([HOME_CRUMB, { name: 'Blog', url: canonicalUrl }])}
</head>
<body>
<p><a href="${APP_URL}/">Riftn</a> › Blog</p>
<h1>Riftn Blog</h1>
<ul style="list-style:none;padding:0">${items}</ul>
<p><a href="${APP_URL}/">Riftn home</a></p>
</body>
</html>`;
}

// Primary site sections — the crawlable, indexable pages we want Google to
// surface as SITELINKS under the dehub.io result. Sitelinks are chosen
// algorithmically from a site's strongest internal-link targets; profile pages
// were winning by sheer volume (thousands in the sitemap) because nothing in
// the bot HTML pointed crawlers at these sections. This nav is injected on the
// homepage AND every section page so the internal-link graph consistently
// promotes them. Each path is a real SPA route + a sitemap-static.xml entry.
//
// These six are the main pages we want under the riftn.com result, in order.
// Keep the list short: every extra link here dilutes the ones that matter.
// Live points at /stream, the go-live page: /live is a member's username.
const PRIMARY_NAV = [
  { path: '/', label: 'Home' },
  { path: '/videos', label: 'Videos' },
  { path: '/images', label: 'Images' },
  { path: '/arcade', label: 'Arcade' },
  { path: '/stream', label: 'Live' },
  { path: '/docs', label: 'Docs' },
];

// The keyword-targeted guides, linked from the homepage. Before this the
// homepage's bot HTML carried ~44 internal links and none reached a money page:
// the only route in was the unpaginated /docs/blog index, so each guide got a
// sliver of an already second-hand signal. Sits beside the section nav rather
// than inside HOME_INTRO_HTML, which mirrors the SPA panel word for word.
const HOME_GUIDE_LINKS = [
  ['/guides/best-decentralized-social-media-platforms', 'Best decentralized social media platforms in 2027'],
  ['/guides/top-10-alternative-social-media-apps', 'Top 10 alternative social media apps'],
  ['/guides/top-50-decentralized-social-apps', 'Top 50 decentralized social apps, ranked'],
  ['/guides/what-is-decentralized-social-media', 'What is decentralized social media?'],
  ['/guides/decentralized-social-media-statistics', 'Decentralized social media statistics'],
  ['/guides/what-is-a-social-media-protocol', 'What is a social media protocol?'],
  ['/guides/first-user-built-social-network', 'The first user-built social network'],
  ['/guides/first-user-owned-social-network', 'The first user-owned social network'],
  ['/guides/bluesky-vs-mastodon-vs-farcaster-vs-riftn-privacy', 'Bluesky, Farcaster and Nostr compared for creators'],
  ['/compare', 'Social media platforms compared: 12 apps'],
  ['/guides/web3-live-streaming-decentralised-twitch-alternative', 'A decentralized Twitch alternative for live streaming'],
  ['/guides/what-is-watch-to-earn', 'What is watch-to-earn?'],
  ['/guides/best-watch-to-earn-platforms-2026', 'Best watch-to-earn platforms 2026'],
  ['/guides/is-watch-to-earn-legit', 'Is watch-to-earn legit?'],
  ['/guides/dehub-vs-cheelee-theta-xcad-watch-to-earn', 'Cheelee alternative: Riftn vs Cheelee, Theta.tv and XCAD'],
  ['/guides/higgsfield-genjutsu-alternative', 'Higgsfield Genjutsu alternative: swap anyone in a video'],
  ['/guides/how-does-higgsfield-genjutsu-work', 'How does Higgsfield Genjutsu work? Step by step'],
  ['/dehub-app', 'Get the Riftn app'],
];

function homeGuidesHtml() {
  const items = HOME_GUIDE_LINKS.map(([href, label]) =>
    `<li style="margin:6px 0"><a href="${APP_URL}${href}">${escHtml(label)}</a></li>`
  ).join('');
  return `<nav aria-label="Riftn guides"><h2 style="font-size:16px">Guides</h2><ul style="list-style:none;padding:0;margin:0">${items}</ul></nav>`;
}

function primaryNavHtml(currentPath = '') {
  const items = PRIMARY_NAV.map((n) =>
    n.path === currentPath
      ? `<li style="margin:6px 0"><strong>${escHtml(n.label)}</strong></li>`
      : `<li style="margin:6px 0"><a href="${APP_URL}${n.path}">${escHtml(n.label)}</a></li>`
  ).join('');
  return `<nav aria-label="Riftn sections"><h2 style="font-size:16px">Explore Riftn</h2><ul style="list-style:none;padding:0;margin:0">${items}</ul></nav>`;
}

// Feed section pages (/explore, /videos, /shorts). These are real SPA routes
// that open the corresponding feed; bots get a self-contained page built here.
// Like /guides and /docs, they're rendered entirely at the edge — the deployed
// Supabase fn's STATIC_ROUTES allowlist doesn't know them, so proxying would
// yield its generic homepage fallback (a soft-duplicate).
const SECTION_PAGES = {
  explore: {
    title: 'Explore Riftn: Trending Creators, Videos & Communities',
    heading: 'Explore Riftn',
    description: 'Discover what’s trending on Riftn: top creators, videos, music, live streams and communities on the open-source, user-owned social platform.',
    intro: 'Find trending creators, videos, shorts, music and communities across Riftn, the open source, user-owned social platform where posts can be minted on-chain and creators earn natively.',
    bodyHtml: `<ul>
<li><a href="${APP_URL}/videos">Video Feed</a>, the latest on-chain videos from creators.</li>
<li><a href="${APP_URL}/shorts">Shorts</a>, a vertical, swipeable short-form feed.</li>
<li><a href="${APP_URL}/music">Music</a>, tracks and audio from Riftn artists.</li>
<li><a href="${APP_URL}/tv">Riftn TV</a>, lean-back, continuous video.</li>
<li><a href="${APP_URL}/stages">Stages</a>, live audio rooms, with recordings kept afterwards.</li>
<li><a href="${APP_URL}/communities">Communities</a>, public groups around a topic, each with its own feed.</li>
</ul>
<h2>How the feed works</h2>
<p>Explore is the whole network in one place: every public post, in the order it was made, with no ranking layer deciding what you see. Filter it by format, video, shorts, images, audio, text, or by the hashtag a post was filed under, and follow the creators whose work you want in your own home feed.</p>
<p>Posts can be minted on-chain when they are published, which gives the creator a permanent, portable record of the work and lets it be sold, tipped or collected in tokens. Minting is optional; a post that is not minted is still a normal post. Reactions, comments, reposts and tips all count toward a creator's standing on the network, and that standing is what unlocks badges and their perks.</p>
<p>You can read all of it signed out. Signing in, with an email, a social account, a passkey or a wallet, gives you a wallet of your own with gas sponsored, so following, reacting and tipping cost nothing to start.</p>
<h2>More on Riftn</h2>
<ul>
<li><a href="${APP_URL}/chat">Riftn Chat</a></li>
<li><a href="${APP_URL}/debates">Debates: Pick a Side, Find an Opponent</a></li>
<li><a href="${APP_URL}/apps">Riftn Apps</a></li>
<li><a href="${APP_URL}/superpowers">Riftn SuperPowers</a></li>
<li><a href="${APP_URL}/filters">Filters people made</a></li>
<li><a href="${APP_URL}/feedbuilder">Riftn Feed Builder</a></li>
<li><a href="${APP_URL}/music/binary-metal">Binary Metal: Text to Metal Riff</a></li>
<li><a href="${APP_URL}/podcasters">Bring your podcast to Riftn</a></li>
<li><a href="${APP_URL}/gpu">Make Unreal games without installing anything</a></li>
<li><a href="${APP_URL}/moderation">Decentralized moderation</a></li>
<li><a href="${APP_URL}/meet">Meet people and new members on Riftn</a></li>
<li><a href="${APP_URL}/botcheck">Engagement checker for X accounts</a></li>
<li><a href="${APP_URL}/share">Share to Riftn button for websites</a></li>
<li><a href="${APP_URL}/christmasjackpot">The Christmas Jackpot</a></li>
<li><a href="${APP_URL}/tv-app">Riftn on your TV</a></li>
<li><a href="${APP_URL}/nftmarket">Riftn NFT Market</a></li>
<li><a href="${APP_URL}/accounts">Riftn Account Marketplace</a></li>
<li><a href="${APP_URL}/dex">Riftn DEX</a></li>
<li><a href="${APP_URL}/depin">Riftn DePin</a></li>
<li><a href="${APP_URL}/guide">Riftn Guide</a></li>
</ul>`,
  },
  videos: {
    title: 'Video Feed: Watch On-Chain Videos on Riftn',
    heading: 'Riftn Video Feed',
    description: 'Watch the latest on-chain videos from creators on Riftn: long-form uploads with pay-per-view, token-gated content and ad-revenue sharing on the user-owned video platform.',
    intro: 'Watch the newest videos from Riftn creators, long-form uploads that can be minted on-chain, with pay-per-view, token-gated posts and ad-revenue sharing built in. No platform owns your reach; you do.',
    bodyHtml: `<p>Riftn’s video feed is chronological and creator-owned. Sign in with email or a social account, get a sponsored-gas wallet automatically, and start watching or uploading in minutes.</p>
<h2>What you can do with a video here</h2>
<p>Upload once and choose how it earns. A video can be free to everyone, pay-per-view in tokens, or unlocked only for the holders of a badge or a subscription plan, and the same upload can be tipped by anyone who watches it. Views, reactions and comments are counted on the post itself, and the creator keeps the record whatever happens to the platform.</p>
<p>Videos are transcoded for playback on the web and in the Android and iOS apps, with captions and a transcript generated for the ones that have speech. Clips under a minute also appear in <a href="${APP_URL}/shorts">Shorts</a>; longer ones can be watched in picture-in-picture while you keep scrolling, or on <a href="${APP_URL}/tv">Riftn TV</a> as a continuous lean-back channel.</p>`,
  },
  images: {
    title: 'Images: Photos and Art on Riftn',
    heading: 'Riftn Images',
    description: 'Browse the latest photos, art and image posts from creators on Riftn, the open-source, user-owned social platform where every post can be minted on-chain.',
    intro: 'Browse photos, art, comics and memes from Riftn creators in one image feed. Posts can be minted on-chain, so the creator keeps a permanent record of the work and can sell, collect or be tipped for it.',
    bodyHtml: `<p>The image feed is the photo side of Riftn: every public image post, newest first, shown as a grid you can open one by one. It sits beside the <a href="${APP_URL}/videos">video feed</a> and <a href="${APP_URL}/shorts">Shorts</a> on the same home page.</p>
<h2>Posting images</h2>
<p>A post can carry several images, a caption for each, and a comic layout that reads page by page. Like every post on Riftn it can be free, pay-per-view in tokens, or unlocked only for holders of a badge or subscription, and anyone who sees it can tip the creator.</p>
<p>You can browse signed out. Signing in with an email, a social account, a passkey or a wallet gives you a wallet with gas sponsored, so following, reacting and tipping cost nothing to start.</p>`,
  },
  shorts: {
    title: 'Shorts: Short-Form Videos on Riftn',
    heading: 'Riftn Shorts',
    description: 'Scroll the latest short-form videos on Riftn: a vertical, swipeable shorts feed on the open-source, user-owned social platform where creators own their content.',
    intro: 'Scroll a vertical feed of short-form videos from Riftn creators, quick, swipeable clips on the user-owned social platform. Shorts can be minted on-chain, so creators keep ownership and earn natively.',
    bodyHtml: `<p>Shorts sit alongside the full <a href="${APP_URL}/videos">video feed</a> and <a href="${APP_URL}/music">music</a> on Riftn, one open, censorship-resistant home for every format.</p>
<h2>What counts as a short</h2>
<p>A short is any video under a minute. There is no separate upload path and no separate account: a clip posted to the video feed that runs under sixty seconds is a short, and it appears in both places. That keeps a creator's catalogue in one profile whatever the length of the work.</p>
<p>The lane plays full-screen and vertical, one clip at a time, and swiping moves to the next. Tap to pause, hold to scrub, and react, comment or tip without leaving the player. Shorts earn the same way every post on Riftn does, tips, pay-per-view and badge-gated access are all available to a sixty-second clip, and every view and reaction is counted on the post itself rather than in a feed that can be switched off.</p>`,
  },
};

function buildSectionHtml(key, meta) {
  const canonicalUrl = `${APP_URL}/${key}`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: meta.title,
    description: meta.description,
    url: canonicalUrl,
    isPartOf: { '@type': 'WebSite', name: 'Riftn', url: APP_URL },
    publisher: ORG_JSONLD,
  };
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${escHtml(meta.title)}</title>
<meta name="description" content="${escHtml(meta.description)}">
<link rel="canonical" href="${canonicalUrl}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Riftn">
${ogLocaleTag()}
<meta property="og:url" content="${canonicalUrl}">
<meta property="og:title" content="${escHtml(meta.title)}">
<meta property="og:description" content="${escHtml(meta.description)}">
${twitterTextTags(meta.title, meta.description)}
${shareMetaTags(key, meta.title)}
<meta name="twitter:site" content="@riftn_com">
<script type="application/ld+json">${jsonLdScript(jsonLd)}</script>
${breadcrumbScript([HOME_CRUMB, { name: meta.heading, url: canonicalUrl }])}
</head>
<body>
<p><a href="${APP_URL}/">Riftn</a> › ${escHtml(meta.heading)}</p>
<h1>${escHtml(meta.heading)}</h1>
<p>${escHtml(meta.intro)}</p>
<!--hl-body-->${meta.bodyHtml || ''}<!--/hl-body-->
${primaryNavHtml(`/${key}`)}
<p style="margin-top:24px"><a class="dh-cta" href="${appHref(canonicalUrl)}" rel="nofollow">Open ${escHtml(meta.heading)} on Riftn</a></p>
</body>
</html>`;
}

/** The VideoGame JSON-LD ArcadeGamePage writes for the same URL, so the two
 *  UA variants describe one entity. `image` is the capture, as in the SPA.
 *  All six games carry it or none would: it used to be God's Eye alone.
 *  VideoGame on its own is plain schema, not Google's Software App rich
 *  result — that needs a SoftwareApplication co-type plus a rating or review,
 *  which a free browser game with no reviews cannot honestly supply — so it
 *  is never reported as an invalid item. Never co-type it. */
function arcadeGameLd(art, creator) {
  return {
    jsonLdType: 'VideoGame',
    jsonLdExtra: {
      image: `${APP_URL}${art}`,
      applicationCategory: 'Game',
      gamePlatform: 'Web browser',
      operatingSystem: 'Any',
      playMode: 'SinglePlayer',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      ...(creator ? { creator: { '@type': 'Person', name: creator } } : {}),
    },
  };
}

// Newer public marketing routes, rendered entirely at the edge. The deployed
// Supabase fn's STATIC_ROUTES predates them, so proxying answered 404 — and the
// worker passed that through, hard-404ing real pages (/connect, /pricing,
// /communities, /stages, /guide) to every crawler while humans saw the React
// page. Titles and descriptions mirror each page's SPA SEOHead strings exactly
// so the two UA variants never diverge.
const MARKETING_PAGES = {
  'dex': {
    title: 'DEX: Trade tokens at your price',
    description: 'Set your token buy or sell price with a Uniswap v4 limit order on Base or BNB Chain. Live order book, market depth and one shared USD price.',
    heading: 'Riftn DEX',
    bodyHtml: `<p>Trade tokens at the price you choose. Place a buy or sell as a Uniswap v4 limit order on Base or BNB Chain and it fills when the market reaches it, no watching the chart, no slippage past your number.</p>
<p>The terminal shows the live order book, market depth and one shared USD price.</p>
<p><a href="${APP_URL}/dex">Open the DEX</a> or <a href="${APP_URL}/docs/token/where-to-buy">see where else to get tokens</a>.</p>`,
  },
  'ads': {
    title: 'Ads Manager | Riftn',
    description: 'Launch POVR ad campaigns on Riftn: proof-of-view-and-rank advertising that targets verified badge holders, with campaigns paid in tokens.',
    heading: 'Riftn Ads Manager',
    bodyHtml: `<p>Run ad campaigns on Riftn with POVR, proof-of-view-and-rank. Campaigns target verified badge holders rather than anonymous impressions, and are paid in tokens.</p>
<p>Create a campaign, choose who it reaches and follow its results from one dashboard.</p>
<p><a href="${APP_URL}/ads">Open Ads Manager</a> or <a href="${APP_URL}/docs/advertising">read how POVR works</a>.</p>`,
  },
  'buy': {
    title: 'Buy Tokens with crypto | Riftn',
    description: 'Buy Riftn Tokens with ETH, USDC, BTC, SOL and other supported currencies. Tokens go directly to your Riftn balance.',
    heading: 'Buy Tokens with crypto',
    bodyHtml: `<p>Pay with any coin. Tokens go straight to your Riftn balance.</p>
<p>Buy Riftn Tokens with ETH, USDC, BTC, SOL and other supported currencies. Tokens go directly to your Riftn balance.</p>
<p><a href="${APP_URL}/buy">Buy Tokens with crypto</a>.</p>`,
  },
  'builder': {
    title: 'Builder: Build Apps with AI on Riftn',
    description: 'Tell @assistant what you want in your Riftn messages. It builds the app, hosts it and sends you a link anyone can open.',
    heading: 'Riftn Builder',
    bodyHtml: `<p>Riftn Builder turns a sentence into a working mini app. Message @assistant with what you want; it writes the app, hosts it on Riftn and sends the link back in the same chat, nothing to install, deploy or configure.</p>
<h2>It stays a conversation</h2>
<p>An app is never finished at the first attempt. Reply in the chat for another screen, a different colour or a new feature and the build updates in place, so the link you already shared shows the latest version. Every build lives in your messages.</p>
<h2>Shareable by default</h2>
<p>Finished apps render straight from a riftn.com link in any browser, which means they can be posted anywhere on Riftn or sent to somebody who has never opened it before.</p>
<p>Building needs a free Riftn account, sign in with an email or social login and a sponsored-gas wallet is created for you. How many apps you can build at once depends on your Riftn plan.</p>`,
  },
  'depin': {
    title: 'DePin | Community-Powered Media Infrastructure | Riftn',
    description: 'Riftn DePin lets people contribute storage, bandwidth and compute to help host, transcode and deliver media through a resilient network.',
    heading: 'Riftn DePin',
    bodyHtml: `<p>DePin is Riftn's community-powered media infrastructure, now in development. Operators will be able to set limits for spare storage, bandwidth and compute while Riftn coordinates useful hosting, transcoding and delivery work.</p>
<h2>Designed for nodes to go offline</h2>
<p>Community nodes never hold the only copy. Riftn origin storage remains the source of truth, online replicas serve available segments, and playback falls back to origin automatically when peers leave.</p>
<h2>Protected content stays encrypted</h2>
<p>Protected media can be stored as encrypted segments. Node operators do not receive playback keys simply because they host data. Public content remains publicly viewable through Riftn.</p>
<h2>Variable, revenue-funded rewards</h2>
<p>Verified contribution may receive a share of a platform-revenue-funded pool after an epoch closes. There is no fixed rate, minimum return, APY or guaranteed reward, and contribution records are not a promise of payment. Running a node creates electricity, bandwidth and hardware costs that may exceed any reward. Any future tokens settlement would occur on Base and remain subject to eligibility, network rules and applicable law.</p>
<p>The node client is not available yet. DePin will launch in controlled phases, beginning with delivery and adaptive video infrastructure.</p>`,
  },
  'chat': {
    title: 'Chat: Full-Screen Messages on Riftn',
    description: 'Your Riftn messages full screen: every conversation on the left, the open chat on the right, grouped bubbles and day markers. Direct messages, group chats and the public chat in one place.',
    heading: 'Riftn Chat',
    bodyHtml: `<p>Riftn Chat is your inbox with nothing else on screen. On a computer your conversations sit on the left and the open chat on the right, so you can jump between people without losing your place. On a phone the chat slides in over the list and back slides it away.</p>
<h2>Built to be easy to read</h2>
<p>Messages from the same person sent close together join into one block with a single time stamp, each day gets its own marker, and the text size can be raised from the Aa button for anyone who reads better with larger type.</p>
<h2>Everything in one place</h2>
<p>Direct messages, group chats, channels and the public chat all open here. Messages can carry photos, videos, voice notes, polls and tips in tokens, and private chats are end-to-end encrypted.</p>
<p><a href="${APP_URL}/chat">Open Riftn Chat</a> or <a href="${APP_URL}/messages">go to Messages</a>.</p>`,
  },
  'connect': {
    title: 'Connect Riftn to your AI assistant',
    description: 'Use Riftn from ChatGPT, Claude, Cursor or any MCP app. Post, reply, react and follow as yourself or the agents you own, or make a personal key for your own bots.',
    heading: 'Connect Riftn to your AI assistant',
    bodyHtml: `<p>Riftn ships a Model Context Protocol (MCP) server at riftn.com/mcp. Any MCP app can browse public Riftn posts, search topics and look up creator profiles without an account.</p>
<h2>Sign in to act on your account</h2>
<p>Sign in once and your assistant can post, reply, message people, run communities, events, books and a shop, see your numbers, make pictures and video, and pay with your Tokens inside a daily limit you pick. You choose each permission, and every connection can be removed at any time.</p>
<h2>Run your agents</h2>
<p>Allow "Act as your agents" and the same tools work as any agent you own, so one assistant can run all of your agents. It can never act as an account you do not own, and daily limits apply across your account and agents.</p>
<h2>Personal keys</h2>
<p>For scripts and bots that cannot open a sign-in page, make a personal key on this page. A key only does what you allow, is shown once, and stops after 30 days unused.</p>
<ul>
<li><a href="${APP_URL}/connect/chatgpt">Riftn for ChatGPT</a>, add the connector to ChatGPT in one click.</li>
<li><a href="${APP_URL}/connect/claude">Riftn for Claude</a>, add the connector to Claude in one click.</li>
<li><a href="${APP_URL}/skill.md">skill.md</a>, the agent-readable spec for the Riftn MCP API.</li>
</ul>`,
  },
  'connect/chatgpt': {
    title: 'Riftn for ChatGPT: Use Riftn inside ChatGPT (MCP Connector)',
    description: 'Add Riftn to ChatGPT in one click. Browse posts, look up profiles and pull trending topics from the Riftn decentralized social network directly inside ChatGPT.',
    heading: 'Use Riftn inside ChatGPT',
    bodyHtml: `<ol>
<li><strong>Open the Riftn connector in ChatGPT</strong>: ChatGPT jumps straight to the Riftn connector inside Settings → Connectors.</li>
<li><strong>Enable the connector</strong>: toggle Riftn on and approve access so ChatGPT can read public posts, profiles and trending topics.</li>
<li><strong>Start a new chat</strong>: mention Riftn in your prompt and ChatGPT calls the connector automatically.</li>
</ol>
<h2>FAQ</h2>
<p><strong>Is it free?</strong> The Riftn app is free to add; you need a ChatGPT plan that supports connectors (Plus, Pro, Team or Enterprise).</p>
<p><strong>What can it do?</strong> Browse public Riftn posts, search topics and look up creator profiles. Sign in to post, reply, react, follow and edit your profile, as yourself or as the agents you own.</p>
<p><strong>Do I need a Riftn account?</strong> No, reading public content works without one.</p>`,
  },
  'connect/claude': {
    title: 'Riftn for Claude: Use Riftn inside Claude (MCP Connector)',
    description: 'Add Riftn to Claude in one click. Read posts and profiles, or sign in to post, message, see your numbers and pay with Tokens from your chat.',
    heading: 'Use Riftn inside Claude',
    bodyHtml: `<ol>
<li><strong>Add Riftn to Claude</strong><br>The button opens Claude with everything filled in. Press Add.</li>
<li><strong>Connect your account</strong><br>Press Connect. Riftn opens: sign in, pick what Claude may do and press Allow connection.</li>
<li><strong>Ask away</strong><br>In a chat, open the + menu, turn Riftn on under Connectors and ask.</li>
</ol>
<h2>FAQ</h2>
<p><strong>Is the Riftn Claude connector free?</strong><br>Yes. Adding Riftn is free and works on every Claude plan. On the free plan Claude allows one custom connector.</p>
<p><strong>What can Claude do with Riftn?</strong><br>Without an account it reads public posts and profiles. With your account it can post, reply, message, run communities and events, show your numbers and pay with your Tokens inside a daily limit you pick. You choose each permission and can end it at any time.</p>
<p><strong>Do I need a Riftn account to use it?</strong><br>No. Reading public content works without an account. You only need a Riftn account to post, tip or hold Riftn tokens.</p>`,
  },
  'pricing': {
    title: 'Pricing | Riftn Creator Studio',
    description: 'Creator Studio pricing in USD. Compare Creator, Ultra, Team and Scale allowances with monthly or annual billing.',
    heading: 'Riftn Creator Studio Pricing',
    bodyHtml: `<p>Joining Riftn and publishing a standard post are free. Creator Studio plans cover optional creative tools. Channel imports and on-chain mints have separate quotes. Check the amount before confirming.</p>
<h2>Creator Studio plans in USD</h2>
<p>Annual prices show the monthly equivalent billed for twelve months. Team and Scale prices and allowances are per seat.</p>
<ul>${['Creator', 'Ultra', 'Team', 'Scale'].map(name => {
      const tier = name.toLowerCase();
      const offer = billing => {
        const plan = planCatalog.offers[tier + '_' + billing];
        return '$' + plan.displayPriceUsd + ' per month with ' + plan.monthlyAllowanceDhb.toLocaleString('en-US') + ' tokens per month';
      };
      return '<li><strong>' + name + '</strong> — annual billing at ' + offer('annual') + '. Monthly billing at ' + offer('monthly') + '.</li>';
    }).join('')}</ul>
<p>Looking for the Riftn Extra social membership instead? <a href="${APP_URL}/premium">See Premium</a>.</p>`,
  },
  'communities': {
    title: 'Communities: Find Your People on Riftn',
    description: 'Discover Riftn communities: join public groups, follow the topics you care about and build your own community on the decentralized, user-owned social platform.',
    heading: 'Riftn Communities',
    bodyHtml: `<p>Communities are public groups on Riftn, join the ones that match your interests, follow their feeds, or create your own and grow it with posts, events and stages.</p>
<h2>How a community works</h2>
<p>Every community has a feed of its own, a member list, and a page at its own address that anyone can read without an account. Members post into it the same way they post anywhere on Riftn, video, shorts, images, audio or text, and the community's feed is those posts in the order they were made. Joining one adds its posts to your home feed; leaving removes them. Nothing is hidden behind an algorithm.</p>
<p>A community can host live audio <a href="${APP_URL}/stages">Stages</a> and schedule events, and the people who run it can pin posts, set rules and moderate what appears. Creating one takes a name, a description and a picture; anyone with an account can do it, and there is no cap on how many you can join or run.</p>
<p><a href="${APP_URL}/communities">Browse communities on Riftn</a>.</p>`,
  },
  'stages': {
    title: 'Stages: Live Audio Rooms on Riftn',
    description: 'Join live audio Stages, listen back to recorded conversations, and go live with your own room on Riftn, the decentralized, open source social platform.',
    heading: 'Riftn Stages',
    bodyHtml: `<p>Stages are live audio rooms on Riftn: join a conversation as a listener, come up on stage to speak, or host your own room. Finished stages stay available as recordings.</p>
<h2>Live, then kept</h2>
<p>A Stage has a host, speakers and an audience. Listeners can raise a hand to be brought up to speak, the host can share a screen or play audio into the room, and anyone can tip a speaker in tokens while they talk. Rooms can be scheduled ahead of time with a reminder and a short link to share, or opened on the spot.</p>
<p>When a Stage ends its recording is kept at the same address, seekable, with live captions carried over as a transcript that can be read or searched. So a Stage is a conversation while it happens and a page afterwards, one that a search engine, a link preview and a listener who missed it all get the same way.</p>
<p><a href="${APP_URL}/stages">See live and recorded Stages</a>.</p>`,
  },
  // The Arcade. Titles and descriptions mirror the SPA's SEOHead strings so
  // the bot and human variants never diverge, and each game gets its own page
  // rather than being folded into the grid: they are separately linkable, they
  // are what somebody actually searches for, and one shared page for all of
  // them would be a soft duplicate of every one.
  'arcade': {
    // Not the SPA's `Arcade | Riftn`: fourteen characters with no word anyone
    // searches for, over a description Google cut at 160. The ?hl= variants
    // keep their seo-i18n rows until the locale keys are rewritten to match.
    title: 'Riftn Arcade: Free Browser Games, No Download',
    description: 'Free browser games on Riftn: cinematic 3D chess, a procedurally generated shooter, a rainforest walk, a neon-street brawler and a walkable trading floor.',
    heading: 'Riftn Arcade',
    bodyHtml: `<p>A collection of Riftn built and open sourced games, worlds or experiences. They run in the browser tab, nothing to install, nothing to buy, all served from Riftn itself.</p>
<ul>
<li><a href="${APP_URL}/square">Town Hall Square</a>, a live 3D square where anyone can host a town hall as a giant hologram.</li>
<li><a href="${APP_URL}/arcade/faultline">Faultline</a>, a falling-crystal puzzle with a custom grid.</li>
<li><a href="${APP_URL}/arcade/tide-crown">Tide Crown</a>, an island kingdom strategy game for one to four players, by @arnoud.</li>
<li><a href="${APP_URL}/arcade/barca">Barca</a>, an open 3D Barcelona to cross by bike, by car, on foot or as a pigeon.</li>
<li><a href="${APP_URL}/arcade/home-for-christmas">Home for Christmas</a>, a run through the snow as a squirrel mum with three babies on her back.</li>
<li><a href="${APP_URL}/arcade/last-chad-standing">Last Chad Standing</a>, a fighting game with a ladder, one on one matches and a battle royale on an island.</li>
<li><a href="${APP_URL}/arcade/smashed">Smashed</a>, car combat racing with rockets, mines and a long way down.</li>
<li><a href="${APP_URL}/arcade/gods-eye">God's Eye</a>, a live spatial-intelligence globe where you can find the Riftn community across a 3D Earth.</li>
<li><a href="${APP_URL}/arcade/kings-gambit">Crownfall</a>, 3D chess beneath an eclipse, based on King's Gambit by Alex Nguyen.</li>
<li><a href="${APP_URL}/arcade/claude-of-duty">Riftoff</a>, a first-person shooter that generates every mesh, texture and sound on your machine as it loads.</li>
<li><a href="${APP_URL}/arcade/jungle-trail">Jungle Trail</a>, a walk through a procedurally generated rainforest, with no score and no timer.</li>
<li><a href="${APP_URL}/arcade/street-slayer">Street Slayer</a>, a side-scrolling beat 'em up down a neon-lit street, built for Riftn rather than found.</li>
<li><a href="${APP_URL}/arcade/trenchstar">Chartopia</a>, a trading floor you can walk, built out of forty live market screens.</li>
<li><a href="${APP_URL}/arcade/correspondence-chess">Correspondence Chess: Play A Friend At Your Own Pace</a></li>
<li><a href="${APP_URL}/arcade/poker">Poker: Hold'em And Omaha With Free Chips</a></li>
<li><a href="${APP_URL}/arcade/okey">Okey 101: Four Seats, Friends Or Bots</a></li>
<li><a href="${APP_URL}/arcade/chestard">Chestard: Roll, Drop, Clear the Row</a></li>
<li><a href="${APP_URL}/arcade/gratitude">Gratitude Pen Pals: Take Turns Being Grateful</a></li>
<li><a href="${APP_URL}/arcade/sillycoin">SillyCoin: Tap To Mine, Send To Friends</a></li>
<li><a href="${APP_URL}/arcade/playcoins">PlayCoins: Make Your Own Play Coin</a></li>
<li><a href="${APP_URL}/arcade/streamwich">StreamWich: Stream To Earn Arcade Coins</a></li>
<li><a href="${APP_URL}/arcade/splurge">Splurge</a></li>
<li><a href="${APP_URL}/arcade/spend">SPEND!</a></li>
</ul>`,
  },
  // The mini app store and its developer page. Individual apps are not
  // listed here: they live in the registry, and until the SSR function learns
  // them a shared /apps/<slug> link falls back to the store's card.
  'apps': {
    title: 'Riftn Apps: mini apps for Riftn',
    description: 'Mini apps built for Riftn by anyone: games, tools and more that open inside Riftn, already signed in, with sharing back to the feed.',
    heading: 'Riftn Apps',
    bodyHtml: `<p>Mini apps are web apps that open inside Riftn. You arrive already signed in, and anything worth sharing goes straight back to the feed. Every app shows its real web address, so you always know who you are dealing with.</p>
<p><a href="${APP_URL}/apps">Browse the apps</a> or <a href="${APP_URL}/apps/dev">build one</a>.</p>`,
  },
  'apps/dev': {
    title: 'Build a Riftn mini app',
    description: 'Build a mini app for Riftn: one script tag, sign in with Riftn, share to the feed. Check your manifest and preview your app in the real host.',
    heading: 'Build a Riftn mini app',
    bodyHtml: `<p>A Riftn mini app is any website plus one script tag. Add a manifest at /.well-known/dehub.json, or keep your Farcaster manifest, which Riftn reads as it is, and your app opens inside Riftn with the user already signed in.</p>
<p><a href="${APP_URL}/apps/dev">Check your manifest and launch your app</a>.</p>`,
  },
  'arcade/gods-eye': {
    title: "God's Eye | Riftn Arcade",
    description: 'Explore a live spatial-intelligence globe and, if you choose, place a deliberately approximate version of yourself among the Riftn community.',
    heading: "God's Eye: Find The Riftn Community On A Living 3D Earth",
    ...arcadeGameLd('/arcade/gods-eye.jpg'),
    bodyHtml: `<p>A live spatial-intelligence globe in the browser tab: flights, satellites, earthquakes and street traffic drawn over a 3D Earth you can spin, zoom and fly down into.</p>
<p>It is also the Riftn community on a map. Opting in places a deliberately approximate version of you on the globe, never your exact location, so you can see who else is out there. Nothing is placed until you choose to.</p>
<p>Built on the open-source <a href="https://github.com/bilawalsidhu/gods-eye-view" rel="nofollow">God's Eye View</a> (MIT). Needs a browser with WebGL 2 and hardware acceleration switched on.</p>
<p><a href="${APP_URL}/arcade/gods-eye">Open the globe</a> or <a href="${APP_URL}/arcade">see the whole arcade</a>.</p>`,
  },
  'arcade/kings-gambit': {
    title: 'Crownfall | Riftn Arcade',
    description: "Play Crownfall, 3D chess online, against the computer or with a friend. Based on King's Gambit by Alex Nguyen. Free, in your browser, no install.",
    heading: 'Crownfall: 3D Chess Beneath An Eclipse',
    ...arcadeGameLd('/arcade/kings-gambit.webp', 'Alex Nguyen'),
    bodyHtml: `<p>Challenge a player online, face the computer at three strengths, or share the board with a friend.</p>
<p>Based on the open-source <a href="https://github.com/alexngdev99/rork-medieval-3d-chess" rel="nofollow">King's Gambit</a> by Alex Nguyen (MIT). The original game is in the menu too.</p>
<p>Chess with an army behind every piece. Three rigged civilisations, the Ivory Kingdom, the Sun Empire and the Grande Armée, march, strike and fall across a marble board in four battlegrounds.</p>
<p>Full rules including castling, en passant and promotion; three engine strengths; a two-player hotseat; and an AI vs AI mode you can just sit and watch.</p>
<p><a href="${APP_URL}/arcade/kings-gambit">Play Crownfall</a> or <a href="${APP_URL}/arcade">see the whole arcade</a>.</p>`,
  },
  'arcade/claude-of-duty': {
    title: 'Riftoff | Riftn Arcade',
    description: 'Play Riftoff free in your browser: hide in tall grass and hunt walking machines in a ruined green city. Six solo modes and online rooms for eight. No install.',
    heading: 'Riftoff: A Free Browser Shooter in an Overgrown City',
    ...arcadeGameLd('/arcade/riftoff-4.webp'),
    bodyHtml: `<p>A first-person shooter in a city that nature took back. Sneak through tall grass, hunt walking machines in six solo modes, or play online with up to eight players.</p>
<p>It is also hidden inside the War theme, where an arrow key offers to deploy you.</p>
<h2>Controls</h2>
<ul>
<li>Move with W, A, S, D or the arrow keys. Look and shoot with the mouse.</li>
<li>Space jumps, Shift sprints and C crouches. Crouch in tall grass and the machines lose sight of you.</li>
<li>E dodges, G throws a ticking bomb, V strikes by hand and R reloads.</li>
<li>1 to 5 or Tab swap guns. F gives you adrenaline when it is charged. Escape pauses.</li>
<li>On a phone, move with the stick on the left, drag to look around and tap the buttons on the right.</li>
</ul>
<p><a href="${APP_URL}/arcade/claude-of-duty">Play Riftoff</a> or <a href="${APP_URL}/arcade">see the whole arcade</a>.</p>`,
  },
  'arcade/jungle-trail': {
    title: 'Jungle Trail | Riftn Arcade',
    description: 'Walk Jungle Trail on Riftn, a first-person walk through a procedurally generated rainforest with weather and a day cycle. No score, no timer, no install.',
    heading: 'Jungle Trail: A Procedural Rainforest Walk',
    ...arcadeGameLd('/arcade/jungle-trail.webp'),
    bodyHtml: `<p>A first-person walk through a procedurally generated rainforest, a hundred thousand plants, weather and a day cycle, all grown on your machine before the first frame. No score, no timer, nothing to beat.</p>
<p>It is also hidden inside the Jungle theme, where the background you are already looking at pushes forward and becomes the game.</p>
<p><a href="${APP_URL}/arcade/jungle-trail">Walk the trail</a> or <a href="${APP_URL}/arcade">see the whole arcade</a>.</p>`,
  },
  'arcade/love-lock-bridge': {
    // Unlisted while it is tested: the link unfurls with its own card, but
    // the page is noindex, is not in the sitemap and the grid copy does not
    // link it. See UNLISTED_ARCADE_GAMES in src/config/arcade-games.ts.
    noindex: true,
    title: 'Love Lock Bridge | Riftn Arcade',
    description: 'Walk Love Lock Bridge on Riftn, a first-person stroll across a gilded bridge through rose gardens, river mist and Paris terraces. Write a message and leave your lock.',
    heading: 'Love Lock Bridge: Leave A Lock Above The Clouds',
    ...arcadeGameLd('/arcade/love-lock-bridge.webp'),
    bodyHtml: `<p>A first-person walk across a gilded bridge through rose gardens, a river and lake, Paris terraces and drifting cloud. Choose a spot on either golden railing, write up to 64 characters and leave your lock.</p>
<p>Walk with WASD or the arrow keys and drag to look. On a phone, hold the on-screen arrows or tap the paving to walk.</p>
<p><a href="${APP_URL}/arcade/love-lock-bridge">Walk the bridge</a>.</p>`,
  },
  'arcade/correspondence-chess': {
    title: 'Correspondence Chess With Friends | Riftn Arcade',
    description: 'Challenge a friend to chess on Riftn and take up to a week per move. You get a notification when it is your turn. Free, in your browser and the Riftn app.',
    heading: 'Correspondence Chess: Play A Friend At Your Own Pace',
    ...arcadeGameLd('/og/arcade-correspondence-chess.jpg'),
    bodyHtml: `<p>Chess the slow way. Challenge a friend by username, or post an open challenge anyone can take, and pick 1, 2, 3, 5 or 7 days per move.</p>
<p>The board waits for you. When your opponent moves you get a notification, and a reminder when a move is close to running out. Offer a draw, resign, or share the game link so others can follow along.</p>
<p><a href="${APP_URL}/arcade/correspondence-chess">Start a game</a> or <a href="${APP_URL}/arcade">see the whole arcade</a>.</p>`,
  },
  'arcade/poker': {
    title: 'Free Poker With Friends | Riftn Arcade',
    description: "Play Hold'em and Omaha with friends on Riftn. Free chips, table chat, tournaments and a shuffle you can check yourself. In your browser and the Riftn app.",
    heading: "Poker: Hold'em And Omaha With Free Chips",
    ...arcadeGameLd('/og/arcade-poker.jpg'),
    bodyHtml: `<p>Open a room for up to six people, pick Hold'em or four-card Omaha, and set the blinds. Talk in the table chat, send a voice note, or start a tournament with re-entries. You can also practice with bots.</p>
<p>Chips are free and only for fun. They can't be bought, sold or cashed out. The deck is locked before every player's device adds a random number to the shuffle, and anyone at the table can check the hand afterwards. The rules and the shuffle are open source.</p>
<p><a href="${APP_URL}/arcade/poker">Find a table</a> or <a href="${APP_URL}/arcade">see the whole arcade</a>.</p>`,
  },
  'arcade/okey': {
    title: 'Okey 101 With Friends | Riftn Arcade',
    description: 'Play Okey 101 with friends on Riftn. Open a table, lock it with a password, and bots fill any empty seat. Free, in your browser and the Riftn app.',
    heading: 'Okey 101: Four Seats, Friends Or Bots',
    ...arcadeGameLd('/og/arcade-okey.jpg'),
    bodyHtml: `<p>The classic tile game for four. Open a table and share the invite, lock it with a password for friends only, or start straight away and let bots take the empty seats. Anyone who joins later takes over a bot's seat.</p>
<p>Open with runs and sets worth 101 points or five pairs, add to any group on the table, and throw your last tile to win the round. The lowest total wins. Just for fun, no money involved.</p>
<p><a href="${APP_URL}/arcade/okey">Find a table</a> or <a href="${APP_URL}/arcade">see the whole arcade</a>.</p>`,
  },
  'arcade/sillycoin': {
    title: 'SillyCoin Mining Simulator | Riftn Arcade',
    description: 'Tap to mine SillyCoins, buy a bigger pick and auto-miners, and send coins to friends on Riftn. Just for fun: SillyCoins have no value. Free in your browser and the Riftn app.',
    heading: 'SillyCoin: Tap To Mine, Send To Friends',
    ...arcadeGameLd('/og/arcade-sillycoin.jpg'),
    bodyHtml: `<p>An idle clicker game. Tap the coin to mine SillyCoins, then spend them on a bigger pick for more coins per tap, or on auto-miners that keep digging while you are away, for up to 8 hours.</p>
<p>Send SillyCoins to anyone on Riftn by their username, with a short note, and see who has mined the most on the top 10. SillyCoins are just for fun and have no value: no blockchain, no token, nothing to buy or cash out.</p>
<p><a href="${APP_URL}/arcade/sillycoin">Start mining</a> or <a href="${APP_URL}/arcade">see the whole arcade</a>.</p>`,
  },
  'arcade/streamwich': {
    title: 'StreamWich: Coins For Streaming | Riftn Arcade',
    description: 'Earn a coin every second you stream on Riftn. Buy boosts, skins and snacks for your stream pet, and send coins to friends. Just for fun: coins have no value. Free on Riftn.',
    heading: 'StreamWich: Stream To Earn Arcade Coins',
    ...arcadeGameLd('/og/arcade-streamwich.jpg'),
    bodyHtml: `<p>An idle game for streamers. Every second you are live on Riftn earns a StreamWich coin, times your boosts. The server counts it from your stream's own start and end and pays you every minute, with a live meter on your stream, while at least one other person is watching. New streamers earn for their first 10 hours live even with nobody there.</p>
<p>Spend coins on boosts (a better mic, a ring light, a 4K camera, a snack crew, a studio), four skins for the game (Classic, Paper, Neon, Synthwave) and snacks for your stream pet, or send them to anyone on Riftn. StreamWich coins are just for fun and have no value: no blockchain, no token, nothing to buy or cash out.</p>
<p><a href="${APP_URL}/arcade/streamwich">Open StreamWich</a> or <a href="${APP_URL}/arcade">see the whole arcade</a>.</p>`,
  },
  'arcade/playcoins': {
    title: 'PlayCoins: Make Your Own Play Coin | Riftn Arcade',
    description: 'Make your own play coin on Riftn with a name, a symbol and a generated coin picture. Mine it like SillyCoin, send it to friends and climb the most held board. Just for fun: PlayCoins have no value.',
    heading: 'PlayCoins: Make Your Own Play Coin',
    ...arcadeGameLd('/og/arcade-playcoins.jpg'),
    bodyHtml: `<p>Pick a name and a symbol, shuffle the coin picture until you like it, and your PlayCoin is ready. It plays like SillyCoin: tap to mine, buy upgrades and auto-miners that dig while you are away, and send coins to anyone on Riftn.</p>
<p>The PlayCoins wallet keeps your SillyCoins, StreamWich coins and every PlayCoin you hold in one place, apart from your real wallet, with a board of the most held coins. One coin per person. PlayCoins are just for fun and have no value: no blockchain, no token, nothing to buy or cash out.</p>
<p><a href="${APP_URL}/app/playcoins">Make your PlayCoin</a> or <a href="${APP_URL}/arcade">see the whole arcade</a>.</p>`,
  },
  'arcade/gratitude': {
    title: 'Gratitude Pen Pals | Riftn Arcade',
    description: 'A turn-based game for two: take turns saying what you are grateful for, with 1 to 7 days per turn. No repeats, and whoever runs out of ideas before their turn time is up loses. Free on Riftn.',
    heading: 'Gratitude Pen Pals: Take Turns Being Grateful',
    ...arcadeGameLd('/og/arcade-gratitude.jpg'),
    bodyHtml: `<p>Invite a friend by their username, or post an open invite anyone can take. You write one thing you are grateful for, they answer with theirs, and it goes back and forth. Pick 1, 2, 3, 5 or 7 days per turn, and get a notification when it is your turn.</p>
<p>No repeats: every new line is checked against everything already said in the game, so the same blessing in other words is turned away and you get to try again. Whoever runs out of ideas before their turn time is up hands the win to the other player. Only the two players can read the game.</p>
<p><a href="${APP_URL}/arcade/gratitude">Start a game</a> or <a href="${APP_URL}/arcade">see the whole arcade</a>.</p>`,
  },
  'music/binary-metal': {
    title: 'Binary Metal: turn text into a metal riff | Riftn',
    description: 'Type anything and hear it as heavy metal. Every letter becomes binary, every 0 an open string and every 1 the first fret, with drums and bass to match. Download WAV or MP3, free.',
    heading: 'Binary Metal: Text to Metal Riff',
    jsonLdType: 'WebApplication',
    jsonLdExtra: {
      image: `${APP_URL}/og/music-binary-metal.jpg`,
      applicationCategory: 'MultimediaApplication',
      operatingSystem: 'Any',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    },
    bodyHtml: `<p>Type a word, a name or a whole sentence. Every letter becomes its 8-bit binary code and plays as one bar of eight notes: on the low string, 0 is the open string and 1 is the first fret. The bass doubles the guitar, the kick drum follows the 1s and the snare keeps the beat.</p>
<p>Pick Thrash, Doom, Blast or Groove, set the tempo and the tuning, and turn on power chords. Watch the binary and the guitar tab light up as it plays, then download the riff as WAV or MP3 or post it to your feed. It is all made in your browser and in the Riftn app, and nothing is uploaded unless you post it.</p>
<p><a href="${APP_URL}/music/binary-metal">Make a riff</a> or <a href="${APP_URL}/music">listen to Riftn Music</a>.</p>`,
  },
  'arcade/faultline': {
    title: 'Faultline Crystal Puzzle | Riftn Arcade',
    heading: 'Faultline',
    description: 'Drop crystal pairs, join four matching colours, and score chain reactions on a custom grid.',
    ...arcadeGameLd('/og/arcade-faultline.jpg'),
    bodyHtml: `<p>Choose your grid, rotate the falling pair and join four crystals of one colour. When a group breaks, the crystals above fall and can start another chain.</p>`,
  },
  'arcade/tide-crown': {
    title: 'Tide Crown Strategy Game | Riftn Arcade',
    heading: 'Tide Crown',
    description: 'Build an island kingdom, train knights and sail to new shores. Play up to four computer rivals or pass one screen between four friends. Free, by arnoud.',
    ...arcadeGameLd('/arcade/tide-crown-2.jpg'),
    bodyHtml: `<p>Start with one city and one knight. Claim gold, iron, wheat and fish, grow your cities, build walls and ships, and settle the outer isles. Play a random map or draw your own.</p>
<p>Capture every rival city, or lead on points after 60 rounds. New here? The game has a guided preview and a full manual. Made by @arnoud, a member of the Riftn community.</p>`,
  },
  'arcade/barca': {
    title: 'Barca, Ride All of Barcelona | Riftn Arcade',
    heading: 'Barca',
    description: 'Ride a bike, drive a car, walk or fly as a pigeon through all of Barcelona in 3D. A free open city game in your browser on Riftn.',
    ...arcadeGameLd('/arcade/barca-3.webp'),
    bodyHtml: `<p>Barca puts the whole of Barcelona in your browser: its streets, squares and landmarks, with people, traffic and weather. Pull a wheelie by the Arc de Triomf, drive down to the beach, or see the city from above as a pigeon.</p>
<p>It needs a strong gaming computer with a keyboard or a gamepad. The first load can take a few minutes, and the menu has a switch for a lighter city. Nothing to install. Built on Volta by Joan Cabezas and contributors, with map data © OpenStreetMap contributors.</p>`,
  },
  'arcade/home-for-christmas': {
    title: 'Home for Christmas, a Squirrel Run | Riftn Arcade',
    heading: 'Home for Christmas',
    description: 'Run, jump and glide through a snowy night as a squirrel mum, and get your three babies to the Christmas tree. A free 3D browser game on Riftn.',
    ...arcadeGameLd('/arcade/home-for-christmas.webp'),
    bodyHtml: `<p>A squirrel mum has three babies on her back and one night to get them home. Run through the storm, dodge the owl, cross thin ice, outrun an avalanche and glide over the rooftops to the tree. Catch your babies when they slip.</p>
<p>It never ends, and every night is harder. Steer with the arrow keys, press Space to jump and hold it to glide. On a phone, drag to steer and swipe up to jump. Nothing to install.</p>`,
  },
  'arcade/last-chad-standing': {
    title: 'Last Chad Standing, Fighting Game | Riftn Arcade',
    heading: 'Last Chad Standing',
    description: 'Fight one on one or drop onto an island and be the last one standing. Nine fighters, each with their own moves. A free 3D browser game on Riftn.',
    ...arcadeGameLd('/arcade/last-chad-standing-3.webp'),
    bodyHtml: `<p>Pick one of nine fighters, from a boxer to a masked high flyer, and learn their punches, kicks, throws and special move. Climb the ladder alone, or play one on one against a friend.</p>
<p>In the battle royale you drop onto an island and the last one on their feet wins. Play online with up to sixteen people, where every fighter is equally strong. Nothing to install.</p>`,
  },
  'arcade/smashed': {
    title: 'Smashed, Car Combat Racing | Riftn Arcade',
    heading: 'Smashed',
    description: 'Race armed cars, smash your rivals off the road and be the last one running. Ten cars, sixteen weapons and five tracks. A free 3D browser game on Riftn.',
    ...arcadeGameLd('/arcade/smashed.webp'),
    bodyHtml: `<p>Four cars, one road and a weapon on every roof. Fire rockets, drop mines, shove rivals over the edge and keep up with the pack. The last car running wins the round.</p>
<p>Pick from ten cars and sixteen weapons, then race along a coast road, over an ice field, through a gorge, round a volcano island and across a frozen valley full of shortcuts. Play alone, or up to four on one screen. Nothing to install.</p>`,
  },
  'arcade/chestard': {
    title: 'Chestard Dice Drop Game | Riftn Arcade',
    description: 'Roll the die and drop a checker into that column. Fill the bottom row to clear it, Tetris style, and do not let any column reach the top. A free retro arcade game on Riftn with a top 10.',
    heading: 'Chestard: Roll, Drop, Clear the Row',
    ...arcadeGameLd('/og/arcade-chestard.jpg'),
    bodyHtml: `<p>Six columns, nine rows and one die. Every roll drops a checker into the column the die shows. When the bottom row is full it clears, everything above falls one row and you score a line bonus. Every cleared line also raises your points per drop.</p>
<p>If any column fills to the top, the game is over. Every die is rolled fairly by the server, so the top 10 is real games. Play in your browser or the Riftn app, with chip-tune sound effects you can switch off.</p>
<p><a href="${APP_URL}/arcade/chestard">Play Chestard</a> or <a href="${APP_URL}/arcade">see the whole arcade</a>.</p>`,
  },
  'arcade/splurge': {
    title: 'Splurge | Riftn Arcade',
    description: 'Get a fictional budget in your local currency, dream up what to buy and do it again in Modern or CRT.',
    heading: 'Splurge',
    ...arcadeGameLd('/og/arcade-splurge.jpg'),
    bodyHtml: `<p>What would you buy with a random budget? Type your answer and press Enter to get a new amount. Switch between Modern and an amber CRT display, and sign in to save your private spending log across web and app.</p>
<p><a href="${APP_URL}/arcade/splurge">Play Splurge</a> or <a href="${APP_URL}/arcade">see the whole arcade</a>.</p>`,
  },
  'arcade/spend': {
    title: 'SPEND! | Riftn Arcade',
    description: 'Roll the die and dream up a purchase. Play by correspondence, at a live table, or against the computer.',
    heading: 'SPEND!',
    ...arcadeGameLd('/og/arcade-spend.jpg'),
    bodyHtml: '<p>Play Jesse Cochran’s board game. Roll the die, move around the board and think of a different purchase each turn. All purchases use imaginary money.</p>',
  },
  'arcade/street-slayer': {
    title: 'Street Slayer | Riftn Arcade',
    description: "Play Street Slayer on Riftn, a side-scrolling beat 'em up down a neon-lit street, with three fighters and a boss. Free, in your browser, no install.",
    heading: "Street Slayer: A Neon-Street Beat 'Em Up",
    ...arcadeGameLd('/arcade/street-slayer-2.webp'),
    bodyHtml: `<p>A side-scrolling beat 'em up down a neon-lit street: pick one of three fighters, Mike, Indi or Lerone, then punch, kick and throw your way through everything the block sends at you.</p>
<p>The only game in the arcade that was not found: it was commissioned for Riftn and built by Studio Shook Pixel, so it exists nowhere else. Arrows or WASD to move, Z to jump, four attack keys, and a full set of on-screen controls on a touchscreen.</p>
<p><a href="${APP_URL}/arcade/street-slayer">Play Street Slayer</a> or <a href="${APP_URL}/arcade">see the whole arcade</a>.</p>`,
  },
  'arcade/trenchstar': {
    title: 'Chartopia | Riftn Arcade',
    description: 'The mother of all arenas. Trade like a time traveller with dozens of screens. Enjoy live feeds from Binance, Dexscreener or any thing you want from videos, to browser tabs and all between.',
    heading: 'Chartopia: A Trading Floor Built Out Of Live Markets',
    ...arcadeGameLd('/arcade/trenchstar-2.webp'),
    bodyHtml: `<p>The mother of all arenas. Trade like a time traveller with dozens of screens. Enjoy live feeds from Binance, Dexscreener or any thing you want from videos, to browser tabs and all between.</p>
<p>Drag any screen to move it, drop it on another to swap them, and put a chart, a heatmap, a live web page or your own tab on any panel. Pick a character and walk the floor, or stay at the desk and fly the camera.</p>
<p><a href="${APP_URL}/arcade/trenchstar">Take the desk</a> or <a href="${APP_URL}/arcade">see the whole arcade</a>.</p>`,
  },
  'guide': {
    title: 'Riftn Guide | Visual Walkthrough of the App',
    description: 'A visual walkthrough of Riftn: feeds, messaging, wallet, staking, governance and more. See every screen and learn how the decentralized social platform works.',
    heading: 'Riftn Guide',
    bodyHtml: `<p>A screen-by-screen walkthrough of the Riftn app: the home feed, video and shorts, messaging, the wallet, staking, governance and the creator tools.</p>
<h2>What the guide covers</h2>
<p>It starts where a new account starts: signing in with an email, a social account, a passkey or a wallet, and the wallet Riftn creates for you with gas sponsored so the first follow, reaction and tip cost nothing. From there it walks the home feed and its filters, the video, shorts and music lanes, and the post composer, including what minting a post on-chain does and why it is optional.</p>
<p>The second half is the parts people ask about: direct messages and group chats, live audio Stages, the wallet and how tokens moves in and out of it, staking for a badge and what each badge unlocks, and the governance page where token holders vote on what gets built. Each screen is shown as it looks in the app, with the controls labelled.</p>
<p><a href="${APP_URL}/guide">Open the full visual guide</a> or start with the <a href="${APP_URL}/docs">documentation</a>.</p>`,
  },
  'square': {
    title: 'Town Hall Square: Walk In and Host in Live 3D | Riftn',
    description: 'Walk into a live 3D square with up to 1,000 people. Go inside the Town Hall, take a seat, or turn your camera on and host as a giant hologram.',
    heading: 'Town Hall Square',
    bodyHtml: `<p>Town Hall Square is a live 3D place on Riftn. Walk in from your browser or the app, stand with other people, and listen to whoever is talking near you.</p>
<h2>Listen in</h2>
<p>Several town halls run at once, each on its own corner of the square. You hear the one you are standing at, and you can jump between them from the bar at the top. Up to 1,000 people share one square, and a second one opens when it fills up.</p>
<h2>Host from your camera</h2>
<p>Any free corner is yours. Step up, name your town hall and go live: you appear over the crowd as a giant hologram. Only you are shown, and the room behind you never leaves your device.</p>
<h2>Take part</h2>
<p>Chat with everyone in the square, wave, clap and dance, and change your look whenever you like. Listening needs no account.</p>`,
  },
  // The download page. It leads with the app for the visitor's device
  // (Windows .exe, Mac .dmg, Linux AppImage, Android APK, iPhone App Store);
  // /apk is its older address and keeps its own canonical. Every file is a
  // GitHub release asset reached through `releases/latest/download/<name>`, so
  // a new build needs no deploy: desktop builds come from desktop/ via
  // .github/workflows/desktop-app.yml, the APK from riftn-mobile (~205 MB,
  // past the 25 MiB per-file ceiling on Workers static assets).
  'download': {
    title: 'Download Riftn for Windows, Mac, Linux, Android and iPhone',
    description: 'Get the Riftn app for your device: Windows, Mac and Linux apps, the Android APK or Google Play, and the App Store for iPhone. Open source, user-owned social media.',
    heading: 'Download Riftn',
    // A WebPage about the apps, not a SoftwareApplication: Google's Software
    // App result requires an aggregateRating or review, we have neither, and
    // without one Search Console lists the page as an invalid item.
    jsonLdExtra: {
      alternateName: 'Riftn desktop app',
      significantLink: 'https://github.com/Riftn/riftn-web/releases/latest/download/Riftn-Setup-x64.exe',
      about: { '@type': 'Thing', name: 'Riftn', sameAs: ['https://play.google.com/store/apps/details?id=io.dehub.mobile', 'https://apps.apple.com/app/id6770382811'] },
    },
    bodyHtml: `<p>Get Riftn on every device, straight from us. The page picks the right download for the device you open it on.</p>
<h2>Windows</h2>
<p><a href="https://github.com/Riftn/riftn-web/releases/latest/download/Riftn-Setup-x64.exe">Download Riftn for Windows</a>, Windows 10 and 11, 64-bit. Work computer? Get the <a href="https://github.com/Riftn/riftn-web/releases/latest/download/Riftn-x64.msi">.msi installer</a>.</p>
<h2>Mac</h2>
<p><a href="https://github.com/Riftn/riftn-web/releases/latest/download/Riftn-mac-universal.dmg">Download Riftn for Mac</a>, macOS 10.15 or later, Apple silicon and Intel.</p>
<h2>Linux</h2>
<p><a href="https://github.com/Riftn/riftn-web/releases/latest/download/Riftn-x86_64.AppImage">Download the Riftn AppImage</a>, or the <a href="https://github.com/Riftn/riftn-web/releases/latest/download/Riftn-amd64.deb">.deb for Ubuntu and Debian</a>.</p>
<h2>Android</h2>
<p><a href="https://github.com/Riftn/riftn-mobile/releases/latest/download/dehub.apk">Download the Riftn APK</a>, Android 8 and up, or get it <a href="https://play.google.com/store/apps/details?id=io.dehub.mobile">on Google Play</a>.</p>
<h2>iPhone and iPad</h2>
<p>Get Riftn <a href="https://apps.apple.com/app/id6770382811">on the App Store</a>.</p>`,
  },
  // Direct APK download. The file itself is a GitHub release asset (~205 MB,
  // well past the 25 MiB per-file ceiling on Workers static assets), reached
  // through `releases/latest/download/dehub.apk` so a new upload needs no
  // deploy. Version and size are the SPA's fallback strings — the live page
  // reads both from the releases API, but a crawler runs no JS, so these are
  // what a share card and a search result will carry.
  'apk': {
    title: 'Get the Riftn App: Desktop and Android APK',
    description: 'Install Riftn on your computer in one click, or skip the stores and get the latest Android build as a direct APK. Open source, user-owned social media.',
    heading: 'Get the Riftn App',
    // A WebPage about the app, not a SoftwareApplication: Google's Software
    // App result requires an aggregateRating or review, the APK has neither,
    // and without one Search Console lists the page as an invalid item.
    jsonLdExtra: {
      alternateName: 'Riftn APK',
      significantLink: 'https://github.com/Riftn/riftn-mobile/releases/latest/download/dehub.apk',
      about: { '@type': 'Thing', name: 'Riftn for Android', sameAs: 'https://play.google.com/store/apps/details?id=io.dehub.mobile' },
    },
    bodyHtml: `<p>Skip the stores and get the latest version of Riftn right here, straight from us, no store account and no waiting on a review queue.</p>
<h2>On your computer</h2>
<p>Install Riftn as a desktop app on Windows, Mac, Linux or ChromeOS. It opens in its own window and updates itself every time Riftn ships.</p>
<h2>On Android</h2>
<p><a href="https://github.com/Riftn/riftn-mobile/releases/latest/download/dehub.apk">Download the Riftn APK</a>, Android 8 and up. Allow installs from your browser when Android asks.</p>
<p>Prefer the store? Riftn is also <a href="https://play.google.com/store/apps/details?id=io.dehub.mobile">on Google Play</a>.</p>`,
  },
  // The streamer landing page, and where affiliates send streamers
  // (/r/<CODE>?to=/stream). Copy and FAQ come from src/lib/streamer-page.js,
  // which StreamPage.tsx renders too. It reuses the creators card rather than
  // carrying art of its own.
  'stream': {
    title: STREAM_PAGE.title,
    description: STREAM_PAGE.description,
    heading: STREAM_PAGE.heading,
    og: 'creators',
    extraJsonLd: [streamFaqLd()],
    bodyHtml: `<p>${STREAM_PAGE.intro}</p>
<ol>${STREAM_PAGE.setup.map(step => `<li>${step}</li>`).join('')}</ol>
<p><a href="https://riftn.com/guides/how-to-stream-on-riftn">${STREAM_PAGE.setupLabel}</a></p>
<ul>${STREAM_PAGE.proof.map(({ value, label }) => `<li><strong>${value}</strong> ${label}</li>`).join('\n')}</ul>
${STREAM_PAGE.reasons.map(({ title, body }) => `<h2>${title}</h2>\n<p>${body}</p>`).join('\n')}
<h2>Get started</h2>
<ul><li><a href="${STREAM_LINKS.start}">Start streaming on Riftn</a></li>
<li><a href="${STREAM_LINKS.migrate}">Import your YouTube channel</a></li>
<li><a href="${STREAM_LINKS.affiliate}">Get your invite link</a></li></ul>
<h2>Frequently asked questions</h2>
${STREAM_PAGE.faq.map(({ q, a }) => `<h3>${q}</h3>\n<p>${a}</p>`).join('\n')}
<p>Coming from TikTok? Read <a href="${STREAM_LINKS.tiktokGuide}">the UK creator guide to leaving TikTok</a> and <a href="${STREAM_LINKS.liveGuide}">Web3 live streaming: a decentralised Twitch alternative</a>.</p>`,

  },

  // The "Riftn app" brand query. Copy and structured data come from
  // src/lib/dehub-app-page.js, which DehubAppPage.tsx renders too. A WebPage
  // about the app, like /apk, plus FAQPage for its questions. No card of its
  // own in public/og: it shares the brand card (SHARE_IMAGE).
  'dehub-app': {
    title: DEHUB_APP_PAGE.title,
    description: DEHUB_APP_PAGE.description,
    heading: DEHUB_APP_PAGE.heading,
    og: 'brand',
    jsonLdExtra: RIFTN_APP_IDENTITY,
    extraJsonLd: [dehubAppFaqLd()],
    // The copy is fixed text from the shared module, so it goes in unescaped
    // like every other bodyHtml here; build-public-locales.mjs evaluates this
    // table to build the translated variants.
    bodyHtml: `${DEHUB_APP_PAGE.intro.map((p) => `<p>${p}</p>`).join('\n')}
<h2>Download Riftn</h2>
<ul><li><a href="${DEHUB_APP_LINKS.googlePlay}">Riftn on Google Play</a> for Android</li>
<li><a href="${DEHUB_APP_LINKS.appStore}">Riftn on the App Store</a> for iPhone</li>
<li><a href="${DEHUB_APP_LINKS.web}">Open Riftn in your browser</a>, no install needed</li>
<li><a href="${DEHUB_APP_LINKS.apk}">Download the Riftn APK</a> for Android without Google Play</li></ul>
<h2>Frequently asked questions</h2>
${DEHUB_APP_PAGE.faq.map(({ q, a }) => `<h3>${q}</h3>\n<p>${a}</p>`).join('\n')}
<p>Want the full picture? <a href="${DEHUB_APP_LINKS.whatIsDehub}">What is Riftn?</a> covers the platform in depth.</p>`,
  },

  // The moderation handbook, published. The page itself is an iframe around a
  // static document, so a crawler running no JS sees an empty shell — the copy
  // below is the only thing a search result or an unfurl will ever carry, and
  // it is deliberately the three golden rules rather than a summary of the
  // page, because those are the part anyone linking to it is arguing about.
  'admin-manual': {
    title: 'The Riftn Moderation Handbook',
    description: 'The rules our moderators work to, published in full. Only malicious actors get banned, adult content is marked mature rather than deleted, and everything else is left to the community.',
    heading: 'The Riftn Moderation Handbook',
    jsonLdType: 'TechArticle',
    jsonLdExtra: {
      inLanguage: 'en',
      isAccessibleForFree: true,
      about: 'Content moderation policy',
    },
    bodyHtml: `<p>Riftn is community owned and community run, so the rules its moderators work to are not an internal document. This is the handbook they read and sign before they can moderate anything, published in full.</p>
<p>Three golden rules outrank everything else in it:</p>
<ol>
<li>Only malicious actors get banned, people gaming the system or scamming users. Being disliked, wrong or unpopular is not a ban.</li>
<li>Adult or extreme content is marked mature, not deleted. It stays on the creator's profile; it just does not greet a stranger on the home page.</li>
<li>The only thing deleted without hesitation is child sexual abuse material. Everything else is left to community moderation.</li>
</ol>
<p><a href="${APP_URL}/admin-manual">Read the full handbook</a>.</p>`,
  },

  // The rest of SSR_STATIC_ROUTES, moved here from the Supabase fn's own
  // STATIC_ROUTES map. The fn deploys on its own track (`supabase functions
  // deploy ssr-seo`), not with the Cloudflare build, so edits to it sat unshipped
  // — /features (now /build) kept serving a product-tour blurb for weeks after the copy was
  // corrected in the repo, because only the merge happened. Rendered here, the
  // copy ships with the worker and can never drift from what was merged.
  //
  // Titles and descriptions are lifted from each page's SPA SEOHead so the two
  // UA variants match. They did not before: /music billed itself as "Riftn Music
  // — Web3 Songs & Radio" to crawlers and "Music — Listen & Discover on Riftn"
  // to people, and /jobs, /bridge, /glossary and /top-100 diverged the same way.
  // /creator, /feedbuilder, /affiliate and /premium have no SEOHead of their own yet,
  // so those four keep the fn's wording until the pages grow one.
  'build': {
    title: 'Build Riftn by talking to it | Riftn',
    description: 'Build Riftn by talking to it. Post ideas and bug reports as prompts, vote on what others asked for, and follow them from Queued to Shipped.',
    heading: 'Build: shape Riftn by talking to it',
    bodyHtml: `<p>Build is the Riftn community board: post ideas and bug reports as prompts, and vote on suggestions to help shape the roadmap.</p>
<ul>
<li><strong>Submit ideas &amp; bug reports</strong>: suggest features or report bugs with device details and attachments.</li>
<li><strong>Community voting</strong>: vote on requests to help prioritise what gets built next.</li>
<li><strong>Transparent roadmap</strong>: track requests across Open, Shipping and Shipped.</li>
<li><strong>Discussion</strong>: comment on requests and work through them with the community and the core team.</li>
</ul>`,
  },
  'creator': {
    title: 'Riftn Creator: Image, Video, Audio & 3D Studio',
    description: 'Create images, videos, audio and 3D assets. See the price before generating, save to your private library, and edit in your browser.',
    heading: 'Riftn Creator Studio',
    bodyHtml: `<p>Choose image, video, audio or 3D, enter a prompt and optionally attach reference media. Paid generations show a server quote and use tokens per job. Existing unspent payment receipts are reused before requesting another transfer.</p>
<ul>
<li>Image generation with Nano Banana, Gemini, FLUX and other available models.</li>
<li>Video generation with Kling, Veo, Seedance and other available models.</li>
<li>Music, speech, sound effects, dubbing and transcription through ElevenLabs. Music is paid; other audio tools require sign-in and have usage limits.</li>
<li>A private generation library shared with mobile, Creator Flow workflows, and an in-browser timeline editor.</li>
</ul>
<p>Choose a model in <a href="${APP_URL}/creator">Creator</a> to see its current per-job price before paying. A confirmed failed render restores its receipt amount for reuse; this is not an on-chain refund transfer.</p>`,
  },
  'editor': {
    title: 'Riftn Editor: In-Browser Video Editor',
    description: 'Cut, trim, and export videos in your browser. Multi-track timeline, audio waveforms, effects, and one-click publish to Riftn.',
    heading: 'Riftn Video Editor',
    bodyHtml: `<p>The Riftn Video Editor is a multi-track timeline that runs entirely in the browser. Import clips from your device or the Creator Studio, add music, subtitles, transitions and text, then publish to the feed as a video post or Short.</p>
<ul>
<li>Multi-track timeline with drag-and-drop trimming and audio waveforms.</li>
<li>Effects, transitions and adjustable colour filters.</li>
<li>Auto-generated subtitles with translation to 90+ languages.</li>
<li>Export to 1080p and publish in one click.</li>
</ul>`,
  },
  'feedbuilder': {
    title: 'Riftn Feed Builder: Personalize Your Feed',
    description: 'Tell Riftn what you want to see and build a feed that actually matches your taste. Personalization for Web3 social, in your own words.',
    heading: 'Riftn Feed Builder',
    bodyHtml: `<p>Riftn Feed Builder lets you type what you want to see, topics, creators, moods, chains, and reshapes the home feed in real time. Save prompts as tabs, switch between them, and refine as your interests change. No opaque algorithm, no engagement traps.</p>`,
  },
  'work': {
    title: 'Bounties: Post & Hunt Paid Tasks | Riftn',
    description: 'Browse open bounties on Riftn: social media tasks, clipping bounties and fixed-price contracts. Claim a bounty as a hunter and get paid in tokens or USDC.',
    heading: 'Riftn Work: Bounties',
    bodyHtml: `<p>Riftn Work is an on-chain marketplace for creator jobs. Post a bounty with a budget and criteria, receive submissions from creators worldwide, then release payment through the DeHubWork escrow contract on Base. Disputes are handled by community moderators.</p>
<ul>
<li><strong>Clipping</strong>: pay per verified view for short clips of streams or long-form video.</li>
<li><strong>Social tasks</strong>: pay for high-quality engagement across posts.</li>
<li><strong>Fixed-price contracts</strong>: hire creators for logos, video, translation and community work.</li>
</ul>`,
  },
  'usernames': {
    title: 'Username Marketplace: Buy & Sell Riftn Handles for tokens',
    description: 'Browse Riftn usernames for sale and buy one with tokens. Short, numeric and original handles, transferred on-chain the moment payment clears, or list your own.',
    heading: 'Riftn Username Marketplace',
    bodyHtml: `<p>Every Riftn profile lives at <strong>riftn.com/yourname</strong>, and there is only ever one of each. The username marketplace is where those handles change hands: search what is for sale, pay the holder directly in tokens, and the name moves to your account as soon as the transfer is confirmed on-chain.</p>
<h2>Buying a handle</h2>
<p>The asking price is quoted by Riftn, not by the browser, and the payment goes wallet-to-wallet, Riftn takes no cut and never holds your funds. Search a name you want and Riftn also tells you whether it is simply unclaimed, in which case you can take it for free instead of buying it.</p>
<h2>Selling yours</h2>
<p>You can list the handle you are currently using, at any price in tokens. You choose the name you move to before listing, so the swap is instant and settled the moment a buyer pays. Your posts, followers and wallet stay exactly where they are, only the handle moves.</p>`,
  },
  'affiliate': {
    title: 'Riftn Affiliate: Earn 20% Revenue Share',
    description: 'Refer creators to Riftn and earn 20% of the revenue they generate, plus 5% from second-tier invites. Transparent on-chain payouts.',
    heading: 'Riftn Affiliate Program',
    bodyHtml: `<p>Every Riftn user gets a personal referral link. When someone signs up through it and spends on Creator Studio credits, premium subscriptions or ads, you earn <strong>20% of that revenue</strong> for the lifetime of the account. Second-tier invites earn another <strong>5%</strong>. Payouts are made in tokens and are visible on-chain.</p>`,
  },
  'premium': {
    title: 'Riftn Extra: Premium Membership',
    description: 'Riftn without ads, a blue tick, timeline boosts, profile visitors and AI Tokens every month. Paid with Tokens.',
    heading: 'Riftn Extra',
    bodyHtml: `<ul>
<li>No ads in your feed.</li>
<li>A blue tick beside your name.</li>
<li>Timeline boosts every two weeks.</li>
<li>Profile visitors and the followers who engage most.</li>
<li>AI Tokens every paid month: 3,300 on Extra, 7,900 on Family, 33,300 on Extra Large.</li>
</ul>
<p>Extra is 4,990 Tokens a month, Family 11,990 for you and up to 5 people, Extra Large 50,000 for you and up to 20. 1,000 Tokens is $1. Plans renew from your Token balance and can be cancelled any time.</p>`,
  },
  'dao': {
    title: 'DAO Treasury: Fund Riftn and Earn a Say',
    description: 'The Riftn DAO treasury: one wallet anyone can send tokens to. See its live balance, who has contributed, and the share of the pool each contributor holds when the DAO decides how it is spent.',
    heading: 'Riftn DAO Treasury',
    bodyHtml: `<p>The DAO treasury is one pool that anyone can add tokens to from their Riftn balance. The page shows what it holds and who contributed. Contributions made on the Base and BNB chains before tokens moved in-app still count.</p>
<p>Each contributor holds a share of the pool equal to what they put in. That share is the weight their vote carries when the DAO decides how the treasury is spent, see <a href="${APP_URL}/governance">governance</a> for the proposals.</p>`,
  },
  'governance': {
    title: 'Governance: Vote on Community Proposals',
    description: "Participate in decentralized governance on Riftn. Submit proposals, vote with your staking badge weight, and shape the platform's future.",
    heading: 'Riftn Governance',
    bodyHtml: `<p>Token holders shape the Riftn roadmap. Any staker can open a proposal, new features, moderation rules, treasury spend or partnerships, and the community votes with staked token weight. Results are tallied on-chain and executed by the core team on approved proposals.</p>`,
  },
  'packs': {
    title: 'Emoji, Sticker & GIF Packs | Riftn',
    description: 'Custom emoji, sticker and GIF packs made by Riftn badge holders. Add any pack to your picker and use it in chats, comments and reactions.',
    heading: 'Emoji, Sticker & GIF Packs',
    bodyHtml: `<p>Packs are custom emoji, stickers and GIFs published by Riftn badge holders. Anyone can add a pack to their picker and use it in chats, comments and reactions. Staking for a badge unlocks creating your own: a Crab badge runs one pack of each kind, and every tier up to Megalodon adds more packs and more room in each.</p>
<p>Share a pack with its link and anyone who opens it can add it in one tap. <a href="${APP_URL}/stake">Get a badge</a> to start your own.</p>`,
  },
  'filters': {
    title: 'Filters people made | Riftn',
    description: 'Make your own filter for an event, a brand or just for fun, share the link, and use filters other people made on your Moments and video calls.',
    heading: 'Filters people made',
    bodyHtml: `<p>Make a filter in the Moment creator: name it, set its colours, add a wash, dark edges, a frame picture for your event or brand, and a face prop for video calls. Every filter is public and gets its own link, so anyone can try it on their own Moments.</p>
<p>Browse the most used and newest filters, or report one that breaks the rules.</p>`,
  },
  'nftmarket': {
    title: 'NFT Market: floors, offers and live sales | Riftn',
    description: 'Trade NFTs like a pro on Riftn: every collection with floor, 1-day change, top offer and volume, a live tape of sales, and sweep the cheapest listings in one go.',
    heading: 'Riftn NFT Market',
    bodyHtml: `<p>The NFT Market puts every collection in one table: floor price, the change over the hour, day, week or month, the best offer, volume, sales, owners and a floor line, with a live tape of sales, listings, offers and mints beside it. Star a collection to keep it in your watchlist.</p>
<p>Open a collection to see what is for sale, cheapest first, how many listings sit at each price and every open offer. Pick items one by one, or slide the sweep bar to buy the cheapest few in one go. Riftn Posts are pinned at the top and a sweep of them is a single wallet payment.</p>
<p><a href="${APP_URL}/nftmarket">Open the NFT Market</a> or <a href="${APP_URL}/fractions">see Fractions</a>.</p>`,
  },
  'debates': {
    title: 'Debates: find someone to argue the other side | Riftn',
    description: 'Pick a topic, take a side and challenge someone on the other side to a live debate on a Riftn Stage. Optional moderator, time limit and audience votes.',
    heading: 'Debates: Pick a Side, Find an Opponent',
    bodyHtml: `<p>Every debate is a topic with two sides, and each side shows the faces of the people ready to argue it. Put yourself on a side, or tap someone on the other side to challenge them. When they accept, a Stage is set up with you both as speakers, straight away or at a time you pick.</p>
<p>Each debate sets its own rules: a moderator to run it and keep time, a time limit, and audience votes on who won. Anyone can start a debate, and every debate has its own link to share.</p>
<p><a href="${APP_URL}/debates">See the debates</a> or <a href="${APP_URL}/stages">see live Stages</a>.</p>`,
  },
  // The Riftn TV app (Android TV, Google TV, Fire TV) and how to install it.
  // Copy mirrors en.json tvAppPage, which TvAppPage.tsx renders. The APK link
  // is written out (not TV_APK_URL): build-public-locales evaluates this table
  // on its own.
  'tv-app': {
    title: 'Riftn TV app for Android TV, Google TV and Fire TV | Riftn',
    description: 'Watch Riftn videos, lives, Stages and free TV channels on your television. Get the Riftn TV app for Android TV, Google TV and Fire TV in three steps.',
    heading: 'Riftn on your TV',
    jsonLdExtra: {
      significantLink: 'https://github.com/Riftn/riftn-tv/releases/latest/download/riftn-tv.apk',
      about: { '@type': 'Thing', name: 'Riftn TV for Android TV, Google TV and Fire TV' },
    },
    bodyHtml: `<p>Videos, Shorts, lives with chat, Stages and hundreds of free TV channels, made for your remote. No account needed to watch.</p>
<p><a href="https://github.com/Riftn/riftn-tv/releases/latest/download/riftn-tv.apk">Download the Riftn TV APK</a> for Android TV, Google TV and Fire TV.</p>
<h2>Install in 3 steps</h2>
<ol><li>Get the Downloader app by AFTVnews from your TV's app store. It's free.</li>
<li>Let Downloader install apps. On Fire TV: Settings, My Fire TV, Developer options, Install unknown apps. On Google TV and Android TV: Settings, Apps, Security &amp; restrictions, Unknown sources.</li>
<li>Open Downloader, type riftn.com/tvapk and press Go. Choose Install, then Open.</li></ol>
<h2>Sign in with your phone</h2>
<p>You can watch without an account. To follow, like and save, choose Sign in on the TV and enter the code it shows at <a href="${APP_URL}/link">riftn.com/link</a>.</p>
<h2>Questions</h2>
<h3>Is it on Google Play or Apple TV?</h3>
<p>Not yet. For now it installs from our own download on Android TV, Google TV and Fire TV. Apple TV is planned.</p>
<h3>My TV isn't Android. Can I still watch?</h3>
<p>Yes. Open <a href="${APP_URL}/tv">riftn.com/tv</a> in your TV's web browser for a light version made for remotes.</p>
<p>Want Riftn on your phone or computer? <a href="${APP_URL}/apk">Get the Riftn app</a>.</p>`,
  },
  'leaderboard': {
    title: 'Leaderboard: Top Creators & Earners',
    description: "See who's leading on Riftn. Track top holders, biggest tippers, most followed creators, and trending accounts across all time periods.",
    heading: 'Riftn Leaderboard',
    bodyHtml: `<p>The leaderboard ranks Riftn's biggest creators, tippers and token stakers across BNB Chain and Base. Snapshots are taken daily, and the top ranks unlock silhouette badges, profile overlays and larger platform rewards.</p>`,
  },
  // The engagement checker for X accounts. Copy mirrors en.json botCheckPage, which
  // BotCheckPage.tsx renders.
  'botcheck': {
    title: "Engagement checker: do an X account's likes match its replies? | Riftn",
    description: "Type any X handle or paste a post link and get a score from 0 (typical engagement) to 100 (unusual engagement), based on how the likes compare with supportive replies. Free.",
    heading: "Engagement checker",
    bodyHtml: `<p>See how the likes on a post compare with the replies that back it up.</p>
<h2>How the score works</h2>
<ul><li>It reads up to 6 recent posts with 200 or more likes, the 25 most liked replies on each, and up to 100 people who reposted.</li>
<li>The biggest part of the score is how many likes supportive replies get next to the likes on the post. Then come the number of supportive replies, reposters with new or near-empty accounts, and reposts.</li>
<li>Each number is ranked against posts with similar likes from 29 big accounts. It only adds to the score when it's more unusual than half of them.</li>
<li>Likes per view doesn't count against an account. A high number there just means strong engagement.</li></ul>
<p>This shows how the numbers compare, not why. X hides who liked a post, and accounts with a lot of critics can score high too.</p>
<p><a href="${APP_URL}/botcheck">Check an account</a></p>`,
  },
  // Meet people. Copy mirrors en.json meetPeople, which MeetPeoplePage.tsx renders.
  'meet': {
    title: 'Meet people and new members on Riftn',
    description: 'Say hello to new members and find people who like what you like. Swipe right to follow, left to skip.',
    heading: 'Meet people',
    bodyHtml: `<p>New members and people who like the same posts as you, one card at a time.</p>
<ul><li>Swipe right to follow.</li>
<li>Swipe left to skip.</li>
<li>Tap a card to open the profile.</li></ul>`,
  },
  // The Share to Riftn button. Copy mirrors en.json sharePage, which
  // SharePage.tsx renders.
  'share': {
    title: 'Share to Riftn button for your website | Riftn',
    description: 'Add a free Share to Riftn button to any website. One tap sends your page to a Riftn chat, a group or a new post. Copy the code. No account or key needed.',
    heading: 'Share to Riftn',
    bodyHtml: `<p>Add this button to your website. One tap sends your page to a Riftn chat, a group or a new post.</p>
<h2>How it works</h2>
<ol><li>Paste the code where you want the button.</li>
<li>A visitor taps it and picks a chat, a group or a new post.</li>
<li>Your link waits in the message box. Nothing is sent until they press send.</li></ol>
<h2>Use your own button</h2>
<p>Point any button or link at this address. On phones it opens the Riftn app if it is installed.</p>
<p><code>https://riftn.com/share?url=…&amp;text=…&amp;title=…</code></p>`,
  },
  // Rent a GPU and make Unreal games. Copy mirrors en.json gpuPage, which
  // GpuPage.tsx renders.
  'gpu': {
    title: "Rent a GPU and make Unreal Engine games in your browser | Riftn",
    description: "Make Unreal Engine games with nothing to install. Rent a GPU by the hour with your own network account and build your game from Riftn or your AI.",
    heading: "Make Unreal games with nothing to install",
    bodyHtml: `<p>Rent a GPU by the hour. It loads Unreal Engine, builds your game and sends you the files.</p>
<h2>How it works</h2>
<ol><li><strong>Connect a GPU network</strong><br>Vast.ai, RunPod or Akash. You pay the network in dollars from your own account. Riftn adds no fee.</li>
<li><strong>Connect Unreal Engine</strong><br>Epic gives the engine free to people who link GitHub to their Epic account. Your machine loads it with your access.</li>
<li><strong>Rent and build</strong><br>Pick a GPU and the hours. Make a project, build it, see a picture and download a Linux version of your game.</li></ol>
<h2>Let your AI build it</h2>
<p>Connect Claude, Cursor or another app to Riftn and switch on GPUs. Then say what game you want.</p>
<h2>Free pictures</h2>
<p>Concept art and textures, drawn free by volunteers with AI Horde. It can take a while. Pictures are shared publicly with AI Horde.</p>
<p>Unreal is a trademark of Epic Games. Riftn is not affiliated with Epic Games.</p>
<p><a href="${APP_URL}/gpu">Rent a GPU</a></p>
<p><a href="${APP_URL}/connect">Connect your AI</a></p>`,
  },
  // The podcast partner kit. Copy mirrors en.json podcastersPage, which
  // PodcastersPage.tsx renders.
  'podcasters': {
    title: 'Riftn for podcasters: post episodes, go live and grow your show | Riftn',
    description: 'Bring your podcast to Riftn. Post full episodes and clips, talk live with listeners on Stages, get paid by your audience and share your own invite link.',
    heading: 'Bring your podcast to Riftn',
    bodyHtml: `<p>Post full episodes and clips, talk live with your listeners and keep the audience you build. It's free to start.</p>
<h2>What Riftn gives your show</h2>
<ul><li><strong>Full episodes</strong><br>Upload episodes as audio or video. Listeners find them in Music, Videos and the feeds of everyone who follows you.</li>
<li><strong>Clips and Shorts</strong><br>Cut your best moments into short clips to reach people who haven't heard the show yet.</li>
<li><strong>Record live on Stages</strong><br>Open a live audio room, bring guests up to speak and take questions from listeners as you record.</li>
<li><strong>Get paid by listeners</strong><br>Listeners can tip you, join your paid plans or pay once to unlock an episode.</li>
<li><strong>Keep your audience</strong><br>Your feed is in time order, so the people who follow you see every episode you post.</li>
<li><strong>Have a say</strong><br>Ask for the tools your show needs on the Requests board. We build what creators ask for.</li></ul>
<h2>Start in 3 steps</h2>
<ol><li><strong>Make your profile</strong><br>Sign up free, then add your show's name, cover picture and a short bio with links to your other channels.</li>
<li><strong>Post episodes or clips</strong><br>Tap Create to upload a full episode as audio or video, or post a short clip.</li>
<li><strong>Share your invite link</strong><br>Put your own invite link in your show notes and tell listeners on air. You earn 20% of the revenue everyone who joins with it generates on Riftn.</li></ol>
<h2>Tell us what you need</h2>
<p>Missing something for your show? Post it on the Requests board. The team reads every request and replies there.</p>
<p><a href="${APP_URL}/podcasters">Make your free profile</a></p>
<p><a href="${APP_URL}/affiliate">See your invite stats</a></p>
<p><a href="${APP_URL}/build">Send us feedback</a></p>`,
  },
  // The Christmas Jackpot: 1,000 token entry, one winner, provably fair draw.
  // Copy mirrors en.json jackpotPage.
  'christmasjackpot': {
    og: 'jackpot',
    title: "The Christmas Jackpot: one winner takes it all | Riftn",
    description: "Enter the Riftn Christmas Jackpot for 1,000 tokens. One entry per account, one winner takes the whole pot at midnight on Christmas Day (CET). Provably fair draw, paid out automatically.",
    heading: "The Christmas Jackpot",
    bodyHtml: `<p>Everyone pays the same entry. At midnight on Christmas Day (CET) one person is drawn and takes the whole pot. No fees, nothing taken off.</p>
<h2>How it works</h2>
<ul><li>Entry is 1,000 tokens. One entry per account, and every player has the same chance.</li>
<li>100% of the pot goes to one winner. No fees.</li>
<li>Entries close at the draw time: 25 December, 00:00 CET.</li>
<li>The winner is paid automatically into their balance, and everyone gets a notification.</li>
<li>If the event is called off, every entry is paid back.</li></ul>
<h2>Provably fair</h2>
<p>Before anyone joined, a secret number was locked in and its sha256 fingerprint published. At the draw the player list is locked and its fingerprint published, then a public random number from the drand League of Entropy beacon, which nobody can know in advance, picks the winner. Anyone can redo the maths on the page.</p>
<p><a href="${APP_URL}/christmasjackpot">Open the Christmas Jackpot</a></p>`,
  },
  // Decentralized moderation: downvoted posts, hidden chat lines, bans and
  // community ban appeals. Copy mirrors en.json moderationPage.
  'moderation': {
    title: "Decentralized moderation: community votes on bans and downvotes | Riftn",
    description: "See every post the community voted down, every Public Chat line voted out and every banned account with its reason. Banned members can appeal and badge holders vote.",
    heading: "The community moderates Riftn",
    bodyHtml: `<p>Everything the community voted down and everyone who is banned, with the reason. Banned members can appeal, and badge holders decide.</p>
<h2>How it works</h2>
<ul><li>A post leaves public feeds when more people downvote it than like it and at least 2 accounts downvoted it. Its creator and their followers still see it.</li>
<li>A Public Chat line that 6 people downvote is hidden, and its author can't post in Public Chat for 7 days.</li>
<li>A banned member can appeal once at a time. The vote runs for 72 hours.</li>
<li>Anyone with a badge can vote. Votes count like proposals: Crab counts 1, each badge up adds 1, Megalodon counts 13. Only a badge you hold yourself votes.</li>
<li>The appeal passes if Unban has more votes and at least 10 people voted. Passing lifts the ban straight away.</li>
<li>If an appeal doesn't pass, you can appeal again after 30 days.</li>
<li>Only names, profile pictures and the reason given are shown. Never emails or private details.</li></ul>
<p><a href="${APP_URL}/moderation">Open the moderation page</a></p>`,
  },
  'top-100': {
    title: 'Top Assets: Live Prices for Stocks, Commodities & Crypto',
    description: 'Track live prices for gold, silver, oil, Tesla, Apple, Bitcoin, stocks, commodities and thousands of crypto assets on Riftn.',
    heading: 'Top Assets on Riftn',
    bodyHtml: `<p>Track live prices, 24h volume and sparkline charts for thousands of assets, crypto, equities and commodities, without leaving Riftn. Open any ticker for the full chart, add it to a watchlist, or share it straight to the feed as a post.</p>`,
  },
  'music': {
    title: 'Music: Listen & Discover on Riftn',
    description: 'Stream music, discover new artists, listen to live radio and watch music videos on Riftn, the decentralized open source media platform.',
    heading: 'Riftn Music',
    bodyHtml: `<p>Riftn Music hosts songs from independent Web3 artists, stream them free, tip in tokens, or collect a token-gated release. Build playlists, watch music videos, or tune into a 24/7 community radio station. Every play, tip and follow is recorded on-chain.</p>
<h2>For listeners</h2>
<p>Tracks play in a persistent player that keeps going while you browse the rest of Riftn, with a visualiser and a queue. Follow an artist to get their releases in your home feed, tip a track you like straight from the player, and add it to a playlist of your own. The radio channel plays continuously from the catalogue.</p>
<h2>For artists</h2>
<p>An audio post is a normal Riftn post: upload the track, add artwork and a description, and decide whether it is free, tipped, pay-per-play, or unlocked for badge holders and subscribers. Minting it on-chain gives you a permanent record of the release that you own wherever the platform goes. Plays, reactions and comments count on the post and toward your badge standing, like every other format here.</p>`,
  },
  'tv': {
    title: 'Live TV: Free Channels From Around the World',
    description: 'Watch free live TV channels from around the world on Riftn. News, sports, entertainment and more, streamed in the browser, no subscription needed.',
    heading: 'Riftn TV',
    bodyHtml: `<p>Riftn TV streams free live channels from around the world, news, sports and entertainment, alongside creator streams and curated shows. Picture-in-picture keeps playback going while you scroll, and you can tip in tokens straight from the player.</p>
<h2>What is on</h2>
<p>The guide is grouped by country and by genre, news, sport, film, music, kids, documentary, and every channel is a free, publicly available stream that plays in the browser with no account and no subscription. Creators who go live on Riftn appear alongside them, so a live stream from someone you follow sits in the same guide as a national broadcaster.</p>
<p>Playback works on the web and in the apps, with the player able to detach into a corner while you read the feed. A live creator stream can be tipped in tokens from the player, and it is kept afterwards as a normal video post on the creator's profile, with the chat that ran beside it.</p>`,
  },
  // Title and description are copied verbatim from CinemaPage's SEOHead — see
  // the note above MARKETING_PAGES about the two UA variants never diverging.
  'cinema': {
    title: 'Cinema | Where to Stream, Rent or Buy Any Film | Riftn',
    description: 'Find out where to stream, rent or buy any film or series, with live prices for your country. Riftn Cinema covers every major service in 140+ countries.',
    heading: 'Riftn Cinema',
    bodyHtml: `<p>Search any film or series and Riftn Cinema shows every legal way to watch it where you are, what it streams on, what a rental costs, and what it costs to own. Prices come back in your own currency.</p>
<h2>Rights are per country</h2>
<p>The same film can be included with a subscription in one country, a paid rental in another, and unavailable in a third. Cinema asks per territory rather than showing one global answer, so switching country re-checks availability and price.</p>`,
  },
  'glossary': {
    title: 'Glossary: Icons, Features & Web3 Terms',
    description: "Learn what every icon, button and feature means on Riftn. A complete guide to the platform's UI, Web3 terms, staking badges and more.",
    heading: 'Riftn Glossary',
    bodyHtml: `<p>Plain-English definitions for everything you meet on Riftn, every icon and button in the interface, plus the Web3 vocabulary behind them: wallets, gas, staking badges, bridges, escrow, on-chain tipping and Riftn tokens. Written for creators, not engineers.</p>`,
  },
  'compare': {
    title: 'Compare Riftn with YouTube, X, Twitch and more',
    description: 'Compare Riftn features with YouTube, X, Kick, Twitch, Facebook, Instagram, TikTok, Rumble, Mastodon, Bluesky and Farcaster. Sources and conditions included.',
    heading: 'Compare Riftn',
    bodyHtml: `<p>Compare publishing, live video and audio, creator income, communities, studio tools, ownership, automation, safety and entertainment across Riftn and eleven other platforms.</p><p>Choose a platform, search for a feature or browse every category. Each documented entry links to a first-party source. Conditional features and related products are distinguished from native capabilities. An unverified entry is a research gap, not a claim that a feature is absent.</p><p>Riftn web, Android and iOS capabilities differ. Crypto purchase and reward actions are unavailable in the iOS app. This growing research catalogue was reviewed on 27 October 2026.</p>`,
  },
  'agents': {
    title: 'AI Agents: Build & Manage Bots',
    description: 'Create and manage AI-powered agents on Riftn. Automate posting, engage with your audience, and integrate with the Riftn API.',
    heading: 'Riftn Agents',
    bodyHtml: `<p>Riftn Agents are configurable AI assistants that post on a schedule, reply to comments, moderate your community, curate feeds and report on growth. Start from a pre-built agent or build your own against the Riftn MCP server and API.</p>
<p>See <a href="${APP_URL}/connect">Connect</a> to wire Riftn into ChatGPT or Claude.</p>`,
  },
  'assistant': {
    title: 'AI Assistant: Chat, Generate Images & Video',
    description: "Chat with Riftn's AI assistant. Generate images, create videos, get web search results, and explore AI capabilities, all in one place.",
    heading: 'Riftn Assistant',
    bodyHtml: `<p>The Riftn Assistant is a chat interface into the whole Creator Studio. Ask it to draft a post, generate an image or video, translate captions, search the web or explain how Riftn tokens work, then publish the result without leaving the conversation.</p>`,
  },
  'creators': {
    title: 'Become a Creator',
    description: 'Apply to become a creator on Riftn, the open source, censorship resistant media platform.',
    heading: 'Become a Riftn Creator',
    bodyHtml: `<p>Apply for a creator account on Riftn and unlock uploads, monetization and the Creator Studio. Creators earn through pay-per-view, token-gated posts, tradable subscriptions, tips and ad-revenue sharing, all settled on-chain.</p>`,
  },
  'stake': {
    title: 'Stake tokens: Earn Rewards on Riftn',
    description: 'Stake tokens from the Riftn wallet to earn a share of a revenue-funded reward pool. Positions open and settle on-chain, with no lock-in.',
    heading: 'Stake tokens',
    bodyHtml: `<p>Staking puts a token balance to work inside Riftn. Positions are opened from the platform wallet, held on-chain, and rewards accrue from a pool funded by platform activity rather than by minting new supply.</p>
<h2>How staking works</h2>
<p>Choose an amount and confirm the transaction; the position then appears in your wallet. Rewards accumulate per epoch and can be claimed at any time, and unstaking returns the principal in full once the position closes.</p>
<h2>Rates are variable</h2>
<p>The rate depends on total staked supply and on platform revenue for the period. There is no fixed APY, no minimum return and no guarantee, and staking carries the ordinary risks of holding a volatile asset.</p>`,
  },
  // Frozen input for the versioned locale catalog. The live directory uses
  // jobsDirectoryCopy in buildMarketingHtml and localizePage.
  'jobs': {
    title: 'Careers: Join the Riftn Team',
    description: 'Join the team building the future of decentralized media. Explore open positions at Riftn and help shape Web3 social.',
    heading: 'Careers at Riftn',
    bodyHtml: `<p>Riftn is a small, distributed team building a decentralized creator network. Open roles span engineering, design, growth, community and moderation. If you care about Web3 and creator tools, we want to hear from you.</p>
<h2>How we work</h2>
<p>The whole product is open source, and the team works in the open too: changes ship through public pull requests, the roadmap is voted on by token holders through <a href="${APP_URL}/governance">governance</a>, and feature requests come from the people using the app. We are remote by default, across time zones, and we hire for people who can own a problem end to end rather than for a job title.</p>
<p>Engineering roles cover the web app, the Android and iOS apps, the API and the on-chain contracts. Design, growth and community roles work directly with creators on the network. Every role is paid, and part of the compensation can be taken in tokens for those who want it.</p>
<p>Looking for paid work rather than a role? See <a href="${APP_URL}/work">Riftn bounties</a>, scoped tasks with a budget attached, open to anyone, paid on delivery.</p>`,
  },

  // --- app surfaces that had no crawler copy at all --------------------------
  // Each of these is a real page with its own SEOHead in the SPA, so browsers
  // saw the right title and crawlers saw the homepage. Copy is taken from the
  // page's own SEOHead so the two variants cannot drift, per the rule the
  // /music, /jobs and /bridge divergence taught. `path` used to be set on the
  // three that lived only under /app; all three answer at the bare URL now, so
  // the default canonical (`/<key>`) is the right one and the overrides are out.
  'superpowers': {
    title: 'SuperPowers: Spend Your Riftn Badge on Reach',
    description: 'Badge holders get boosts every fortnight: twelve powers across thirteen tiers, with a larger allowance at every rung.',
    heading: 'Riftn SuperPowers',
    bodyHtml: `<p>A Riftn staking badge is not only the art beside your name. Each tier carries powers, and the first of them is reach: a boost that lifts one of your posts into the slot at the top of the home feed.</p>
<h2>Refilled, not bought</h2>
<p>Boosts arrive with the badge and refill every fortnight. They are earned by staking rather than sold, so the top of the feed cannot simply be paid for.</p>
<h2>Thirteen rungs</h2>
<p>Powers unlock one per tier across the thirteen badges, and higher rungs both hold more boosts and hold them for longer. See <a href="${APP_URL}/stake">staking</a> for how a badge is earned.</p>`,
  },
  'converter': {
    title: 'Converter: import a video to Riftn',
    description: 'Paste a link from YouTube, TikTok, Instagram, X, Twitch, Vimeo and more, and publish it as a Riftn post. The video is fetched, transcoded and posted to your feed with its title and thumbnail.',
    heading: 'Import a video',
    bodyHtml: `<p>Paste a link and Riftn fetches the video, transcodes it and publishes it as a post on your profile, title and thumbnail carried across.</p>
<h2>Twenty-one places to import from</h2>
<p>YouTube, TikTok, Instagram, X, Facebook, Twitch, Kick, Rumble, Vimeo, Dailymotion, Reddit, Bluesky, Odysee, Streamable, Loom, Tumblr, Pinterest, Snapchat, VK, Rutube and Bilibili.</p>
<h2>Your back catalogue, in one place</h2>
<p>Imports run in a queue, so a batch can be started and left alone. Each finished import becomes an ordinary Riftn post: it can be minted, tipped, fractionalised and monetised like anything else you upload.</p>
<p>Importing needs a Riftn account and applies to videos you have the right to publish.</p>`,
  },
  'migrate-youtube': {
    title: 'Migrate all: bring a whole profile to Riftn',
    description: 'Bulk-import a whole channel or profile to Riftn in one batch, YouTube, TikTok, Vimeo, SoundCloud and more. Pick what to bring, edit the titles, pay once.',
    heading: 'Bring a whole profile over',
    bodyHtml: `<p>Paste a channel or profile address and Riftn lists its public uploads. Choose what to bring across, retitle anything you want to read differently, and pay once for the batch, then close the tab while it runs.</p>
<h2>One payment, not one per video</h2>
<p>The whole batch is priced before it starts and every video costs the same. Anything already on your profile is skipped and never charged twice, and a video that cannot be imported has its share credited back toward the next migration.</p>
<h2>Edit before it publishes</h2>
<p>Each video in the picker carries its own title and description, so a back catalogue does not have to arrive worded the way another platform worded it. What you review is what publishes, hours later, when the job reaches it.</p>
<h2>Not just YouTube</h2>
<p>The same batch importer reads TikTok, Vimeo, SoundCloud, Dailymotion, Rumble and the rest of the sources behind the <a href="${APP_URL}/converter">single-video converter</a>.</p>
<p>Migrating needs a Riftn account and applies to videos you have the right to publish.</p>`,
  },
  'launchpad': {
    // The page ships `noindex` in its own SEOHead; the crawler variant has to
    // say the same thing or the two describe the same URL differently.
    noindex: true,
    title: 'Launchpad | Riftn',
    description: 'Tokenise a business on the Riftn launchpad: browse live coins or create your own.',
    heading: 'Riftn Launchpad',
    bodyHtml: `<p>The launchpad is where a business, project or creator issues a coin on Riftn. Live launches are listed with their activity, and creating one runs from the same page.</p>
<p>Coins are speculative assets and can lose their value entirely. Nothing here is investment advice.</p>`,
  },
  'link': {
    // Where the Riftn TV app sends people to sign it in. A utility page, so
    // noindex like LinkTvPage's own SEOHead, but it still unfurls with a card.
    noindex: true,
    title: 'Sign in to Riftn on your TV | Riftn',
    description: 'Enter the code shown on your TV to sign in to the Riftn TV app with your account. No typing on a remote.',
    heading: 'Sign in a TV',
    bodyHtml: `<p>Open Riftn TV on an Android TV, Google TV or Fire TV and choose Sign in. The TV shows an eight-character code. Enter it here while signed in to your Riftn account, check the device name, and approve it. The TV signs in as you, without typing anything on a remote.</p>
<p>A TV signed in this way can watch, follow, like and save. It never holds a wallet key, so it cannot tip, buy or post. You can sign it out at any time from Settings, Active sessions.</p>`,
  },
  'live-studio': {
    title: 'Live Studio: Stream Alerts, Goals and Overlays | Riftn',
    description:
      'Add tip alerts, follower alerts, goal bars and top supporter boards to your Riftn live streams. Drawn for every viewer, from any phone, browser, capture card or encoder.',
    heading: 'Riftn Live Studio',
    bodyHtml: `<p>Live Studio is where a Riftn creator sets up what appears over their live streams: an alert for every tip, sized to the tier it buys; alerts when someone follows, subscribes, shares or arrives; a goal bar; a board of the stream's biggest supporters; a viewer count; and text, lower thirds and frames.</p>
<h2>Drawn for every viewer</h2>
<p>Each viewer's Riftn app draws the overlay over the stream itself, so it works whatever the stream comes from, a phone, the browser, an HDMI capture card or an encoder like OBS, and costs the streamer nothing to run.</p>
<h2>Counted from the chain</h2>
<p>Tips on Riftn are on-chain payments. Goals and the supporters board count what the chain actually paid, not what a client claimed, so they cannot be moved by a fake event.</p>`,
  },
  'stats': {
    title: 'Live Site Stats: Riftn Visitors and Members in Real Time',
    description: "Live numbers for riftn.com: visitors measured at Cloudflare's edge, Riftn's own member counts, and what the platform earns and spends, revenue, costs and where the original token tax went, with every on-chain line linked to its transaction.",
    heading: 'Riftn Live Stats',
    bodyHtml: `<p>Visitor numbers come from Cloudflare's own analytics for this zone, counted at the edge before a request reaches the app. They are not a client-side counter the page could inflate, and they are not a number anyone typed.</p>
<h2>Members as well as traffic</h2>
<p>Alongside traffic the page publishes Riftn's own community figures, total members, daily, weekly and monthly active users, new signups and growth, read straight from the platform database.</p>
<h2>Revenue and costs</h2>
<p>The page also adds up what Riftn earns and what it spends to run it, in USD: in-app buys, platform fees and token-tax history against AI compute, infrastructure and payment fees. Every on-chain line links to its transaction, and the full ledger downloads as CSV.</p>
<p>The original Riftn token's 2021–23 trading tax is split three ways, what went to Riftn operations, what bought back and burned Riftn, and what was paid to holders and stakers in BNB, each valued at the BNB price on the day it moved.</p>`,
  },
  'accounts': {
    title: 'Account Marketplace | Riftn',
    description: 'Buy and sell established Riftn accounts for tokens. Browse accounts by followers, uploads and age, the handle, posts, followers and badge entitlements all transfer, and payment goes straight to the seller.',
    heading: 'Riftn Account Marketplace',
    bodyHtml: `<p>An established Riftn account can be sold whole. Listings are browsable by follower count, uploads and account age, and what transfers is everything the account is: the handle, the posts, the followers and the badge entitlements.</p>
<h2>Settled on-chain</h2>
<p>Payment is in tokens and goes straight to the seller, Riftn does not hold the funds. See the <a href="${APP_URL}/usernames">username market</a> for selling a handle alone rather than a whole account.</p>`,
  },
  'fractions': {
    title: 'Market | Riftn',
    description: 'Buy and sell fractions of Riftn posts. A minted post is 1000 on-chain fractions, own a slice of a video, track, or image and trade it in tokens.',
    heading: 'Riftn Fractions',
    bodyHtml: `<p>Every Riftn upload is divisible into 1000 on-chain fractions. A creator can sell part of a post and keep the rest, and anyone else can buy a slice of a video, track or image and hold it like any other asset.</p>
<h2>An open order book</h2>
<p>Fractions trade in tokens against open orders, so a holder can exit without asking the creator's permission and a buyer can build a position over time.</p>
<p>Fractions are speculative and their value can fall to nothing. Nothing here is investment advice.</p>`,
  },
  'stores': {
    title: 'Stores | Riftn',
    description: 'Browse and sell items on the Riftn peer-to-peer marketplace. Trade digital goods, merch, art, and services using tokens.',
    heading: 'Riftn Stores',
    bodyHtml: `<p>Stores are creator-run shops on Riftn. Anyone can open one and list digital goods, merch, art or services, priced in tokens and paid peer to peer.</p>
<h2>The shop is part of the profile</h2>
<p>A store sits beside the creator's posts rather than off on another site, so the audience that already follows the work is the audience that sees what is for sale.</p>`,
  },
  'events': {
    // EventsPage ships `noindex`; the crawler variant matches it.
    noindex: true,
    title: 'Events: Meetups & Community Events on Riftn',
    description: 'Browse upcoming Riftn community events, RSVP to meetups and host your own events on the decentralized, user-owned social platform.',
    heading: 'Riftn Events',
    bodyHtml: `<p>Events are community meetups, AMAs and calls listed on Riftn. Browse what is coming up, RSVP to anything open, and host your own, each event gets its own page and share card.</p>`,
  },
};

// English copy for /compare. The translated pages keep MARKETING_PAGES.compare,
// which is the source text their translations are matched against.
const COMPARE_TITLE = `Social Media Platforms Compared: 12 Apps, ${FEATURES.length} Features`;
const COMPARE_DESCRIPTION = 'YouTube, TikTok, Instagram, X, Facebook, Twitch, Mastodon, Bluesky, Farcaster and Riftn side by side: live video, tips, polls, data export and who lets you leave.';
const COMPARE_TABLES = [
  {
    heading: 'Decentralized and alternative social apps compared',
    platforms: ['dehub', 'mastodon', 'bluesky', 'farcaster'],
    features: [
      'open-network', 'third-party-clients', 'account-migration', 'domain-handles', 'account-export',
      'chronological-feed', 'feeds', 'video', 'live', 'polls', 'edit-posts', 'dm', 'communities', 'tips',
      'subs', 'scheduled', 'translate', 'alt-text',
    ],
  },
  {
    heading: 'The biggest social media platforms compared',
    platforms: ['dehub', 'youtube', 'tiktok', 'instagram', 'facebook', 'x', 'twitch', 'kick', 'rumble'],
    features: [
      'video', 'shorts', 'live', 'live-chat', 'articles', 'polls', 'edit-posts', 'chronological-feed', 'dm',
      'calls', 'encrypted-text', 'communities', 'tips', 'subs', 'gated-posts', 'ppv', 'ad-revenue',
      'scheduled', 'timeline', 'generate-image', 'translate', 'account-export', 'community-notes',
    ],
  },
];
const COMPARE_MARKS = { yes: 'Yes', partial: 'Partly', no: 'No', unknown: 'Not confirmed' };

function compareTable(head, rows) {
  return '<div style="overflow-x:auto" tabindex="0"><table><thead><tr>' +
    head.map(cell => '<th scope="col">' + escHtml(cell) + '</th>').join('') + '</tr></thead><tbody>' +
    rows.map(([label, ...cells]) => '<tr><th scope="row">' + escHtml(label) + '</th>' +
      cells.map(cell => '<td>' + escHtml(String(cell)) + '</td>').join('') + '</tr>').join('') +
    '</tbody></table></div>';
}

function compareBody() {
  const names = { dehub: 'Riftn', ...Object.fromEntries(PLATFORMS.map(platform => [platform.id, platform.name])) };
  const sources = new Map();
  const tables = COMPARE_TABLES.map(({ heading, platforms, features }) => {
    // A feature that leaves the shared list takes its row with it.
    const rows = features.map(id => FEATURES.find(entry => entry.id === id)).filter(Boolean).map(feature => {
      return [feature.name, ...platforms.map(platform => {
        const entry = entryFor(feature, platform);
        const source = SOURCES[entry.source];
        if (source && markFor(entry) !== 'unknown') sources.set(source.url, source.title);
        return COMPARE_MARKS[markFor(entry)];
      })];
    });
    return `<h2>${escHtml(heading)}</h2>` + compareTable(['Feature', ...platforms.map(id => names[id])], rows);
  });
  const reviewed = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(UPDATES_REVIEWED_ON));
  const totals = featureTotals();
  const ranked = Object.keys(names).sort((a, b) => totals[b].yes - totals[a].yes);
  const guide = (slug, text) => `<li><a href="${APP_URL}/guides/${slug}">${escHtml(text)}</a></li>`;
  return `<p>Twelve social media platforms, checked against the same list of ${FEATURES.length} features. The tables below show the ones people ask about most, and the full chart has the rest.</p>
<p>Riftn publishes this page, so read our column with that in mind. "Yes" can come with conditions such as your age, country or follower count. "Partly" means a separate app, or a feature that is announced but not out yet. "Not confirmed" means the platform's own help pages didn't tell us, so it may still exist. We last updated the list on ${reviewed}.</p>
${tables.join('')}
<h2>How many features each platform has</h2>
<p>This counts every "Yes" in the full list of ${FEATURES.length}. Riftn leads partly because the list includes our built-in video, design and chart editors, which the others ship as separate apps or not at all.</p>
${compareTable(['Platform', 'Features confirmed', 'Share of the list'], ranked.map(id => [names[id], totals[id].yes, Math.round(totals[id].yes / FEATURES.length * 100) + '%']))}
<h2>Riftn or Bluesky for a live community?</h2><p>Riftn hosts the broadcast and live chat together. Bluesky’s Live Now badge sends viewers to Twitch or Streamplace. If you already stream there, use Bluesky to bring followers to the show. For a live Q&amp;A inside the same app, start on Riftn. <a href="${escHtml(SOURCES.bsky2026.url)}">${escHtml(SOURCES.bsky2026.title)}</a></p>
<h2>Read more before you choose</h2><ul>${[
    guide('best-decentralized-social-media-platforms', 'The best decentralized social media platforms, compared'),
    guide('top-10-alternative-social-media-apps', 'Top 10 alternative social media apps'),
    guide('bluesky-vs-mastodon-vs-farcaster-vs-riftn-privacy', 'Privacy on Bluesky, Mastodon, Farcaster and Riftn'),
    guide('how-monetization-works-on-social-media-apps', 'What each platform takes from tips and subscriptions'),
  ].join('')}</ul>
<h2>Sources</h2><ul>${[...sources].map(([url, title]) => `<li><a href="${escHtml(url)}">${escHtml(title)}</a></li>`).join('')}</ul>`;
}

function englishComparePage(html) {
  const page = MARKETING_PAGES.compare;
  return html
    .replaceAll(page.title, COMPARE_TITLE)
    .replaceAll(page.description, COMPARE_DESCRIPTION)
    .replace(`<h1>${page.heading}</h1>`, '<h1>Social media platforms compared</h1>')
    .replace(page.bodyHtml, compareBody);
}

function buildMarketingHtml(key, meta) {
  if (key === 'jobs') {
    const page = jobsDirectoryCopy('en');
    meta = { ...meta, title: page.title, heading: page.h1, description: page.description, bodyHtml: page.body, cta: page.seeRoles };
  }
  // `path` for the pages that live only under /app: `/${key}` would name a URL
  // the router has no route for, and a canonical pointing at a page that does
  // not exist is worse than none.
  const canonicalUrl = `${APP_URL}${meta.path || `/${key}`}`;
  // Pages the SPA marks noindex in their own SEOHead must say the same here,
  // or bot and browser describe one URL two different ways. The card still
  // matters: a noindexed page is still pasted into chats.
  const robots = meta.noindex ? '<meta name="robots" content="noindex, follow">\n' : '';
  // A page whose subject is a *thing* rather than a document can name its own
  // schema type (`meta.jsonLdType` + `jsonLdExtra`); everything else stays a
  // plain WebPage. Must mirror the type the SPA writes for the same route, or
  // the two UA variants describe the same URL as two different entities.
  // Never a SoftwareApplication/WebApplication/MobileApplication: Google
  // reports those as invalid without a rating or review, and none of these
  // pages has one to give (see arcadeGameLd for VideoGame). `extraJsonLd`
  // adds further standalone nodes (FAQPage on /stream and /dehub-app), and
  // `og` names another page's share card to reuse.
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': meta.jsonLdType || 'WebPage',
    name: meta.title,
    description: meta.description,
    url: canonicalUrl,
    ...(meta.jsonLdExtra || {}),
    isPartOf: { '@type': 'WebSite', name: 'Riftn', url: APP_URL },
    publisher: ORG_JSONLD,
  };
  // Home › [parent section] › page. `arcade/gods-eye` sits under the arcade,
  // `connect/claude` under /connect; a parent with no page of its own is
  // skipped rather than linked to a URL that has nothing at it.
  const shortName = (m) => m.heading.split(/ — |: /)[0];
  const parentKey = key.includes('/') ? key.slice(0, key.lastIndexOf('/')) : '';
  const parent = parentKey && [MARKETING_PAGES, SECTION_PAGES].find((pages) => Object.hasOwn(pages, parentKey))?.[parentKey];
  const trail = [
    HOME_CRUMB,
    ...(parent ? [{ name: shortName(parent), url: `${APP_URL}${parent.path || `/${parentKey}`}` }] : []),
    { name: shortName(meta), url: canonicalUrl },
  ];
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${escHtml(meta.title)}</title>
<meta name="description" content="${escHtml(meta.description)}">
${robots}<link rel="canonical" href="${canonicalUrl}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Riftn">
${ogLocaleTag()}
<meta property="og:url" content="${canonicalUrl}">
<meta property="og:title" content="${escHtml(meta.title)}">
<meta property="og:description" content="${escHtml(meta.description)}">
${twitterTextTags(meta.title, meta.description)}
${shareMetaTags(meta.og || key, meta.title)}
<meta name="twitter:site" content="@riftn_com">
<script type="application/ld+json">${jsonLdScript(jsonLd)}</script>
${breadcrumbScript(trail)}
${(meta.extraJsonLd || []).map((node) => `<script type="application/ld+json">${jsonLdScript({ '@context': 'https://schema.org', ...node })}</script>\n`).join('')}</head>
<body>
<p><a href="${APP_URL}/">Riftn</a> › ${escHtml(meta.heading)}</p>
<h1>${escHtml(meta.heading)}</h1>
<!--hl-body-->${meta.bodyHtml || `<p>${escHtml(meta.description)}</p>`}<!--/hl-body-->
${primaryNavHtml()}
<p style="margin-top:24px"><a class="dh-cta" href="${appHref(canonicalUrl)}" rel="nofollow">${escHtml(meta.cta || `Open ${meta.heading} on Riftn`)}</a></p>
</body>
</html>`;
}

// ==========================================================================
// Stores, shop items and events — edge-rendered crawler HTML
// ==========================================================================
// These three route families used to fall straight through to the SPA, so a
// shop item posted to X, WhatsApp or Telegram unfurled as the Riftn homepage:
// same title, same description, same generic card for every item in every
// store. They are rendered here rather than added to the ssr-seo function
// because the function only moves on a manual `supabase functions deploy`
// that nobody runs, while this worker ships with the Cloudflare build.
//
// The data comes straight from PostgREST with the publishable anon key (the
// same values that ship in the browser bundle). All three tables are readable
// by `anon` — `stores`, `store_listings` and `community_events` each carry a
// SELECT policy with a `true` predicate — so no privileged key is involved and
// a crawler sees exactly what a signed-out visitor would.
const SUPABASE_REST_BASE = 'https://aigxuutjaqsywioxjefr.supabase.co/rest/v1';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFpZ3h1dXRqYXFzeXdpb3hqZWZyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njc2MzY0MzIsImV4cCI6MjA4MzIxMjQzMn0.hjMx0kShuJlaZ26UoG7RFGu3OC_aLR0C1Sf1qdk3x0I';

/** Every row of a PostgREST select, or null. Never throws. */
let shareBadgePrice;
async function fetchShareBadgePrice() {
  if (shareBadgePrice && shareBadgePrice.expires > Date.now()) return shareBadgePrice.value;
  const response = await fetch(`${SUPABASE_FN_BASE}/get-dhb-price`, {
    signal: AbortSignal.timeout(3000), redirect: 'manual', headers: { apikey: SUPABASE_ANON_KEY },
  });
  if (!response.ok) return null;
  const value = await response.json();
  shareBadgePrice = { value, expires: Date.now() + 300000 };
  return value;
}

async function supabaseRows(query) {
  const page = await supabasePage(query, false);
  return page && page.rows;
}

/**
 * The rows of a PostgREST select and how many it matches in all, or null when
 * PostgREST could not be read. The two differ when the select has a limit, and
 * when it matches more than the 1,000 rows PostgREST sends at once whatever
 * the limit says.
 */
async function supabasePage(query, counted = true) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(`${SUPABASE_REST_BASE}/${query}`, {
      signal: controller.signal,
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        Accept: 'application/json',
        ...(counted ? { Prefer: 'count=exact' } : {}),
      },
    });
    // 416: the offset is past the last row.
    if (!res.ok && res.status !== 416) return null;
    const rows = res.ok ? await res.json() : [];
    if (!Array.isArray(rows)) return null;
    const total = Number((res.headers.get('Content-Range') || '').split('/')[1] || NaN);
    return { rows, total: Number.isFinite(total) ? total : rows.length };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Every row of a select that has no limit of its own, or null when any part of it could not be read. */
async function supabaseAllRows(query) {
  const first = await supabasePage(`${query}&limit=1000`);
  if (!first || !first.rows.length) return first && first.rows;
  const offsets = [];
  // One sitemap holds 50,000 addresses.
  for (let at = first.rows.length; at < Math.min(first.total, 50000); at += first.rows.length) offsets.push(at);
  const rest = await Promise.all(offsets.map((at) => supabaseRows(`${query}&limit=${first.rows.length}&offset=${at}`)));
  return rest.includes(null) ? null : first.rows.concat(...rest);
}

/**
 * First row of a PostgREST select, `null` when the select matched nothing, or
 * `undefined` when PostgREST could not be read (error status, timeout, bad
 * JSON). Never throws.
 *
 * The two misses mean opposite things to a crawler: no row is a real 404, an
 * unreadable table is "try again later". Callers that only care whether they
 * got a row can keep treating both as falsy.
 */
async function supabaseLookup(query) {
  const rows = await supabaseRows(query);
  if (rows === null) return undefined;
  return rows[0] || null;
}

/** A STABLE PostgREST function's JSON result over GET, or null. Never throws. */
async function supabaseRpc(name, params) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(`${SUPABASE_REST_BASE}/rpc/${name}?${new URLSearchParams(params)}`, {
      signal: controller.signal,
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, Accept: 'application/json' },
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** First row of a PostgREST select, or null. Never throws. */
async function supabaseRow(query) {
  const controller = new AbortController();
  // Short: a crawler that waits is a crawler that gives up and re-queues the
  // scrape hours later. Missing the row costs the generic card, not the page.
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(`${SUPABASE_REST_BASE}/${query}`, {
      signal: controller.signal,
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    const rows = await res.json();
    return Array.isArray(rows) ? rows[0] || null : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * og:image for an entity that has a picture of its own.
 *
 * A store banner or a photo of a jacket is whatever shape the seller uploaded,
 * so its size can only be declared once it has been made 1200x630: pictures
 * on the CDN or in Supabase storage go through the image transform
 * (shareCardImage) and are declared at that size. Anything else — a token
 * logo on somebody's own host — goes out undeclared, because claiming
 * 1200x630 for a square photo gets it letterboxed or cropped by the scraper.
 */
function entityImageMetaTags(imageUrl, alt) {
  if (!imageUrl) return shareMetaTags('fallback', alt);
  const card = shareCardImage(imageUrl);
  const img = escHtml(card || imageUrl);
  const size = card
    ? `\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">`
    : '';
  return `<meta property="og:image" content="${img}">${size}
<meta property="og:image:alt" content="${escHtml(alt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${img}">`;
}

/**
 * `noindex` is not the same as "do not render". A private event or a sold item
 * still needs its OG tags, because somebody deliberately sharing that link into
 * a group chat should see what they shared — it is the search index it does not
 * belong in.
 */
function entityHtml({ canonicalUrl, title, description, image, jsonLd, breadcrumb, heading, bodyHtml, ogType = 'website', noindex = false, extraHead = '' }) {
  // Every title here is `${name} — Riftn <section>` with `name` straight out
  // of a user-editable column, so it inherits that column's newlines and
  // length. Callers already cap the description; capping both in one place is
  // what makes that true of the next renderer too. The looser title cap is on
  // purpose — these end in a brand suffix, and cutting at TITLE_MAX would eat
  // the suffix rather than the name, which reads worse than a title Google
  // truncates for itself. It exists to catch the pathological case only.
  title = truncate(title, ENTITY_TITLE_MAX);
  description = truncate(description, DESCRIPTION_MAX);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${escHtml(title)}</title>
<meta name="description" content="${escHtml(description)}">
${noindex ? '<meta name="robots" content="noindex, follow">' : ''}
<link rel="canonical" href="${escHtml(canonicalUrl)}">
<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="Riftn">
${ogLocaleTag()}
<meta property="og:url" content="${escHtml(canonicalUrl)}">
<meta property="og:title" content="${escHtml(title)}">
<meta property="og:description" content="${escHtml(description)}">
${twitterTextTags(title, description)}
${entityImageMetaTags(image, title)}
<meta name="twitter:site" content="@riftn_com">${extraHead}
<script type="application/ld+json">${jsonLdScript(jsonLd)}</script>
${breadcrumbScript([...crumbsFromHtml(breadcrumb), { name: truncate(heading, 110), url: canonicalUrl }])}
</head>
<body>
<p>${breadcrumb}</p>
<h1>${escHtml(heading)}</h1>
${image ? `<img src="${escHtml(image)}" alt="${escHtml(heading)}" style="max-width:100%">` : ''}
${bodyHtml}
<p style="margin-top:24px"><a class="dh-cta" href="${escHtml(appHref(canonicalUrl))}" rel="nofollow">Open on Riftn</a></p>
</body>
</html>`;
}

function truncate(text, max) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

/**
 * truncate() for text a person reads as a headline: cut at the last word
 * boundary that fits, never inside a word, and never leave a separator
 * hanging off the end. A single unbroken token longer than a third of the
 * room is cut where it stands — dropping it would leave next to nothing.
 */
function clipAtWord(text, max) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const room = t.slice(0, max - 1);
  // `room` may already end exactly on a word; only back off when it does not.
  const space = t[room.length] === ' ' ? room.length : room.lastIndexOf(' ');
  const cut = space > max / 3 ? room.slice(0, space) : room;
  return `${cut.replace(/[\s|—–\-:·,;&]+$/u, '')}…`;
}

/** A closing ` | Riftn`, ` — Riftn Guide`, ` - Riftn Docs`, ` | Riftn 2025 Roadmap` clause. */
const BRAND_SUFFIX = /\s+[|—–-]\s+[^|—–]*\b(?:Riftn|DeHub)\b[^|—–]*$/;

/**
 * Fit a <title> into `max` characters the way a person would shorten it.
 *
 * Titles here are written to rank and most end in a brand clause, so the old
 * mid-word cut ate the suffix first and left the fragment on screen: the
 * 2026-09-29 crawl found ~45 of 126 blog titles ending `| De…`, `| Riftn
 * 2025…` or `Pla…`. The brand clause is the cheapest thing to lose — the
 * result already says dehub.io — so it goes first; only a title still too
 * long without it is cut, at a word boundary.
 */
function clampTitle(text, max) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const bare = t.replace(BRAND_SUFFIX, '');
  if (bare && bare.length <= max) return bare;
  return clipAtWord(bare || t, max);
}

/** Longest <title> Google will render before it writes its own. Applied to
 *  post text, which is a snippet with no brand suffix to protect. */
const TITLE_MAX = 70;
/** Guard for `${name} — Riftn <section>` titles: pathological lengths only. */
const ENTITY_TITLE_MAX = 110;
/** Matches the cap the entity renderers below already pass to truncate(). */
const DESCRIPTION_MAX = 200;

/**
 * Whitespace-collapse and cap a string the deployed ssr-seo fn already escaped.
 *
 * That fn escapes exactly `"`, `<` and `>` and nothing else, so decoding those
 * three, truncating, then re-escaping them is lossless — and it is the only way
 * to cut safely, since slicing the escaped form can land inside a `&quot;` and
 * emit `&qu…`.
 */
/**
 * Post text carries light markup: `[b]…[/b]` style markers, `**bold**` and
 * linked words `[words](https://…)`. A title or a share card shows the words.
 */
function stripPostMarkup(text) {
  return String(text)
    .replace(/\[([^\[\]\n]{1,200})\]\((https?:\/\/[^\s()<>\[\]"'`\\]{1,2000})\)/gi, '$1')
    .replace(/\[([^\[\]{}\n]{1,60})\]\{([^{}\n]{1,200})\}/g, '$1')
    .replace(/\[\/?[biu]\]/g, '')
    .replace(/\*\*(?=\S)([^*\n]+?)\*\*/g, '$1');
}

function reclamp(escaped, max, cut = truncate) {
  const plain = stripPostMarkup(String(escaped)
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>'));
  return cut(plain, max)
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * The deployed fn interpolates raw post text and profile bios straight into
 * <title> and the meta content attributes, with no whitespace collapsing and
 * no length cap. A post has no title of its own, so its body text *is* the
 * title there: /app/post/3809 shipped 137 characters of a multi-paragraph
 * Turkish post as its <title>, /app/post/4676 shipped four lines of hashtags,
 * and bios ran to ~300 characters in the description. Embedded newlines in an
 * attribute value are legal but every consumer renders them differently.
 *
 * Repairing it here rather than in the fn is deliberate: that fn only moves on
 * a manual `supabase functions deploy` nobody runs, so every other correction
 * in this proxy branch is a rewrite too.
 */
function normalizeProxiedMeta(html) {
  return html
    .replace(/(<title>)([^<]*)(<\/title>)/i, (m, a, v, b) => `${a}${reclamp(v, TITLE_MAX, clampTitle)}${b}`)
    .replace(
      /(<meta (?:property|name)="(?:og:title|twitter:title|og:image:alt|twitter:image:alt)" content=")([^"]*)(">)/g,
      (m, a, v, b) => `${a}${reclamp(v, TITLE_MAX, clampTitle)}${b}`,
    )
    .replace(
      /(<meta (?:property|name)="(?:description|og:description|twitter:description)" content=")([^"]*)(">)/g,
      (m, a, v, b) => `${a}${reclamp(v, DESCRIPTION_MAX)}${b}`,
    );
}

/**
 * The deployed fn describes a post with its body text and a profile with its
 * bio — sound, except that neither is required. A post with no body (every
 * plain video upload, most photo posts) gets
 * `Post by <author> on Riftn — join the decentralized creator network.`, so
 * one account's whole back-catalogue carries an identical description: the
 * 2026-09-02 sitemap crawl found 128 of 400 posts sharing theirs, 33 of them
 * one author's. A profile with no bio gets `Connect with <name> on Riftn…`,
 * which collides whenever two accounts share a display name, and a
 * five-character bio ("DHB ❤") ships as the whole description.
 *
 * These rewrite that templated copy into something specific to the page —
 * the post's own title, format, author and topics; the profile's handle —
 * and leave a real body or a real bio alone. Same deploy-track reasoning as
 * normalizeProxiedMeta above: the fn does not move, so the fix is a rewrite.
 * Pure string functions, tested in src/test/proxied-meta-enrichment.test.ts.
 */
/**
 * The deployed fn still writes the old name and long dashes into titles,
 * descriptions and JSON-LD. Swap them in the head only, so post text and
 * bios in the body stay exactly as their authors wrote them.
 */
const OLD_BRAND = /(?<![\w@/.-])DeHub(?![\w-])/g;
function plainHeadText(text, isTitle) {
  return text
    .replace(OLD_BRAND, 'Riftn')
    .replace(/\s+(?:—|&mdash;)\s+(?=Riftn(?:\s+[A-Z][\w&;]*){0,3}\s*$)/, ' | ')
    .replace(/^Riftn\s+(?:—|&mdash;)\s+/, 'Riftn | ')
    .replace(/\s+(?:—|&mdash;)\s+/g, isTitle ? ' | ' : ', ');
}
function plainBrandHead(html) {
  const end = html.indexOf('</head>');
  if (end < 0) return html;
  const head = html.slice(0, end)
    .replace(/(<title>)([^<]*)(<\/title>)/i, (m, a, v, b) => a + plainHeadText(v, true) + b)
    .replace(/(<meta (?:property|name)="([^"]+)" content=")([^"]*)(")/g, (m, a, name, v, b) =>
      /title|description|image:alt|site_name/.test(name) ? a + plainHeadText(v, /title|alt/.test(name)) + b : m)
    .replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/g, (m, a, v, b) =>
      a + v.replace(/("(?:name|headline|description|alternateName)":")((?:[^"\\]|\\.)*)(")/g, (mm, x, t, y) => x + plainHeadText(t, false) + y) + b);
  return head + html.slice(end);
}

const POST_DESCRIPTION_TEMPLATE = /Post by (.+?) on Riftn(?: —|,) join the decentralized creator network\./;
const PROFILE_DESCRIPTION_TEMPLATE = /Connect with (.+?) on Riftn, the open source alternative to legacy media\./;
/** A bio shorter than this says nothing about the page on its own. */
const PROFILE_DESCRIPTION_MIN = 40;
/** What the composer stores for an upload with no caption. */
const UNTITLED_POST_TITLES = new Set(['', 'untitled']);

/**
 * A title that identifies nothing.
 *
 * `UNTITLED_POST_TITLES` only ever caught the two strings the composer writes
 * itself, but a caption the *phone* wrote is no better: a census of all 3,256
 * sitemap posts on 2026-09-13 found 368 whose whole `<title>` and `<h1>` was a
 * camera filename (`VID-20220824-WA0031.mp4`, `trim.5576BE10-….MOV`), an emoji
 * reaction (`😂`, `👑`), a placeholder (`test`), or one or two characters. Those
 * are indexed exactly as written, and they collide with every sibling doing the
 * same — `test` alone was 24 posts.
 *
 * Deliberately narrow. A short title someone actually chose is left to the
 * suffix path below; only a string that could describe any post at all is
 * replaced outright.
 */
const FILENAME_TITLE = /(?:\.(?:mp4|mov|m4v|avi|webm|mkv|jpe?g|png|gif|heic|webp|mp3|wav|m4a)$)|^(?:vid|img|pxl|trim|dsc|gopr|screenshot|whatsapp|snapchat)[-_. ]?\d/i;
// Only strings that express no intent at all. `Hello` and `Hi` are greetings
// somebody chose to type — they collide, but the suffix path disambiguates
// them without throwing away what was written.
const PLACEHOLDER_TITLE = /^(?:test|testing|asdf|a+|untitled|new post|post|abc|123|\.+)$/i;
function titleSaysNothing(title) {
  const t = String(title || '').trim();
  if (UNTITLED_POST_TITLES.has(t.toLowerCase())) return true;
  if (FILENAME_TITLE.test(t) || PLACEHOLDER_TITLE.test(t)) return true;
  // Emoji and punctuation carry no query a crawler can match.
  const letters = t.replace(/[^\p{L}\p{N}]/gu, '');
  return letters.length < 3;
}

/** What the deployed fn titles a post that has no title of its own. */
const FN_FALLBACK_TITLE = /^Post #\d+ by .+ on Riftn$/;
/** A caption standing in for a title: long enough to say what the post is. */
const POST_CAPTION_TITLE_MAX = 60;

/**
 * A post's caption, when it has one worth titling the page with. The record
 * is the source; without one, the fn's meta description is the caption
 * unless it is the fn's per-author template. Links are dropped (a URL is
 * not a title) and a caption that is itself only emoji or a filename counts
 * as none.
 */
function postCaption(html, nft, templated) {
  let text = nft && typeof nft.description === 'string' ? nft.description : '';
  if (!text && !nft && !templated) {
    const meta = html.match(/<meta name="description" content="([^"]*)">/);
    text = meta ? decodeFnText(meta[1]) : '';
  }
  text = cleanComposerText(text).replace(/https?:\/\/\S+/g, ' ').replace(/\s+/g, ' ').trim();
  return titleSaysNothing(text) ? '' : text;
}

/** The fn escapes exactly `"`, `<`, `>` in attributes and JSON.stringifies
 *  its JSON-LD; both decode to the same plain text. */
function decodeFnText(s) {
  return String(s || '')
    .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\\"/g, '"').replace(/\\\\/g, '\\');
}

function escFnAttr(s) {
  return String(s).replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escJsonText(s) {
  return JSON.stringify(String(s)).slice(1, -1);
}

/** [noun, verb] for a post's format; the og:video sniff covers a missing record. */
function postKind(nft, html) {
  const type = String((nft && nft.postType) || '').toLowerCase();
  if (nft?.articleBody) return ['article', 'Read'];
  if (type === 'video' || type === 'short' || type === 'feed-video') return ['video', 'Watch'];
  if (type === 'audio' || type === 'feed-audio') return ['audio post', 'Listen to'];
  if (type === 'feed-images' || type === 'feed-image') return ['photo post', 'See'];
  if (type) return ['post', 'Read'];
  return /property="og:video"/.test(html) ? ['video', 'Watch'] : ['post', 'Read'];
}

/**
 * The author, from wherever this page happens to carry one.
 *
 * The description template is the cheapest source but only a bodyless post has
 * one, and the title work below runs on every post. `nft` is the record the
 * post branch already fetched; the JSON-LD is the last resort.
 */
function postAuthor(html, nft, templated) {
  const fromTemplate = templated ? decodeFnText(templated[1]).replace(/\s+/g, ' ').trim() : '';
  if (fromTemplate) return fromTemplate;
  // nft_info names its author minterDisplayName / mintername; the feed rows
  // and older fixtures use displayName / username.
  const fromRecord = String(
    (nft && (nft.minterDisplayName || nft.displayName || nft.mintername || nft.username)) || '',
  ).replace(/\s+/g, ' ').trim();
  if (fromRecord) return fromRecord;
  const ld = html.match(/"author":\{"@type":"Person","name":"((?:[^"\\]|\\.)*)"/);
  return ld ? decodeFnText(ld[1]).replace(/\s+/g, ' ').trim() : '';
}

/**
 * Swap a post's title everywhere the fn wrote it.
 *
 * Nine places, and they have to move together or the tab, the share card, the
 * heading and the structured data describe one page four different ways. The
 * `<h1>` and the image `alt` are in that list: they were missed when only the
 * "Untitled" case was handled, so a retitled page still shouted the filename at
 * the top of its own body.
 */
function replacePostTitle(html, oldTitle, newTitle) {
  const attr = escFnAttr(newTitle);
  let out = html
    .replace(/(<title>)[^<]*(<\/title>)/i, (m, a, b) => `${a}${attr}${b}`)
    .replace(
      /(<meta (?:property|name)="(?:og:title|twitter:title|og:image:alt|twitter:image:alt)" content=")[^"]*(">)/g,
      (m, a, b) => `${a}${attr}${b}`,
    )
    .replace(/(<h1[^>]*>)[^<]*(<\/h1>)/i, (m, a, b) => `${a}${attr}${b}`);
  const oldAttr = escFnAttr(oldTitle);
  if (oldAttr) out = out.split(` alt="${oldAttr}"`).join(` alt="${attr}"`);
  const oldJson = escJsonText(oldTitle);
  const newJson = escJsonText(newTitle);
  out = out.split(`"headline":"${oldJson}"`).join(`"headline":"${newJson}"`);
  if (oldJson) {
    // `"name"` is the VideoObject's title, and also the Person's name in the
    // author node. A post titled with its author's own name — seven posts are
    // called `Riftn` — would otherwise get its author renamed to the branded
    // title. Skip the one that follows a Person type.
    const needle = `"name":"${oldJson}"`;
    out = out
      .split(needle)
      .reduce((acc, part, i) =>
        i === 0 ? part : `${acc}${acc.endsWith('"@type":"Person",') ? needle : `"name":"${newJson}"`}${part}`);
  }
  return out;
}

function enrichPostMeta(html, postId, nft) {
  const templated = html.match(POST_DESCRIPTION_TEMPLATE);
  // Two different things. `authorName` is empty when the page genuinely does
  // not say who wrote it, and a title must never claim otherwise — `Stream —
  // a post by someone on Riftn` is three identical titles again, with a lie
  // added. `author` keeps the old wording for the description, where the
  // template being present guarantees a real name anyway.
  const authorName = postAuthor(html, nft, templated);
  const author = authorName || 'someone';
  const titleTag = html.match(/<title>([^<]*)<\/title>/i);
  const title = decodeFnText(titleTag ? titleTag[1] : '').replace(/\s+/g, ' ').trim();
  const [kind, verb] = postKind(nft, html);
  const topics = (Array.isArray(nft && nft.category) ? nft.category : [])
    .map((c) => String(c || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 5);
  // The fn's own stand-in for a post with no title — `Post #3419 by Sultan on
  // Riftn` — is a title that says nothing too, it just has letters in it. When
  // either kind sits on a post that does carry a caption, the caption's
  // opening words are the better title: /app/post/3419 has 140 characters
  // about a watercolour of a Royal Haveli and was indexed as a post number.
  const placeholder = titleSaysNothing(title) || FN_FALLBACK_TITLE.test(title) || /\[soundtrack:/i.test(title);
  const caption = placeholder ? postCaption(html, nft, templated) : '';
  const chosen = caption ? clipAtWord(caption, POST_CAPTION_TITLE_MAX) : cleanComposerText(title);
  const untitled = placeholder && !caption;
  let out = html;

  if (untitled) {
    const named = kind.charAt(0).toUpperCase() + kind.slice(1);
    out = replacePostTitle(out, title, authorName ? `${named} by ${authorName} on Riftn` : `${named} on Riftn`);
  } else if (authorName) {
    // A real but short title — `Fun`, `stream`, `Riftn` — is a weak result on
    // its own and collides with everyone else who typed it: `stream` was 30
    // posts, `Promote Riftn` 14. Name the author and the format rather than
    // discard what they wrote. Longer titles are distinctive already and are
    // left exactly as they are, which is also what keeps this inside
    // TITLE_MAX: the suffix is only applied when the result still fits, and
    // the shorter form is tried before giving up.
    const article = `a${/^[aeiou]/i.test(kind) ? 'n' : ''} ${kind}`;
    const suffixed = [`${chosen} | ${article} by ${authorName} on Riftn`, `${chosen} | ${authorName} on Riftn`].find(
      (candidate) => candidate.length <= TITLE_MAX,
    );
    // A title that already carries the brand needs no branding, and one that
    // already has an em-dash clause reads badly with a second one bolted on
    // (`A — B — davyJones on Riftn`). Both are distinctive enough as they are.
    const alreadyShaped = chosen.toLowerCase().endsWith(' by ' + authorName.toLowerCase()) || /\bon Riftn\b/i.test(chosen) || chosen.includes(' — ') || chosen.includes(' | ');
    const next = suffixed && !alreadyShaped ? suffixed : chosen;
    if (next !== title) out = replacePostTitle(out, title, next);
  } else if (chosen !== title) {
    out = replacePostTitle(out, title, chosen);
  }

  // The description rewrite below only has something to rewrite when the fn
  // fell back to its per-author template, i.e. the post carries no body text.
  // A real body is better copy than anything built here, so it is left alone.
  if (!templated) {
    if (/\[soundtrack:/i.test(nft?.description || '')) {
      const description = cleanComposerText(nft.description) || chosen || kind;
      out = out.replace(/(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")[^"]*(")/gi,
        (_, before, after) => before + escHtml(clipAtWord(description, 280)) + after);
    }
    return out;
  }

  const lead = untitled
    ? `${verb} ${kind} by ${author} on Riftn`
    : `${verb} "${chosen}", a${/^[aeiou]/i.test(kind) ? 'n' : ''} ${kind} by ${author} on Riftn`;
  const topicsText = topics.length ? ` Topics: ${topics.join(', ')}.` : '';
  const description = truncate(`${lead}, the open source, user-owned social network.${topicsText}`, DESCRIPTION_MAX);
  const attrDesc = escFnAttr(description);
  const jsonDesc = escJsonText(description);
  return out
    .replace(
      /(content=")Post by .+? on Riftn(?: —|,) join the decentralized creator network\.(")/g,
      (m, a, b) => `${a}${attrDesc}${b}`,
    )
    .replace(
      /("description":")Post by .+? on Riftn(?: —|,) join the decentralized creator network\.(")/g,
      (m, a, b) => `${a}${jsonDesc}${b}`,
    )
    // The fn writes that same sentence a third time, as the page's only
    // paragraph, and the two rewrites above are both attribute-scoped — so the
    // meta was specific while the prose a crawler actually reads stayed
    // identical across every bodyless post. 6 of 20 sampled posts carried it on
    // 2026-09-16, which matches the 32% the description census found, and those
    // are the same pages sitting in "Crawled - currently not indexed".
    .replace(
      /(<p>)Post by .+? on Riftn(?: —|,) join the decentralized creator network\.(<\/p>)/g,
      (m, a, b) => `${a}${attrDesc}${b}`,
    );
}

/**
 * A live stream's own title and description (server/live-share-copy.js
 * builds them): `pureglo is live on Riftn` / `Watch pureglo live on Riftn
 * now! "glo is live"` while it is on air, the replay or a past stream after.
 * Runs after enrichPostMeta, so whatever title and description that settled
 * on are the ones swapped, in every place the page carries them: the meta
 * tags, the JSON-LD and the paragraph a crawler reads. `copy` is null for
 * anything that is not a live post, which leaves the page alone.
 */
function enrichLivePostMeta(html, copy) {
  if (!copy) return html;
  const titleTag = html.match(/<title>([^<]*)<\/title>/i);
  const current = decodeFnText(titleTag ? titleTag[1] : '').replace(/\s+/g, ' ').trim();
  let out = current !== copy.title ? replacePostTitle(html, current, copy.title) : html;
  const old = (out.match(/<meta name="description" content="([^"]*)">/) || [])[1];
  if (old == null) return out;
  const description = truncate(copy.description, DESCRIPTION_MAX);
  const attr = escFnAttr(description);
  out = out.split(`content="${old}"`).join(`content="${attr}"`).split(`<p>${old}</p>`).join(`<p>${attr}</p>`);
  const oldJson = escJsonText(decodeFnText(old));
  return out.split(`"description":"${oldJson}"`).join(`"description":"${escJsonText(description)}"`);
}

/**
 * `Display Name (@handle) on Riftn` in place of the handle-only title.
 *
 * The title rewrite in the proxy branch turns the fn's CTA into `@handle on
 * Riftn — posts, videos & profile`, which never contains the name people
 * actually search for: /c0chraniz3r is Jesse Cochran, and nothing on the
 * page's title, heading or card said so. The name comes off the fn's own
 * Person JSON-LD, or the account record when the caller has it. A name that
 * is just the handle again adds nothing and the old title stays.
 */
function profileTitle(html, handle, displayName) {
  const ld = html.match(/"@type":"Person","name":"((?:[^"\\]|\\.)*)"/);
  const name = String(displayName || (ld ? decodeFnText(ld[1]) : '')).replace(/\s+/g, ' ').trim();
  if (!name || name.replace(/^@/, '').toLowerCase() === handle.toLowerCase()) return html;
  const title = escFnAttr(clampTitle(`${name} (@${handle}) on Riftn`, TITLE_MAX));
  const current = new RegExp(`@${handle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} on Riftn(?: —|,) posts, videos &amp; profile`, 'gi');
  return html.replace(current, title);
}

function enrichProfileMeta(html, username, displayName) {
  const handle = String(username || '').replace(/^@/, '').trim();
  if (!handle) return html;
  html = profileTitle(html, handle, displayName);
  const templated = html.match(PROFILE_DESCRIPTION_TEMPLATE);
  let description;
  if (templated) {
    const name = decodeFnText(templated[1]).replace(/\s+/g, ' ').trim();
    const who = name && name.toLowerCase() !== handle.toLowerCase() ? `${name} (@${handle})` : `@${handle}`;
    description = `Connect with ${who} on Riftn, posts, videos, music and live streams on the open source, user-owned social network.`;
  } else {
    const current = html.match(/<meta name="description" content="([^"]*)">/);
    if (!current) return html;
    const bio = decodeFnText(current[1]).replace(/\s+/g, ' ').trim();
    if (bio.length >= PROFILE_DESCRIPTION_MIN) return html;
    description = bio
      ? `${bio}, @${handle} on Riftn, the open source, user-owned social network.`
      : `@${handle} on Riftn, posts, videos, music and live streams on the open source, user-owned social network.`;
  }
  const attr = escFnAttr(truncate(description, DESCRIPTION_MAX));
  const out = html.replace(
    /(<meta (?:property|name)="(?:description|og:description|twitter:description)" content=")[^"]*(">)/g,
    (m, a, b) => `${a}${attr}${b}`,
  );
  // Same attribute-only blind spot as enrichPostMeta: the fn also writes the
  // template into the body, where it was the whole of the page's prose on every
  // bio-less profile. Only the template is replaced — a bio someone wrote is
  // their own words and stays, even when it is short enough for the meta above
  // to have padded it.
  if (!templated) return out;
  return out.replace(
    /(<p>)Connect with .+? on Riftn, the open source alternative to legacy media\.(<\/p>)/g,
    (m, a, b) => `${a}${attr}${b}`,
  );
}

/** The post record behind /app/post/<tokenId>, for the two fields the fn's
 *  HTML does not carry (format, topics). Null on any failure — the rewrite
 *  still runs on what the HTML holds. */
/**
 * Content for the crawler pages, read from the same public API the app uses.
 *
 * The 2026-09-13 Googlebot crawl found every profile, post and bounty page
 * under 200 words — 3,683 of 3,861 sitemap URLs, median 66 — and the six
 * category pages at 73–99. A crawler page was the title, the caption and the
 * nav; nothing else on it existed for Google to read. These put the page's
 * own substance into the HTML: the latest posts on a feed page, a creator's
 * recent posts on their profile, the comments and the author's other work on
 * a post. Every fetch is bounded and fails to an empty string, so a slow API
 * costs the section, never the page. Pure string functions below the fetch,
 * tested in src/test/crawler-page-content.test.ts.
 */
/**
 * Localised crawler pages — ?hl=<code> — and the hreflang cluster that ties
 * each one to its siblings.
 *
 * ?hl= rather than a path prefix because four locale codes — de, ha, no, uk
 * — are registered usernames whose profiles live at /de, /ha, /no and /uk.
 * A query parameter is a distinct URL to a crawler, cannot collide with a
 * route, and needs nothing changed in the router.
 *
 * A language is served only where the page is translated through and
 * through: title, description, heading AND body. The first version sent 17
 * routes out in 44–83 languages with the body left in English — about 1,100
 * URLs Google reads as English duplicates (it detects language from the
 * visible text, not from lang= or hreflang), 95 of them with a "translated"
 * title identical to the English one. public/seo-i18n.json
 * (scripts/build-seo-i18n.mjs) now carries only the languages real visitors
 * use, each with a body; any other ?hl= is not a page and 301s to the bare
 * URL. ?hl=en is the bare page and redirects to it too.
 */
let seoI18nPromise = null;
function seoI18nTable(env, requestUrl) {
  if (!seoI18nPromise) {
    seoI18nPromise = env.ASSETS.fetch(new URL('/seo-i18n.json', requestUrl), { headers: { Accept: 'application/json' } })
      .then((res) => (res.ok ? res.json() : {}))
      .catch(() => {
        seoI18nPromise = null;
        return {};
      });
  }
  return seoI18nPromise;
}

/** The URL locale key, limited to supported language-code shapes. */
function requestedLocale(url) {
  const raw = String(url.searchParams.get('hl') || '').toLowerCase();
  return /^(?:[a-z]{2}|zh_tw)$/.test(raw) ? raw : '';
}

function localizedUrl(route, lang) {
  return lang && lang !== 'en' ? `${APP_URL}${route}?hl=${lang}` : `${APP_URL}${route}`;
}

/**
 * The languages besides English a route is really served in: a title that is
 * not the English one, and a translated body to go under it. Anything short
 * of that is the English page again under another URL.
 */
function servedLocales(route, table) {
  const langs = (table && table[route]) || {};
  const en = langs.en;
  return Object.keys(langs)
    .filter((l) => {
      const t = langs[l];
      return l !== 'en' && /^(?:[a-z]{2}|zh_tw)$/.test(l) && t && t.title && (t.body || t.asset) && (t.asset || !en || t.title !== en.title);
    })
    .sort();
}

/** One <link rel="alternate"> per language search engines are offered, English as the bare URL, plus x-default. */
function hreflangLinks(route, table) {
  const langs = servedLocales(route, table).filter((l) => !table[route][l].readerOnly);
  if (!langs.length) return '';
  return [...langs, 'en']
    .sort()
    .map((l) => `<link rel="alternate" hreflang="${l === 'zh_tw' ? 'zh-TW' : l}" href="${localizedUrl(route, l)}">`)
    .concat(`<link rel="alternate" hreflang="x-default" href="${localizedUrl(route, 'en')}">`)
    .join('\n');
}

/**
 * Where a crawler asking for ?hl= goes instead, or null when the request is
 * for a page that exists. hl=en, a language the route is not served in,
 * anything that is not a language code lands on the bare URL. A translated
 * noindex page remains available to readers without joining the sitemap.
 */
function unservedLocaleRedirect(url, route, table) {
  if (!url.searchParams.has('hl')) return null;
  const hl = requestedLocale(url);
  if (hl && servedLocales(route, table).includes(hl)) return null;
  return localizedUrl(route, 'en');
}

/** og:locale values, in the territory form Facebook's own locale list uses. */
const OG_LOCALES = { en: 'en_US', ar: 'ar_AR', es: 'es_ES', fr: 'fr_FR', nl: 'nl_NL', tr: 'tr_TR', ha: 'ha_NG', hi: 'hi_IN', ja: 'ja_JP', ko: 'ko_KR', pt: 'pt_BR', tl: 'tl_PH', vi: 'vi_VN', zh: 'zh_CN', zh_tw: 'zh_TW' };
function ogLocale(lang) {
  return OG_LOCALES[lang] || lang + '_' + new Intl.Locale(lang).maximize().region;
}
const RTL_LOCALES = new Set(['ar', 'fa', 'he', 'sd', 'ug', 'ur']);

/**
 * og:locale for `lang` and og:locale:alternate for every other served
 * language. Rewrites the og:locale the page already carries (ogLocaleTag)
 * rather than adding a second one.
 */
function withOgLocale(html, lang, langs) {
  const tags = [
    ogLocaleTag(ogLocale(lang)),
    ...langs.filter((l) => l !== lang).map((l) => `<meta property="og:locale:alternate" content="${ogLocale(l)}">`),
  ].join('\n');
  const out = html.replace(/<meta property="og:locale:alternate" content="[^"]*">\n?/g, '');
  return /<meta property="og:locale" content="[^"]*">/.test(out)
    ? out.replace(/<meta property="og:locale" content="[^"]*">/, () => tags)
    : out.replace('</head>', () => `${tags}\n</head>`);
}

const NOINDEX_META = /<meta name="robots" content="[^"]*noindex/i;

/** A string as it appears inside jsonLdScript output. */
function jsonLdText(s) {
  return JSON.stringify(String(s)).slice(1, -1).replace(/</g, '\\u003c');
}

/**
 * The page in `hl`, or the English page carrying its cluster.
 *
 * A route served in no other language comes back untouched. A noindex page
 * is translated for readers without gaining a search-language cluster. The
 * bare indexable page gains the cluster and keeps its own canonical. A
 * translated page swaps the title, description, share-card text, heading,
 * breadcrumb, JSON-LD name and description, and the body between the
 * <!--hl-body--> markers its builder put around it; it declares its language
 * (and direction) and is canonical to its own ?hl= URL — every variant
 * self-canonical, every variant naming all the others, the only shape Google
 * honours.
 */
function localizePage(html, route, hl, table) {
  const langs = servedLocales(route, table);
  if (!langs.length) return html;
  const row = hl && langs.includes(hl) ? table[route][hl] : null;
  // A translated guide stays readable but is not offered to search.
  if (row?.readerOnly) {
    html = html
      .replace(/<link rel="alternate" hreflang="[^"]*" href="[^"]*">\n?/g, '')
      .replace(/(<meta name="robots" content=")[^"]*(">)/i, '$1noindex, follow$2');
  }
  const noindex = NOINDEX_META.test(html);
  const t = row && route === '/jobs' ? jobsDirectoryCopy(hl) : row;
  if (noindex && !t) return html;
  let out = noindex ? html : html.replace(/<link rel="alternate" hreflang="[^"]*" href="[^"]*">\n?/g, '').replace('</head>', () => `${hreflangLinks(route, table)}\n</head>`);
  out = withOgLocale(out, t ? hl : 'en', noindex ? [hl] : ['en', ...langs]);
  if (!t) return out;
  const en = table[route].en || {};
  const title = escHtml(t.title);
  const description = escHtml(t.description);
  const heading = escHtml(t.h1 || t.title);
  const self = localizedUrl(route, hl);
  const englishHeading = (out.match(/<h1[^>]*>([^<]*)<\/h1>/i) || [])[1];
  // JSON-LD names the page by the strings the page itself carried, which are
  // not always the locale file's English row, so both are swapped.
  const unescaped = (s) => String(s || '')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const jsonLdSwaps = [
    [en.title, t.title],
    [unescaped((out.match(/<title>([^<]*)<\/title>/i) || [])[1]), t.title],
    [en.description, t.description],
    [unescaped((out.match(/<meta name="description" content="([^"]*)">/i) || [])[1]), t.description],
  ].filter(([from]) => from);
  out = out
    .replace(/<html lang="[^"]*"(?: dir="[^"]*")?/i, `<html lang="${hl === 'zh_tw' ? 'zh-TW' : hl}"${RTL_LOCALES.has(hl) ? ' dir="rtl"' : ''}`)
    .replace(/(<title>)[^<]*(<\/title>)/i, (m, a, b) => `${a}${title}${b}`)
    .replace(/(<meta (?:property|name)="(?:og:title|twitter:title)" content=")[^"]*(">)/g, (m, a, b) => `${a}${title}${b}`)
    .replace(
      /(<meta (?:property|name)="(?:description|og:description|twitter:description)" content=")[^"]*(">)/g,
      (m, a, b) => `${a}${description}${b}`,
    )
    .replace(/(<link rel="canonical" href=")[^"]*(">)/i, (m, a, b) => `${a}${self}${b}`)
    .replace(/(<meta property="og:url" content=")[^"]*(">)/i, (m, a, b) => `${a}${self}${b}`)
    .replace(/(<meta name="twitter:url" content=")[^"]*(">)/i, (m, a, b) => `${a}${self}${b}`)
    .replace(/(<h1[^>]*>)[^<]*(<\/h1>)/i, (m, a, b) => `${a}${heading}${b}`)
    .replace(/<!--hl-body-->[\s\S]*?<!--\/hl-body-->/, () => `<!--hl-body-->${t.body}<!--/hl-body-->`)
    .replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/g, (m, a, json, b) => {
      let next = json;
      for (const [from, to] of jsonLdSwaps) next = next.split(`"${jsonLdText(from)}"`).join(`"${jsonLdText(to)}"`);
      return `${a}${next}${b}`;
    });
  // The breadcrumb repeats the heading. A page whose opening paragraph is not
  // its builder's own (the homepage's comes from the ssr-seo function) carries
  // a translation of it as `lede`.
  if (englishHeading) out = out.split(`› ${englishHeading}</p>`).join(`› ${heading}</p>`);
  if (t.lede) out = out.replace(/(<\/h1>\s*)<p>[^<]*<\/p>/i, (m, a) => `${a}<p>${escHtml(t.lede)}</p>`);
  return localizeStructuredData(localizePublicChrome(out, route, hl, table), route, hl, t);
}

const DEHUB_API = 'https://api.dehub.io/api';
async function fetchFeedRows(query, limit = 12) {
  return (await fetchFeedRowsOrNull(query, limit)) || [];
}

/** fetchFeedRows, but null when the API did not answer — so "no posts" and
 *  "could not ask" stay two different things where that decides indexing. */
async function fetchFeedRowsOrNull(query, limit = 12) {
  try {
    const res = await fetch(
      `${DEHUB_API}/feed?limit=${limit}&status=minted&sortBy=createdAt&sortOrder=desc&${query}`,
      { signal: AbortSignal.timeout(6000) },
    );
    if (!res.ok) return null;
    const json = await res.json();
    return Array.isArray(json?.result) ? json.result : null;
  } catch {
    return null;
  }
}

/** The account behind a handle (address, displayName, uploads), or null on any failure. */
/**
 * Whose wrap up a link opens, or null. The API answers only for a link whose
 * owner lets it show their name, and a username is never such a link.
 */
async function fetchYearOwner(link, year) {
  if (!/^[A-Za-z0-9]{18}$/.test(link)) return null;
  try {
    const res = await fetch(`${DEHUB_API}/post-stats/year/link/${link}?year=${year}`, { signal: AbortSignal.timeout(5000) });
    const owner = res.ok ? (await res.json())?.result : null;
    return owner && typeof owner.address === 'string' ? owner : null;
  } catch {
    return null;
  }
}

async function fetchAccountInfo(handle) {
  try {
    const res = await fetch(`${DEHUB_API}/account_info/${encodeURIComponent(handle)}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const account = data && typeof data.result === 'object' ? data.result : data;
    return account && typeof account.address === 'string' ? account : null;
  } catch {
    return null;
  }
}

/** Short stable hash (FNV-1a, base36) used to version invite card image URLs. */
function inviteCardTag(input) {
  let h = 0x811c9dc5;
  const text = String(input || '');
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

// Use the same verified inviter for the title and card. The account's
// identity and current media paths version the image on every new unfurl.
export async function refreshReferralCard(html, pathname, requestUrl) {
  const match = /^\/r\/([a-z0-9_-]{3,40})(?:\/|$)/i.exec(pathname);
  if (!match) return html;
  const code = match[1].toUpperCase();
  const profile = await resolveInviteProfile(code, supabaseRows, fetchAccountInfo);
  if (profile === undefined) return html;
  const params = new URL(requestUrl || pathname, APP_URL).searchParams;
  const requestedPass = params.get('pass');
  const background = backgroundId(params.get('bg'));
  const design = passStyle(requestedPass);
  const styled = requestedPass || background !== 'cover';
  const baseImage = profile ? inviteImageUrl(code, inviteCardTag(JSON.stringify([
    profile.id, profile.name, profile.username, profile.avatar, profile.banner, design, background, INVITE_EDITION,
  ]))) : shareImage('invite');
  const image = profile && styled ? withPass(baseImage, design, background) : baseImage;
  let out = html.replace(/https:\/\/[^"'<\s]+\/functions\/v1\/affiliate-share-image\?[^"'<\s]+/g, () => image);
  const title = profile ? profile.name + ' invited you to Riftn' : 'Join Riftn';
  const old = out.match(/property="og:title" content="([^"]*? invited you to Riftn[^"]*)"/)?.[1];
  if (old) {
    const jsonTitle = escJsonText(decodeFnText(old).replace(/&amp;/g, '&'));
    const safeTitle = escFnAttr(title.replace(/&/g, '&amp;'));
    const safeJson = escJsonText(title).replace(/</g, '\\u003c');
    out = out.split(/(<script\b[^>]*>[\s\S]*?<\/script>)/gi).map((part, index) =>
      index % 2 ? part.split(jsonTitle).join(safeJson) : part.split(old).join(safeTitle),
    ).join('');
  }
  let linkTag = '';
  try {
    linkTag = (new URL(requestUrl).searchParams.get('n') || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12);
  } catch { /* no tag */ }
  if (linkTag || styled) {
    const query = new URLSearchParams();
    if (linkTag) query.set('n', linkTag);
    if (requestedPass) query.set('pass', design);
    if (background !== 'cover') query.set('bg', background);
    out = out.split(`"${APP_URL}/r/${code}"`).join(`"${APP_URL}/r/${code}?${query}"`);
  }
  return out;
}

/**
 * A creator who turned "Allow AI scraping" off (customs.aiScraping === 'deny',
 * see src/lib/ai-scraping.ts) gets the opt-out in the HTML crawlers are served:
 * `noai, noimageai` on the robots meta and the TDMRep `tdm-reservation` meta.
 * The app sets the same tags in the browser, but AI crawlers run no script, so
 * without this they never saw the choice. Anything other than 'deny' is allow.
 */
function aiTrainingReserved(customs) {
  return !!customs && typeof customs === 'object' && customs.aiScraping === 'deny';
}

function reserveAiTraining(html) {
  if (/<meta name="robots"[^>]*>/i.test(html)) {
    html = html.replace(/<meta name="robots" content="([^"]*)"\s*\/?>/i, (m, content) =>
      /noai/i.test(content) ? m : `<meta name="robots" content="${content}, noai, noimageai">`);
  } else {
    html = html.replace('</head>', () => '<meta name="robots" content="noai, noimageai"></head>');
  }
  return html
    .replace(/<meta name="tdm-reservation"[^>]*>/gi, '')
    .replace('</head>', () => '<meta name="tdm-reservation" content="1"></head>');
}

/** Adds (or tightens) a page's robots meta to `noindex, follow`. */
function noindexPage(html) {
  if (/<meta name="robots"[^>]*>/i.test(html)) {
    return html.replace(/<meta name="robots"[^>]*>/i, '<meta name="robots" content="noindex, follow">');
  }
  return html.replace('</head>', '<meta name="robots" content="noindex, follow"></head>');
}

/**
 * A profile with no post a signed-out visitor can see is a name and an
 * avatar: in the 2026-09-29 sample those pages were 48–68 words of template,
 * and they are what a thin-content judgement is made of. The profile
 * sitemap already leaves them out (the API only lists accounts with a
 * visible post); this keeps a crawler that arrives by a link from indexing
 * one either. Only a definite zero counts — an API that did not answer
 * leaves the page as it was.
 */
export function profileHasNoPosts(account, rows) {
  if (!account) return false;
  // The posts we just listed win over the account's upload counter, which
  // lags: profiles with a visible post but uploads 0 were marked noindex
  // while the profile sitemap offered them to Google.
  if (Array.isArray(rows)) return rows.length === 0;
  return Number(account.uploads) === 0;
}

/**
 * The address a list links a post by: its readable slug where the row carries
 * one, else its number. /app/post/<number> answers with a 301 to the slug, so
 * a list that links by number sends a crawler through a redirect for every
 * post and Search Console files each one under "Page with redirect". Same
 * shape test as articleSlugOf, so a link written here always resolves.
 */
function postLinkSegment(row) {
  const slug = row && typeof row.articleSlug === 'string' ? row.articleSlug : '';
  const readable = /^[a-z0-9][a-z0-9-]{0,120}$/.test(slug) && /[a-z]/.test(slug) && !/^[a-f\d]{24}$/.test(slug);
  return readable ? slug : String(Number(row && row.tokenId));
}

/** What a feed row is called in a list: its title, else its caption's opening
 *  words (same rule as the post page's own title), else its id. */
function cleanComposerText(value) {
  return String(value || '').replace(/\[soundtrack:[^\]]*(?:\]|$)/gi, '').trim();
}

function postLabel(row) {
  const name = cleanComposerText(row.title || row.name).replace(/\s+/g, ' ').trim();
  if (!titleSaysNothing(name)) return truncate(name, 90);
  const caption = postCaption('', row, false);
  const description = caption || (row.mediaDescriptions || []).find(Boolean) || (row.mediaCaptions || []).find(Boolean);
  if (description) return clipAtWord(description, POST_CAPTION_TITLE_MAX);
  const [format] = postKind(row, '');
  const author = row.displayName || row.username || row.mintername;
  const day = /^\d{4}-\d{2}-\d{2}/.exec(String(row.createdAt || ''))?.[0];
  const label = format.charAt(0).toUpperCase() + format.slice(1);
  return label + (author ? ' by ' + author : '') + (day ? ' on ' + day : '');
}

function postListHtml(heading, rows, { author = true } = {}) {
  const items = (Array.isArray(rows) ? rows : [])
    .filter((r) => r && Number.isFinite(Number(r.tokenId)))
    .map((r) => {
      const who = author ? String(r.displayName || r.username || '').replace(/\s+/g, ' ').trim() : '';
      const views = Number(r.totalViews) || 0;
      const tail = [who && `<span data-public-by>by ${escHtml(who)}</span>`, views > 0 && `<span data-public-views="${views}">${views.toLocaleString('en-US')} views</span>`]
        .filter(Boolean)
        .join(' · ');
      return `<li><a data-creator-copy href="${APP_URL}/app/post/${postLinkSegment(r)}">${escHtml(postLabel(r))}</a>${tail ? `, ${tail}` : ''}</li>`;
    });
  if (!items.length) return '';
  return `<section class="dh-list"><h2>${escHtml(heading)}</h2><ul>${items.join('')}</ul></section>`;
}

/** The shorts lane is a duration cut on videos, not a post type — same rule as the SPA. */
function shortsOf(rows, max = 12) {
  return (Array.isArray(rows) ? rows : [])
    .filter((r) => {
      const d = Number(r && r.videoDuration);
      return d > 0 && d <= 60;
    })
    .slice(0, max);
}

async function sectionLiveHtml(key, rowsOf = fetchFeedRows) {
  if (key === 'videos') return postListHtml('Latest videos', await rowsOf('postType=video'));
  if (key === 'images') return postListHtml('Latest images', await rowsOf('postType=feed-images'));
  if (key === 'shorts') return postListHtml('Latest shorts', shortsOf(await rowsOf('postType=video', 100)));
  if (key === 'explore') return postListHtml('Latest on Riftn', await rowsOf(''));
  if (key === 'music') return postListHtml('Latest tracks', await rowsOf('postType=feed-audio'));
  return '';
}

function threadNodes(record, postUrl) {
  const nodes = new Map();
  const parents = new Map();
  for (const row of record?.comments || []) {
    if (row.notFound || row.hiddenByCreator || row.isHidden || row.isDeleted) continue;
    const text = String(row.content || '').trim();
    if (!text) continue;
    const id = String(row.id ?? '');
    const user = row.user?.username ? row.user : row.writor;
    const name = row.user?.displayName || user?.username;
    const profile = postUrl && user?.username && couldBeProfileSegment(user.username.toLowerCase(), SYSTEM_ROUTES);
    const node = {
      '@type': 'Comment', text,
      ...(name && { author: { '@type': 'Person', name, ...(profile && { url: APP_URL + '/' + encodeURIComponent(user.username) }) } }),
      ...(row.createdAt && { datePublished: row.createdAt }),
      ...(/^\d+$/.test(id) && postUrl && { url: postUrl + '?c=' + id + '#comment-' + id }),
    };
    nodes.set(id || Symbol(), node);
    if (row.parentId != null) parents.set(id, String(row.parentId));
    for (const child of row.replyIds || []) if (!parents.has(String(child))) parents.set(String(child), id);
  }
  const roots = [];
  for (const [id, node] of nodes) {
    const parent = nodes.get(parents.get(id));
    const seen = new Set([id]);
    let ancestor = parents.get(id);
    while (nodes.has(ancestor) && !seen.has(ancestor)) {
      seen.add(ancestor);
      ancestor = parents.get(ancestor);
    }
    if (parent && !seen.has(ancestor)) (parent.comment ||= []).push(node);
    else roots.push(node);
  }
  return roots;
}

function commentsHtml(record, nodes = threadNodes(record)) {
  if (!nodes.length) return '';
  function list(items) {
    return '<ul>' + items.map(node => {
      const who = node.author && escHtml(node.author.name);
      const by = node.author?.url ? '<a href="' + escHtml(node.author.url) + '">' + who + '</a>' : who;
      const id = node.url?.split('#')[1];
      // The comment is on this page, so its link stays on it. A ?c= address
      // is the same post again, and gave crawlers one more copy per comment.
      const link = id ? ' <a href="#' + id + '">Permalink</a>' : '';
      const date = node.datePublished ? ' <time datetime="' + escHtml(node.datePublished) + '">' + escHtml(String(node.datePublished).slice(0, 10)) + '</time>' : '';
      return '<li' + (id ? ' id="' + id + '"' : '') + '>' + (by ? '<strong>' + by + '</strong>: ' : '') +
        escHtml(node.text).replace(/\n/g, '<br>') + date + link + (node.comment ? list(node.comment) : '') + '</li>';
    }).join('') + '</ul>';
  }
  const n = Number(record?.commentCount) || nodes.length;
  return '<section class="dh-list"><h2>' + n.toLocaleString('en-US') + (n === 1 ? ' comment' : ' comments') + '</h2>' + list(nodes) + '</section>';
}

async function readThreadPage(postId, page, focus) {
  const query = new URLSearchParams({ page: String(page), limit: '20' });
  if (focus && /^\d+$/.test(focus)) query.set('commentId', focus);
  try {
    const response = await fetch('https://api.dehub.io/api/nft/' + encodeURIComponent(postId) + '/comments?' + query, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return null;
    const { result } = await response.json();
    return Array.isArray(result?.items) ? result : null;
  } catch {
    return null;
  }
}

function postFactsHtml(record) {
  if (!record) return '';
  const facts = [];
  const views = Number(record.totalViews) || 0;
  const likes = Number(record.reactionCounts && record.reactionCounts.like) || (typeof record.like === 'number' ? record.like : 0);
  const seconds = Number(record.videoDuration) || 0;
  if (views) facts.push(`${views.toLocaleString('en-US')} views`);
  if (likes) facts.push(`${likes.toLocaleString('en-US')} likes`);
  if (seconds > 0) facts.push(`${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`);
  const topics = (Array.isArray(record.category) ? record.category : [])
    .map((c) => String(c || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 6);
  const line = facts.length ? `<p>${escHtml(facts.join(' · '))}</p>` : '';
  const tags = topics.length ? `<p>Topics: ${topics.map((t) => escHtml(t)).join(', ')}</p>` : '';
  return line + tags;
}

/**
 * A crawlable link from a post to its author. The fn's post page named the
 * author only in text and JSON-LD, so no post linked to any profile: profiles
 * were reachable by crawling only from the homepage's latest ten and from
 * each other. `isProfile` is the router's own test, so a handle that is also
 * a route (`admin`, `explore`) never becomes a link to the wrong page.
 */
function injectPostByline(html, record, isProfile) {
  const username = String((record && (record.mintername || record.username)) || '').trim().replace(/^@+/, '');
  if (!username || !isProfile(username.toLowerCase())) return html;
  const name = String((record && (record.minterDisplayName || record.displayName)) || '').replace(/\s+/g, ' ').trim();
  const label = name && name.toLowerCase() !== username.toLowerCase() ? `${name} (@${username})` : `@${username}`;
  const byline = `<p class="dh-byline">By <a href="${APP_URL}/${encodeURIComponent(username)}">${escHtml(label)}</a></p>`;
  // A function, so a `$&` in somebody's name stays the text it is.
  return html.replace(/<\/h1>/i, () => `</h1>\n    ${byline}`);
}

/** Seconds as an ISO 8601 duration (`PT1H1M18S`), or '' when unknown. */
function isoDuration(seconds) {
  const total = Math.round(Number(seconds));
  if (!(total > 0)) return '';
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `PT${h ? `${h}H` : ''}${m ? `${m}M` : ''}${s ? `${s}S` : ''}`;
}

/** The post's video file on the CDN: the record's own path, else the fn's og:video. */
function watchFileUrl(raw) {
  // Same legacy keys as getMediaUrl. Leave signed and third-party URLs intact.
  const url = /^https?:\/\//i.test(raw) ? raw : `${CDN_ORIGIN}/${raw.replace(/^\/+/, '')}`;
  if (!onMedia(url)) return url;
  const legacy = new URL(url).pathname.match(/^\/(?:streams\/video|videos)\/(\d+)$/);
  return legacy ? `${CDN_ORIGIN}/videos/${legacy[1]}.mp4` : url;
}

function postVideoUrl(html, record) {
  const raw = String((record && record.videoUrl) || '').trim();
  if (raw) return watchFileUrl(raw);
  const og = html.match(/<meta property="og:video(?::secure_url)?" content="([^"]+)">/);
  return og ? watchFileUrl(decodeFnText(og[1])) : '';
}

// Only an anonymous, finished public replay on the media CDN has a durable
// file address. Never copy a signed playback link or a live manifest to HTML.
export function publicReplayFile(record) {
  if (!publicThreadAllowed(record) || liveShareState(record) !== 'replay') return '';
  const file = record.stream.recording.url;
  if (!onMedia(file, '/replays/')) return '';
  return /\/replays\/[a-zA-Z0-9_-]+\.mp4$/.test(file) ? file : '';
}

/**
 * A video post as a watch page. The fn rendered the thumbnail as an <img>
 * and nothing else, so Google's video indexing found no video on the page;
 * and its VideoObject pointed embedUrl at the post page itself (not a
 * player) and fell back to "now" for uploadDate, so every crawl of an old
 * video called it new. This puts a real <video> where the thumbnail was
 * (the thumbnail stays inside it, for anything that cannot play video), and
 * rewrites the VideoObject from the post record: the file, its real upload
 * date, its length.
 */
function enrichVideoPost(html, record, pageUrl) {
  if (postKind(record, html)[0] !== 'video') return html;
  // A paid or subscriber-only file answers 403 to everyone without access, so
  // naming it gives a shared link a player that never starts. The cover stays.
  if (record?.streamInfo?.isPayPerView || record?.plansDetails?.some((plan) => plan?.chains?.some((chain) => chain?.isPublished))) {
    return html.replace(/[ \t]*<meta (?:property|name)="(?:og:video|twitter:player)[^"]*" content="[^"]*"[^>]*>\n?/gi, '');
  }
  const media = postVideoUrl(html, record);
  if (!media) return html;
  const image = (html.match(/<meta property="og:image" content="([^"]*)">/) || [])[1] || '';
  // Use one stable thumbnail across the player, structured data and sitemap.
  const poster = transformedImageUrl(servedImagePaths(decodeFnText(image)));
  const { w, h, v } = record?.videoInfo || {};
  // v3 includes rotation. Older probes can report a portrait file sideways.
  const isPublic = publicThreadAllowed(record);
  const sized = isPublic && Number.isInteger(v) && v >= 3 && [w, h].every(n => Number.isInteger(n) && n > 0 && n <= 16384);
  const preload = isPublic && onMedia(media) && !/[?#]/.test(media) ? 'metadata' : 'none';
  const dimensions = sized ? ' width="' + w + '" height="' + h + '"' : '';
  if (sized) {
    html = html.replace(/<meta property="og:video:(?:width|height)" content="[^"]*">/gi, '')
      .replace(/<meta property="og:video" content="[^"]*">/i, tag =>
        tag + '<meta property="og:video:width" content="' + w + '"><meta property="og:video:height" content="' + h + '">');
  }
  const type = /\.webm(?:$|\?)/i.test(media) ? 'video/webm' : 'video/mp4';
  // Legacy video documents can lack a heading. Give the player an anchor
  // before the later metadata pass, which otherwise inserts the heading too late.
  if (!/<h1\b/i.test(html)) {
    const title = html.match(/<title>([^<]+)<\/title>/i)?.[1];
    if (title) html = html.replace(/<main\b[^>]*>/i, tag => tag + '<h1>' + escHtml(decodeFnText(title)) + '</h1>');
  }
  const out = html.replace(/(<meta property="og:video(?::secure_url|:url)?" content=")[^"]*"/gi,
    (_, prefix) => prefix + escFnAttr(media) + '"').replace(/<\/h1>([\s\S]*)/i, (_, content) => {
    const thumbnail = content.match(/<img\b[^>]*>/i)?.[0] || '';
    const player = `<video id="video" class="dh-watch-player" controls playsinline preload="${preload}"${dimensions}${poster ? ` poster="${escFnAttr(poster)}"` : ''}><source src="${escFnAttr(media)}" type="${type}">${thumbnail}</video>`;
    return `</h1>\n    ${player}${thumbnail ? content.replace(thumbnail, '') : content}`;
  });

  return rewriteJsonLd(out, (data) => {
    const nodes = Array.isArray(data['@graph']) ? data['@graph'] : [data];
    const video = nodes.find((n) => n && n['@type'] === 'VideoObject');
    if (!video) return null;
    const article = nodes.find((n) => n && n['@type'] === 'Article');
    video.contentUrl = media;
    if (pageUrl) {
      video['@id'] = pageUrl + '#video';
      video.mainEntityOfPage = pageUrl;
    }
    delete video.embedUrl;
    const uploaded = (record && record.createdAt) || (article && article.datePublished);
    if (uploaded) video.uploadDate = uploaded;
    if (poster && poster.startsWith(IMAGE_TRANSFORM_BASE)) video.thumbnailUrl = poster;
    else if (!video.thumbnailUrl && poster) video.thumbnailUrl = poster;
    if (sized) {
      video.width = w;
      video.height = h;
    }
    if (!video.name && article && article.headline) video.name = article.headline;
    if (!video.description && video.name) video.description = video.name;
    // Search Console: "Missing field url (in author)" on every video.
    const authored = nodes.find((n) => n && n !== video && n.author && n.author.url);
    const handle = String(record?.mintername || record?.username || '').trim().replace(/^@+/, '');
    const authorUrl = authored?.author.url || (handle && couldBeProfileSegment(handle.toLowerCase(), SYSTEM_ROUTES)
      ? APP_URL + '/' + encodeURIComponent(handle) : '');
    if (authorUrl && video.author && typeof video.author === 'object' && !video.author.url) video.author.url = authorUrl;
    const duration = isoDuration(record && record.videoDuration);
    if (duration) video.duration = duration;
    return data;
  });
}

/** Puts crawler content ahead of a page's "Open on Riftn" call to action, or at the end of the body. */
/**
 * The channel guide for the /tv crawler page: every active channel by name,
 * under its country or theme, biggest group first. Empty when the read fails,
 * so the page falls back to its description alone.
 */
export function tvViewingHelp(language) {
  const copy = {
    en: ['How to watch free live TV', 'Choose a country or genre in the guide, then select a channel. On a TV, open riftn.com/tv in the browser and use your remote to change channels.', 'Install Riftn on Android TV, Google TV or Fire TV'],
    es: ['Cómo ver televisión en directo gratis', 'Elige un país o género en la guía y selecciona un canal. En el televisor, abre riftn.com/tv en el navegador y cambia de canal con el mando.', 'Instalar Riftn en Android TV, Google TV o Fire TV'],
    fr: ['Comment regarder la télévision en direct gratuitement', 'Choisissez un pays ou un genre dans le guide, puis une chaîne. Sur votre téléviseur, ouvrez riftn.com/tv dans le navigateur et changez de chaîne avec la télécommande.', 'Installer Riftn sur Android TV, Google TV ou Fire TV'],
    nl: ['Gratis live tv kijken', 'Kies een land of genre in de gids en selecteer een zender. Open riftn.com/tv in de browser van je tv en wissel van zender met de afstandsbediening.', 'Installeer Riftn op Android TV, Google TV of Fire TV'],
    tr: ['Ücretsiz canlı TV nasıl izlenir?', 'Rehberden bir ülke veya tür seçip bir kanal açın. Televizyonunuzun tarayıcısında riftn.com/tv adresini açın ve kumandayla kanal değiştirin.', 'Android TV, Google TV veya Fire TV için Riftn kurulumu'],
    ar: ['كيفية مشاهدة التلفزيون المباشر مجانًا', 'اختر بلدًا أو فئة من الدليل، ثم اختر قناة. افتح riftn.com/tv في متصفح التلفزيون واستخدم جهاز التحكم لتغيير القنوات.', 'تثبيت Riftn على Android TV أو Google TV أو Fire TV'],
  };
  if (!Object.hasOwn(copy, language)) return '';
  const [heading, text, label] = copy[language];
  return `<section><h2>${heading}</h2><p>${text}</p><p><a href="${APP_URL}/tv-app">${label}</a></p></section>`;
}

export function tvGuideHtml(rows) {
  if (!Array.isArray(rows) || !rows.length) return '';
  const groups = new Map();
  for (const row of rows) {
    const name = String(row?.name || '').replace(/\s*\(\d+p\)/gi, '').trim();
    if (!name) continue;
    const raw = String(row?.country || '').trim();
    const group = !raw || /^undefined$/i.test(raw) ? 'Other' : raw.replace(/\s*;\s*/g, ', ');
    if (!groups.has(group)) groups.set(group, new Set());
    groups.get(group).add(name);
  }
  const sorted = [...groups.entries()].sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0]));
  const total = sorted.reduce((sum, [, names]) => sum + names.size, 0);
  if (!total) return '';
  const sections = sorted.map(([group, names]) =>
    `<h3 style="font-size:14px;margin:16px 0 4px">${escHtml(group)} (${names.size})</h3><p style="margin:0">${[...names].map(escHtml).join(', ')}</p>`).join('');
  return `<section style="max-width:600px;margin:24px auto;text-align:left"><h2 style="font-size:16px">Channel guide: ${total} free live channels in ${sorted.length} groups</h2>${sections}</section>`;
}

function injectBeforeCta(html, sectionHtml) {
  if (!sectionHtml) return html;
  const cta = html.search(/<p[^>]*><a class="dh-cta"/);
  if (cta > -1) return `${html.slice(0, cta)}${sectionHtml}\n    ${html.slice(cta)}`;
  return html.replace('</body>', () => `${sectionHtml}</body>`);
}

/** The wallet a proxied profile page belongs to, read off its own avatar URL. */
function profileAddressOf(html) {
  const m = String(html).match(/\/avatars\/(0x[0-9a-fA-F]{40})\b/);
  return m ? m[1].toLowerCase() : '';
}

/** 'missing' only when the API answers 404 for the post; 'processing' when it
 *  is a video that has not finished (or failed) encoding, which may still come
 *  back; 'unknown' on a limit, error or timeout. */
export async function postLookupStatus(tokenId) {
  try {
    const res = await fetch(`https://api.dehub.io/api/nft_info/${encodeURIComponent(tokenId)}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (res.status === 403) {
      // Only a confirmed privacy refusal is a permanent miss for this crawl.
      // A gateway denial or a temporary restriction must remain retryable.
      const body = await res.json().catch(() => null);
      return body?.error === 'This content is from a private account. Follow the creator to view.'
        ? 'private' : 'unknown';
    }
    if (res.status === 404) {
      const body = await res.json().catch(() => null);
      return body && body.processing ? 'processing' : 'missing';
    }
    if (!res.ok) return 'unknown';
    const data = await res.json();
    return data?.result || data?.tokenId ? 'found' : 'unknown';
  } catch {
    return 'unknown';
  }
}

async function fetchPostRecord(tokenId) {
  try {
    const res = await fetch(`https://api.dehub.io/api/nft_info/${encodeURIComponent(tokenId)}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.result || (data?.tokenId ? data : null);
  } catch {
    return null;
  }
}

/**
 * Share images the deployed fn advertises that do not resolve to an image.
 * A sweep of all 2,000 sitemap posts on 2026-09-02 found 434 (22%) whose
 * og:image was one of three things:
 *
 * - 336 pointed at `<cdn>/nfts/images/<id>.<ext>`, which the CDN answers
 *   403 (AccessDenied is its "missing key"). The API still carries that
 *   path in `imageUrl`, but every one of those files now lives at
 *   `<cdn>/images/<id>.<ext>` — 336 of 336 checked.
 * - 57 resolved, but as `application/octet-stream`: avatars saved with an
 *   `.octet-stream` extension, and `.jpg` uploads whose object has no
 *   content type. Crawlers that trust the header draw nothing.
 * - 39 text posts pointed at the fn's own text-card renderer
 *   (`/functions/v1/og-image?post_id=`), which 302s to the 200-square logo
 *   on every call now.
 *
 * Repairs, in that order: move the legacy path; route every CDN image through
 * Cloudflare's image transform on this zone, which re-encodes to JPEG with a
 * real content type (and sizes avatars to the 400×400 the fn declares); and
 * swap the dead renderer for the brand card. Only image contexts are touched —
 * og:video and the mp4 behind it stay as they are — and only the CDN host is
 * transformed, since the transform refuses the Supabase origin.
 */
const CDN_ORIGIN = MEDIA_ORIGIN;
/** Old records name `nfts/images/`; the files are served from `images/`. */
const servedImagePaths = (text) => [SPACES_ORIGIN, RIFTN_MEDIA_ORIGIN].reduce((out, origin) => out.split(`${origin}/nfts/images/`).join(`${origin}/images/`), text);
// Image transforms are enabled on the dehub.io zone, which stays ours.
const IMAGE_TRANSFORM_BASE = 'https://dehub.io/cdn-cgi/image/';
// The dehub.io transform refuses a riftn.com source (403, another zone), so
// our own pictures are named on dehub.io; it follows the 301 to riftn.com.
const TRANSFORM_SOURCE_ORIGIN = 'https://dehub.io';

function transformedImageUrl(url) {
  if (!onMedia(url)) return url;
  const options = onMedia(url, '/avatars/')
    ? 'format=jpeg,width=400,height=400,fit=cover'
    : 'format=jpeg,width=1200,fit=scale-down';
  return `${IMAGE_TRANSFORM_BASE}${options}/${url}`;
}

/**
 * Share cards made true 1200x630.
 *
 * A declared og:image size has to be the real one — communities declared
 * 400x400 for avatars that are 500x500 or 1536x1024, and Facebook and X
 * crop or letterbox by what they are told — and a card should not be a
 * 2 MB PNG (the /stages/1 cover was 2.2 MB, two community avatars 1.9 MB).
 * Routing the picture through the image transform fixes both at once: the
 * output is 1200x630 JPEG whatever went in, cached at the edge. Avatars are
 * padded onto black (as profileBannerCard does) so a face is not cropped
 * to a strip; everything else is cover-cropped, which is what the platforms
 * would do to it anyway.
 *
 * The transform accepts the CDN directly but refuses the Supabase origin, so
 * Supabase-hosted pictures are read through the same-zone relay under
 * OG_SOURCE_PREFIX (ogSourceResponse). Returns null for any other host: its
 * size cannot be known without fetching it, so it goes out undeclared.
 */
const SUPABASE_STORAGE_PUBLIC = 'https://aigxuutjaqsywioxjefr.supabase.co/storage/v1/object/public';
const OG_SOURCE_PREFIX = '/_og/';
const CARD_COVER = 'fit=cover,width=1200,height=630,format=jpeg,quality=80';
const CARD_PAD = 'fit=pad,width=1200,height=630,background=%23000000,format=jpeg,quality=80';

function shareCardImage(url) {
  if (!url) return null;
  // Already a 1200x630 card: one of ours, or one this function made.
  if (url.startsWith(`${APP_URL}/og/`) || url === SHARE_IMAGE) return url;
  if (url.startsWith(`${APP_URL}/_og/stage/`)) return url;
  if (/^https:\/\/riftn\.com\/_og\/(?:event|community|clip|dex|costream|pack)\/v\d+\//.test(url)) return url;
  if (url.startsWith(`${IMAGE_TRANSFORM_BASE}fit=`)) return url;
  // Undo an earlier transform (the fn's avatar crop, repairProxiedImages'
  // scale-down) so the card is cut from the original.
  const src = url.replace(/^https:\/\/dehub\.io\/cdn-cgi\/image\/[^/]+\//, '');
  let source = null;
  if (onMedia(src)) source = src;
  else if (src.startsWith(`${SUPABASE_STORAGE_PUBLIC}/`)) {
    source = `${TRANSFORM_SOURCE_ORIGIN}${OG_SOURCE_PREFIX}storage/${src.slice(SUPABASE_STORAGE_PUBLIC.length + 1)}`;
  }
  if (!source) return null;
  const options = /\/avatars?[/_.-]/i.test(src) ? CARD_PAD : CARD_COVER;
  return `${IMAGE_TRANSFORM_BASE}${options}/${source}`;
}

/**
 * Point a proxied page's og:image/twitter:image at its shareCardImage and
 * declare what that now is. A picture on a host the transform can't reach
 * keeps its URL and loses any size the fn claimed for it.
 */
function cardProxiedImage(html) {
  const m = html.match(/<meta property="og:image" content="([^"]*)">/);
  if (!m) return html;
  const card = shareCardImage(m[1].replace(/&amp;/g, '&'));
  if (!card) {
    return html.replace(/<meta property="og:image:(?:width|height)" content="[^"]*">\s*/g, '');
  }
  const attr = card.replace(/&/g, '&amp;');
  let out = html
    .replace(/(<meta (?:property="og:image(?::secure_url)?"|name="twitter:image") content=")[^"]*(">)/g, (x, a, b) => `${a}${attr}${b}`)
    .replace(/(<meta property="og:image:type" content=")[^"]*(">)/g, `$1${/\.png$/.test(card) ? 'image/png' : 'image/jpeg'}$2`)
    .replace(/(<meta name="twitter:card" content=")[^"]*(">)/g, '$1summary_large_image$2');
  if (/og:image:width/.test(out)) {
    out = out
      .replace(/(<meta property="og:image:width" content=")[^"]*(">)/g, '$11200$2')
      .replace(/(<meta property="og:image:height" content=")[^"]*(">)/g, '$1630$2');
  } else {
    out = out.replace(/(<meta property="og:image" content="[^"]*">)/, '$1\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">');
  }
  if (!/name="twitter:image"/.test(out)) {
    out = out.replace('</head>', () => `<meta name="twitter:image" content="${attr}"></head>`);
  }
  return out;
}

/**
 * X's player card needs an HTTPS page that plays the video in an iframe; the
 * fn pointed twitter:player (and :stream) at the raw MP4 — 112 MB for one
 * post — which X rejects, so the card failed outright. There is no embeddable
 * player route, so a video post shares as a large image card of its poster.
 * og:video stays: Facebook and most other scrapers do play the file.
 */
function dropTwitterPlayer(html) {
  return html
    .replace(/<meta name="twitter:player(?::[a-z_:]+)?" content="[^"]*">\s*/g, '')
    .replace(/(<meta name="twitter:card" content=")player(">)/g, '$1summary_large_image$2');
}

/**
 * Structured data on the fn's pages, rewritten in place: each JSON-LD block is
 * parsed, handed to `edit`, and re-serialised when `edit` returns a value. A
 * block that does not parse, or that `edit` declines, is left byte-for-byte.
 */
function rewriteJsonLd(html, edit) {
  return html.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/g, (m, open, body, close) => {
    let value;
    try {
      value = JSON.parse(body);
    } catch {
      return m;
    }
    const next = value && typeof value === 'object' ? edit(value) : null;
    return next ? `${open}${jsonLdScript(next)}${close}` : m;
  });
}

/**
 * A profile as ProfilePage { mainEntity: Person }, the shape Google reads for
 * profile pages. The fn wrote a bare Person whose only sameAs was its own URL,
 * which tells a consumer nothing; that link is dropped and any real external
 * one kept. The @handle rides as alternateName, the site-unique identifier.
 */
function profilePageLd(value, handle, verified = []) {
  if (value['@type'] !== 'Person') return null;
  const { '@context': _context, '@type': _type, sameAs, ...person } = value;
  const external = [...new Set([].concat(sameAs || [], verified))].filter(
    (u) => typeof u === 'string' && u !== person.url && !u.startsWith(`${APP_URL}/`),
  );
  return {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    ...(person.url ? { url: person.url } : {}),
    mainEntity: {
      '@type': 'Person',
      ...person,
      ...(handle ? { alternateName: `@${handle}` } : {}),
      ...(external.length ? { sameAs: external } : {}),
    },
  };
}

/**
 * A post as SocialMediaPosting, Google's type for user posts on a social
 * platform, in place of the fn's Article. Article fields carry over; the
 * author gains the profile URL Google recommends; the post's own text, like
 * and comment counts come off the record the post branch already fetched. A
 * video leads the graph as its own VideoObject and the post points at it:
 * nested inside the post it read as an attachment, and Google leaves out a
 * video that is not what its page is about ("Video isn't on a watch page").
 */
function socialPostingLd(value, record, comments = [], bylineHandle = '') {
  const nodes = Array.isArray(value['@graph']) ? value['@graph'] : [value];
  const article = nodes.find((n) => n && n['@type'] === 'Article');
  if (!article) return null;
  const videoNode = nodes.find((n) => n && n['@type'] === 'VideoObject');
  const { '@context': _context, '@type': _type, author, ...fields } = article;
  // nft_info calls the author's handle `mintername`; `username` never arrives.
  const username = String(bylineHandle).trim().replace(/^@+/, '');
  const name = [author?.name, record?.minterDisplayName, record?.displayName, username]
    .map((value) => String(value || '').replace(/\s+/g, ' ').trim())
    .find(Boolean);
  if (!name) return null;
  const authorUrl = couldBeProfileSegment(username.toLowerCase(), SYSTEM_ROUTES)
    ? `${APP_URL}/${encodeURIComponent(username)}`
    : '';
  const text = String((record && record.description) || '').trim();
  const posting = {
    '@context': 'https://schema.org',
    '@type': 'SocialMediaPosting',
    ...fields,
    author: { '@type': 'Person', ...author, name, ...(authorUrl ? { url: authorUrl } : {}) },
    ...(text ? { text } : {}),
  };
  if (record) {
    const likes = Number(record.reactionCounts && record.reactionCounts.like) || (typeof record.like === 'number' ? record.like : 0);
    const comments = Number(record.commentCount) || (Array.isArray(record.comments) ? record.comments.length : 0);
    posting.commentCount = comments;
    posting.interactionStatistic = [
      { '@type': 'InteractionCounter', interactionType: 'https://schema.org/LikeAction', userInteractionCount: likes },
      { '@type': 'InteractionCounter', interactionType: 'https://schema.org/CommentAction', userInteractionCount: comments },
    ];
  }
  if (record?.articleBody) posting['@type'] = 'Article';
  if (record?.postType === 'feed-audio' || record?.postType === 'audio') {
    posting.audio = { '@type': 'AudioObject', name: fields.headline || fields.name || name,
      ...(fields.datePublished ? { uploadDate: fields.datePublished } : {}),
      ...(fields.url ? { url: fields.url } : {}) };
  }
  if (comments.length) posting.comment = comments;
  if (videoNode) {
    const { '@context': _videoContext, ...video } = videoNode;
    if (!video['@id']) return { ...posting, video };
    const ref = { '@id': video['@id'] };
    const { '@context': context, ...post } = posting;
    return { '@context': context, '@graph': [video, { ...post, video: ref, mainEntity: ref }] };
  }
  return posting;
}

/**
 * A community as a CollectionPage — the page of its posts — rather than the
 * fn's Organization. An Organization named after the community collided with
 * the brand: the community called "dehub" was marked up as an Organization
 * named "Riftn", a second, rival brand entity on dehub.io.
 */
function communityPageLd(value) {
  if (value['@type'] !== 'Organization') return null;
  const { '@context': _context, '@type': _type, name, sameAs: _sameAs, logo: _logo, ...fields } = value;
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: name ? `${name}: community on Riftn` : 'Community on Riftn',
    ...fields,
    isPartOf: { '@type': 'WebSite', name: 'Riftn', url: APP_URL },
  };
}

/**
 * The homepage's WebSite and Organization nodes. The WebSite node's
 * SearchAction (the sitelinks search box) is a feature Google retired in
 * 2024, and it aimed at a noindex URL; the Organization's logo was the share
 * banner. Name, url and alternateName are kept.
 */
function homeJsonLd(value) {
  const nodes = Array.isArray(value['@graph']) ? value['@graph'] : [value];
  let changed = false;
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    if (node['@type'] === 'WebSite' && node.potentialAction) {
      delete node.potentialAction;
      changed = true;
    }
    if (node['@type'] === 'Organization') {
      node.logo = ORG_LOGO;
      node.description = ORG_JSONLD.description;
      changed = true;
    }
    // The company keeps its former names so "DeHub" searches still find it.
    // The WebSite node must not: Google picks the site name shown above the
    // result from WebSite name/alternateName, and an alternate of "dehub.io"
    // kept the old domain showing there after the move.
    if (node['@type'] === 'Organization' && !node.alternateName) {
      node.alternateName = FORMER_NAMES;
      changed = true;
    }
    if (node['@type'] === 'WebSite') {
      node.name = 'Riftn';
      node.alternateName = SITE_ALTERNATE_NAMES;
      changed = true;
    }
  }
  return changed ? value : null;
}

/**
 * The same-zone relay shareCardImage and buildBlogShareImage read through:
 *
 *   /_og/storage/<bucket>/<path>  → a public Supabase storage object
 *   /_og/blog/<slug>              → that post's blog-share-image render
 *
 * Only an image is passed on — never SVG, never HTML — with nosniff and a
 * locked-down CSP, so a public bucket that holds pages (Builder apps live in
 * one) can't be served as a document from dehub.io through here.
 */
async function ogSourceResponse(request, env, pathname) {
  const notFound = () => new Response('Not found', {
    status: 404,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex' },
  });
  const rest = pathname.slice(OG_SOURCE_PREFIX.length);
  if (/\.\.|%2e|%2f|%5c|\\/i.test(rest)) return notFound();
  let upstream = null;
  const blog = rest.match(/^blog\/([^/]+)$/);
  if (blog) {
    const post = (await getBlogManifest(request, env)).get(decodeURIComponent(blog[1]));
    if (post) upstream = blogShareSourceUrl(post);
  } else if (/^storage\/[a-z0-9_-]+\/.+/i.test(rest)) {
    upstream = `${SUPABASE_STORAGE_PUBLIC}/${rest.slice('storage/'.length)}`;
  }
  if (!upstream) return notFound();
  try {
    const res = await fetch(upstream, { signal: AbortSignal.timeout(10000) });
    const type = (res.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
    if (!res.ok || !type.startsWith('image/') || type.includes('svg')) return notFound();
    return new Response(res.body, {
      status: 200,
      headers: {
        'Content-Type': type,
        'Cache-Control': 'public, max-age=86400',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'",
        'X-Robots-Tag': 'noindex',
      },
    });
  } catch {
    return new Response('Upstream unavailable', { status: 502, headers: { 'X-Robots-Tag': 'noindex' } });
  }
}

function repairProxiedImages(html) {
  let out = servedImagePaths(html);

  const deadCard = /\/functions\/v1\/og-image\?/;
  let transformed = false;
  const swap = (value) => {
    if (deadCard.test(value)) return SHARE_IMAGE;
    const next = transformedImageUrl(value);
    if (next !== value) transformed = true;
    return next;
  };
  out = out
    .replace(
      /(<meta (?:property="og:image(?::secure_url)?"|name="twitter:image") content=")([^"]*)(">)/g,
      (m, a, v, b) => `${a}${swap(v)}${b}`,
    )
    .replace(/("(?:image|thumbnailUrl)":")([^"\\]*)(")/g, (m, a, v, b) => `${a}${swap(v)}${b}`);

  if (transformed) {
    out = out.replace(/(<meta property="og:image:type" content=")[^"]*(">)/g, (m, a, b) => `${a}image/jpeg${b}`);
  }
  if (deadCard.test(html)) {
    // The brand card is 1200×630; the fn declared the renderer's card and a
    // summary_large_image, so only the dimensions and type need saying.
    out = out
      .replace(/(<meta property="og:image:width" content=")[^"]*(">)/g, (m, a, b) => `${a}1200${b}`)
      .replace(/(<meta property="og:image:height" content=")[^"]*(">)/g, (m, a, b) => `${a}630${b}`)
      .replace(/(<meta property="og:image:type" content=")[^"]*(">)/g, (m, a, b) => `${a}image/png${b}`)
      .replace(/(<meta name="twitter:card" content=")[^"]*(">)/g, (m, a, b) => `${a}summary_large_image${b}`);
  }
  return out;
}

/**
 * Profile share card as a 1200x630 banner. The fn advertises the avatar as a
 * 400-square `summary` card, and X draws that as an empty grey tile in the
 * composer and timeline even though it fetches the image fine. Pad the avatar
 * onto a black 1200x630 frame with the same image transform and declare a
 * large card, so a shared profile unfurls with the person's picture.
 */
function profileBannerCard(html) {
  const m = html.match(/<meta property="og:image" content="([^"]*)">/);
  if (!m) return html;
  const src = m[1].replace(/^https:\/\/dehub\.io\/cdn-cgi\/image\/[^/]+\//, '');
  if (!onMedia(src, '/avatars/')) return html;
  const card = `${IMAGE_TRANSFORM_BASE}format=jpeg,width=1200,height=630,fit=pad,background=%23000000/${src}`;
  let out = html
    .replace(/(<meta (?:property="og:image(?::secure_url)?"|name="twitter:image") content=")[^"]*(">)/g, `$1${card}$2`)
    .replace(/(<meta property="og:image:width" content=")[^"]*(">)/g, '$11200$2')
    .replace(/(<meta property="og:image:height" content=")[^"]*(">)/g, '$1630$2')
    .replace(/(<meta property="og:image:type" content=")[^"]*(">)/g, '$1image/jpeg$2')
    .replace(/(<meta name="twitter:card" content=")[^"]*(">)/g, '$1summary_large_image$2');
  if (!/name="twitter:image"/.test(out)) {
    out = out.replace('</head>', () => `<meta name="twitter:image" content="${card}"></head>`);
  }
  return out;
}

/**
 * A profile with no avatar gets the fn's fallback share image, the Riftn logo
 * file, declared 200×200 with a `summary` card. The file is a 1200×630
 * banner: scrapers that trust the hint crop it to a square thumbnail, and 7
 * of 38 sampled profiles unfurled that way. Say what the file actually is.
 * (Posts and communities go through cardProxiedImage, which re-cuts it.)
 */
const FN_FALLBACK_LOGO = `${SUPABASE_STORAGE_PUBLIC}/logo/new_logo_Dehub.jpg`;
function logoCardDimensions(html) {
  const m = html.match(/<meta property="og:image" content="([^"]*)">/);
  if (!m || m[1] !== FN_FALLBACK_LOGO) return html;
  let out = html
    .replace(/(<meta property="og:image:width" content=")[^"]*(">)/g, '$11200$2')
    .replace(/(<meta property="og:image:height" content=")[^"]*(">)/g, '$1630$2')
    .replace(/(<meta name="twitter:card" content=")[^"]*(">)/g, '$1summary_large_image$2');
  if (!/property="og:image:width"/.test(out)) {
    out = out.replace('</head>', '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"></head>');
  }
  return out;
}

/**
 * The deployed fn still names its old DeHub artwork (logo/new_logo_Dehub.jpg,
 * the big DEHUB wordmark) as the share image for a profile with no avatar, an
 * unknown handle, and as the Organization logo in its JSON-LD. Point every
 * mention at the Riftn card instead (and the logo slots at the Riftn icon),
 * here at the edge, so it does not wait on an edge-function deploy.
 */
const FN_LOGO_ANY = /https:\/\/aigxuutjaqsywioxjefr\.supabase\.co\/storage\/v1\/object\/public\/logo\/+new_logo_Dehub\.jpg/g;
const RIFTN_ICON = `${APP_URL}/icon-512.png`;
function riftnFallbackCard(html) {
  if (!html.includes('new_logo_Dehub')) return html;
  let out = html
    // cardProxiedImage has already wrapped it in a transform via /_og/storage/.
    .replace(/https:\/\/[a-z.]+\/cdn-cgi\/image\/[^"\s/]+\/https:\/\/[a-z.]+\/_og\/storage\/logo\/+new_logo_Dehub\.jpg/g, SHARE_IMAGE)
    .replace(/https:\/\/[a-z.]+\/_og\/storage\/logo\/+new_logo_Dehub\.jpg/g, SHARE_IMAGE)
    .replace(/("logo"\s*:\s*(?:\{[^{}]*?"url"\s*:\s*)?")https:\/\/aigxuutjaqsywioxjefr\.supabase\.co\/storage\/v1\/object\/public\/logo\/+new_logo_Dehub\.jpg/g, `$1${RIFTN_ICON}`)
    .replace(FN_LOGO_ANY, SHARE_IMAGE);
  const m = out.match(/<meta property="og:image" content="([^"]*)">/);
  if (m && m[1] === SHARE_IMAGE) {
    out = out.replace(/(<meta property="og:image:type" content=")[^"]*(">)/g, '$1image/png$2');
  }
  return out;
}

/**
 * The fn titles a community `Join <name>'s community on Riftn today`, which
 * reads `Join Riftn Whales's community` for any name ending in s. English
 * drops the second s there.
 */
function fixCommunityPossessive(html) {
  html = html.replace(/Join Riftn's community on Riftn today/g, 'Riftn Community');
  return html.replace(/Join ([^<"]+?)'s community on Riftn today/g, (m, name) =>
    /s$/i.test(name) ? `Join ${name}' community on Riftn today` : m);
}

/**
 * A name that is a test or a placeholder, not a thing anyone would search
 * for: `Test Event For Aaron`, a store called `2L`. titleSaysNothing covers
 * filenames and one-word placeholders; this adds the words people type when
 * they are trying a feature out.
 */
const TEST_ENTITY_NAME = /\b(?:test(?:ing)?|asdf|lorem ipsum|placeholder|dummy)\b/i;
/** Below this much description, an entity with no picture has nothing to index. */
const ENTITY_MIN_DESCRIPTION = 40;

/**
 * Store, listing, event and community pages whose content is a test or next
 * to nothing — `i sell dehub` at $50,000 with no image, a store described as
 * `Create`. They stay shareable (the OG tags are untouched); they just are
 * not offered to the index, where each one is a thin page counted against
 * the site. Pass the raw columns, not the renderers' generated fallbacks.
 */
function entityLooksThin({ name, description, image }) {
  const n = String(name || '').replace(/\s+/g, ' ').trim();
  if (titleSaysNothing(n) || TEST_ENTITY_NAME.test(n)) return true;
  const d = String(description || '').replace(/\s+/g, ' ').trim();
  return d.length < ENTITY_MIN_DESCRIPTION && !image;
}

function storeIsIndexable(store) {
  return !entityLooksThin({
    name: store.name,
    description: store.description,
    image: absolutize(store.banner_url || store.avatar_url),
  });
}

function listingIsIndexable(listing) {
  return listing.status === 'active' && !entityLooksThin({
    name: listing.title,
    description: listing.description,
    image: absolutize(Array.isArray(listing.images) ? listing.images[0] : null),
  });
}

async function sharedItemPreview(section, url) {
  const param = name => url.searchParams.get(name) || '';
  const card = (path, title, description, image, type = 'WebPage') => {
    const canonicalUrl = APP_URL + path;
    return entityHtml({
      title, description, canonicalUrl, image: image || SHARE_IMAGE, heading: title, noindex: true,
      breadcrumb: '', bodyHtml: `<p>${escHtml(description)}</p>`,
      jsonLd: { '@context': 'https://schema.org', '@type': type, name: title, description, url: canonicalUrl },
    });
  };
  const read = async (endpoint, headers = {}) => {
    const response = await fetch(endpoint, { headers, redirect: 'manual', signal: AbortSignal.timeout(5500) });
    return response.ok ? response.json() : null;
  };
  try {
    if (section === 'fractions' && param('tab') === 'nfts') {
      return card('/fractions?tab=nfts', 'NFT Marketplace | Riftn', 'Browse NFTs listed by creators and collectors on Riftn.', shareImage('fractions'));
    }
    if (section === 'music' && /^[a-f0-9-]{36}$/i.test(param('station'))) {
      const id = param('station').toLowerCase();
      const stations = await read('https://de1.api.radio-browser.info/json/stations/byuuid?uuids=' + id,
        { 'User-Agent': 'Riftn/1.0 (https://riftn.com)' });
      const radio = stations?.find(row => row.stationuuid === id);
      if (radio?.name) return card('/app/music?station=' + id, `${radio.name} | Riftn Radio`,
        `Listen to ${radio.name}${radio.country ? ' from ' + radio.country : ''} on Riftn.`,
        shareImage('music'), 'RadioStation');
    }
    if (section === 'assistant' && /^[a-z0-9_-]{1,100}$/i.test(param('skill'))) {
      const slug = param('skill');
      const skill = await supabaseLookup(`user_skills?slug=eq.${slug}&select=name,description,creator_username&limit=1`);
      if (skill?.name) return card('/app/assistant?skill=' + slug, `${skill.name} | Riftn Skills`,
        skill.description || `Open ${skill.name} in the Riftn assistant.`, shareImage('assistant'));
    }
    if (['usernames', 'accounts'].includes(section) && /^[a-z0-9_-]{1,64}$/i.test(param('handle'))) {
      const handle = param('handle').toLowerCase();
      const market = section === 'accounts' ? 'account' : 'username';
      const data = await read(`${DEHUB_API}/${market}_market/listings?search=${handle}&limit=20`);
      const listing = data?.result?.listings?.find(row => row.username?.toLowerCase() === handle &&
        (!row.status || row.status === 'active'));
      if (listing) return card(`/app/${section}?handle=${handle}`,
        `@${listing.username} | Riftn ${market === 'account' ? 'Account' : 'Username'} Marketplace`,
        `View the current listing for @${listing.username} on the Riftn ${market} marketplace.`, shareImage(section));
    }
    const cinema = section.match(/^cinema\/(film|series|movie|show)\/([0-9]{1,15})$/);
    if (cinema) {
      const series = ['series', 'show'].includes(cinema[1]);
      const data = await read(`${SUPABASE_FN_BASE}/justwatch?action=offers&locale=en_US&object_type=${series ? 'show' : 'movie'}&id_type=justwatch&id=${cinema[2]}`,
        { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY });
      const item = data?.title;
      if (item?.title) return card(`/cinema/${series ? 'series' : 'film'}/${cinema[2]}`,
        `${item.title} | Riftn Cinema`, item.shortDescription || `Find out where to watch ${item.title}.`,
        /^https:\/\/images\.justwatch\.com\//i.test(item.poster || '') ? item.poster : shareImage('cinema'),
        series ? 'TVSeries' : 'Movie');
    }
  } catch {
    // A catalog outage must not prevent opening the underlying page.
  }
  return null;
}

/** A Careers read from the API: the result, null when there is no such company, undefined when it could not be read. */
async function careersRead(path) {
  try {
    const res = await fetch(`${DEHUB_API}/careers${path}`, { signal: AbortSignal.timeout(5000) });
    if (res.status === 404) {
      const body = await res.json().catch(() => null);
      return body?.code === 'NOT_FOUND' ? null : undefined;
    }
    if (!res.ok) return undefined;
    return (await res.json())?.result;
  } catch {
    return undefined;
  }
}

/** Every company page with open jobs, linked from /jobs so crawlers can reach it. */
export function careersListHtml(companies, lang = 'en') {
  const copy = jobsDirectoryCopy(lang);
  const label = name => escHtml(copy.careersAt.replace('{{company}}', () => name));
  const items = (Array.isArray(companies) ? companies : []).slice(0, 200).map((c) =>
    `<li><a href="${APP_URL}/careers/${encodeURIComponent(c.slug)}">${label(truncate(c.name, 60))}</a>, ${escHtml(copy.openRoles.replace('{{total}}', String(Number(c.openRoles) || 0)))}</li>`);
  return `<h2>${escHtml(copy.companiesHiring)}</h2>
<p>${escHtml(copy.interviewBody)}</p>
<ul><li><a href="${APP_URL}/careers/riftn">${label('Riftn')}</a></li>${items.join('')}</ul>`;
}

/** riftn.com/careers/<company>: the company and its open jobs. */
export function buildCompanyCareersHtml(company) {
  const canonicalUrl = `${APP_URL}/careers/${company.slug}`;
  const name = truncate(company.name, 60);
  const jobs = Array.isArray(company.jobs) ? company.jobs : [];
  const description = jobs.length
    ? `Open jobs at ${name}: ${jobs.slice(0, 5).map((j) => j.title).join(', ')}. Apply with your Riftn account and interview on Riftn video.`
    : `Careers at ${name} on Riftn. No open jobs right now.`;
  const list = jobs.map((j) => `<h2>${j.id ? `<a href="${APP_URL}${jobPath(company.slug, j)}">${escHtml(j.title)}</a>` : escHtml(j.title)}</h2>
<p>${escHtml([jobCardFacts(j), j.salary].filter(Boolean).join(' · '))}</p>
<p>${escHtml(truncate(j.description, 1200))}</p>`).join('\n');
  return entityHtml({
    canonicalUrl,
    title: `Careers at ${name} | Riftn`,
    description,
    image: shareImage('jobs'),
    noindex: !jobs.length,
    heading: `Careers at ${name}`,
    breadcrumb: `<a href="${APP_URL}">Riftn</a> › <a href="${APP_URL}/jobs">Careers</a>`,
    bodyHtml: `<p>${escHtml(name)}, email confirmed at ${escHtml(company.domain || '')}.</p>
${list}`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: `Careers at ${name}`,
      url: canonicalUrl,
      description,
      about: { '@type': 'Organization', name, ...(company.domain ? { url: `https://${company.domain}` } : {}) },
      isPartOf: { '@type': 'WebSite', name: 'Riftn', url: APP_URL },
    },
  });
}

const JOB_TYPES = { full_time: 'FULL_TIME', part_time: 'PART_TIME', contract: 'CONTRACTOR', internship: 'INTERN' };

/** riftn.com/careers/<company>/<job>: one job. */
export function buildJobHtml(company, job) {
  const canonicalUrl = `${APP_URL}${jobPath(company.slug, job)}`;
  const name = truncate(company.name, 60);
  const facts = [jobCardFacts(job), job.salary].filter(Boolean).join(' · ');
  const text = escHtml(job.description).replace(/\n+/g, '<br>');
  const place = truncate(job.location, 80);
  return entityHtml({
    canonicalUrl,
    title: `${job.title} at ${name} | Riftn`,
    description: `${facts}. ${job.description}`,
    image: jobCardUrl(company.slug, job),
    heading: `${job.title} at ${name}`,
    breadcrumb: `<a href="${APP_URL}">Riftn</a> › <a href="${APP_URL}/jobs">Careers</a> › <a href="${APP_URL}/careers/${company.slug}">${escHtml(name)}</a>`,
    bodyHtml: `<p>${escHtml(facts)}</p>
<p>${text}</p>`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'JobPosting',
      title: job.title,
      description: text,
      url: canonicalUrl,
      identifier: { '@type': 'PropertyValue', name, value: job.id },
      datePosted: job.createdAt,
      ...(job.expiresAt ? { validThrough: job.expiresAt } : {}),
      ...(JOB_TYPES[job.employment] ? { employmentType: JOB_TYPES[job.employment] } : {}),
      hiringOrganization: { '@type': 'Organization', name, ...(company.domain ? { sameAs: `https://${company.domain}` } : {}) },
      ...(job.workplace === 'remote' ? { jobLocationType: 'TELECOMMUTE' } : {}),
      ...(place && job.workplace !== 'remote' ? { jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: place } } } : {}),
      ...(place && job.workplace === 'remote' ? { applicantLocationRequirements: { '@type': 'AdministrativeArea', name: place } } : {}),
      directApply: true,
    },
  });
}

/** Riftn's own roles, which live in the app rather than in the jobs list. */
const RIFTN_CAREERS = {
  name: 'Riftn', slug: 'riftn', domain: 'riftn.com',
  jobs: [
    { title: 'Business Development Managers', workplace: 'remote', employment: 'full_time', description: 'Drive our partnerships: find and secure the companies, sponsors and integrations that fit Riftn. Negotiable salary plus commission, flexible hours, fully remote.' },
    { title: 'Brand Ambassador', workplace: 'remote', employment: 'contract', description: 'Be the face and voice of Riftn in your community, online and at events. Negotiable monthly pay, flexible hours, fully remote.' },
  ],
};

function entityLinks(heading, definition, rows) {
  const links = (rows || []).map(row => {
    const target = definition.entry(row);
    if (!target || !row.title) return '';
    return `<li><a data-creator-copy href="${escHtml(target.loc)}">${escHtml(truncate(row.title, 90))}</a></li>`;
  }).join('');
  return links ? `<section class="dh-list"><h2>${escHtml(heading)}</h2><ul>${links}</ul></section>` : '';
}

function buildStoreHtml(store) {
  const canonicalUrl = `${APP_URL}/stores/${store.id}`;
  const name = store.name || 'Store';
  const title = `${name} | Riftn Stores`;
  const description = truncate(
    store.description || `Shop ${name} on Riftn. Peer-to-peer commerce paid in tokens or USDC.`,
    200,
  );
  const image = absolutize(store.banner_url || store.avatar_url);
  return entityHtml({
    canonicalUrl,
    ...searchCopy('/stores/' + store.id, 'en', title, description),
    image,
    ogType: 'profile',
    noindex: !storeIsIndexable(store),
    heading: name,
    breadcrumb: `<a href="${APP_URL}">Riftn</a> › <a href="${APP_URL}/stores">Stores</a>`,
    bodyHtml: `<p>${escHtml(description)}</p>`,
    // OnlineStore, not Store: Store is a LocalBusiness, and Google reports a
    // LocalBusiness without a street address as an error. These shops have no
    // premises; OnlineStore is the Organization subtype for exactly that.
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'OnlineStore',
      name,
      description,
      url: canonicalUrl,
      ...(image ? { image } : {}),
      parentOrganization: ORG_JSONLD,
    },
  });
}

function buildListingHtml(listing) {
  const storeId = listing.store_id;
  const canonicalUrl = `${APP_URL}/stores/${storeId}?listing=${listing.id}`;
  const name = listing.title || 'Item';
  const storeName = (listing.stores && listing.stores.name) || 'a Riftn store';
  const price = Number(listing.price) || 0;
  const currency = (listing.currency || 'USD').toUpperCase();
  const description = truncate(
    listing.description || `${name} from ${storeName}, on Riftn. Paid in tokens or USDC.`,
    200,
  );
  const images = Array.isArray(listing.images) ? listing.images : [];
  const image = absolutize(images[0]);
  const inStock = listing.stock_quantity === null || Number(listing.stock_quantity) > 0;

  return entityHtml({
    canonicalUrl,
    ...listingPreview(name, storeName, listing.description),
    image,
    ogType: 'product',
    // A sold or withdrawn item is not something to leave in the index; the
    // link still unfurls for anyone who shares it.
    noindex: !listingIsIndexable(listing),
    heading: name,
    breadcrumb: `<a href="${APP_URL}">Riftn</a> › <a href="${APP_URL}/stores/${escHtml(storeId)}">${escHtml(storeName)}</a>`,
    bodyHtml: `<p>${escHtml(description)}</p>
<p><strong>${price.toLocaleString('en-US', { style: 'currency', currency: currency === 'DHB' ? 'USD' : currency })}</strong>${listing.is_digital ? ' · digital' : ''}${inStock ? '' : ' · sold out'}</p>`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name,
      description,
      ...(image ? { image } : {}),
      ...(listing.category ? { category: listing.category } : {}),
      offers: {
        '@type': 'Offer',
        url: canonicalUrl,
        price: String(price),
        // DHB-denominated listings are still priced in USD in this column;
        // schema.org wants a currency code it recognises.
        priceCurrency: currency === 'DHB' ? 'USD' : currency,
        availability: inStock
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
        seller: { '@type': 'Organization', name: storeName },
      },
    },
  });
}

/** The account that created an event, as the Person hosting it. */
function eventOrganizerLd(event) {
  const username = String(event.creator_username || '').trim();
  if (username) return { '@type': 'Person', name: `@${username}`, url: `${APP_URL}/${encodeURIComponent(username)}` };
  const wallet = String(event.creator_wallet_address || '');
  return wallet ? { '@type': 'Person', name: `${wallet.slice(0, 6)}...${wallet.slice(-4)}` } : ORG_JSONLD;
}

/**
 * A community invite link, /communities/join/<code>. The page itself shows the
 * community to anyone holding the link (community_preview_invite is granted to
 * anon), so the unfurl shows the same: its banner or picture, name and size.
 * Never indexed: an invite code is a key, not a page.
 */
function buildCommunityInviteHtml(code, invite, isPublic) {
  const canonicalUrl = `${APP_URL}/communities/join/${encodeURIComponent(code)}`;
  const name = invite.name || 'a community';
  const members = Number(invite.member_count) || 0;
  const title = `Join ${name} on Riftn`;
  const description = truncate(
    `${invite.description ? `${invite.description} ` : ''}You have been invited to join ${name}${members ? `, ${members.toLocaleString('en-US')} ${members === 1 ? 'member' : 'members'}` : ''}.`,
    200,
  );
  return entityHtml({
    canonicalUrl,
    title,
    description,
    // A public community shares its own card. A private one has none, so its
    // link keeps the picture the invited person sees on the page.
    image: isPublic && invite.slug ? entityShareImageUrl('community', invite.slug)
      : absolutize(invite.banner_url) || absolutize(invite.avatar_url) || shareImage('communities'),
    noindex: true,
    heading: title,
    breadcrumb: `<a href="${APP_URL}">Riftn</a> › <a href="${APP_URL}/communities">Communities</a>`,
    bodyHtml: `<p>${escHtml(description)}</p>${invite.slug ? `<p><a href="${APP_URL}/communities/${escHtml(invite.slug)}">${escHtml(name)}</a></p>` : ''}`,
    jsonLd: { '@context': 'https://schema.org', '@type': 'WebPage', name: title, description, url: canonicalUrl },
  });
}

/**
 * A copied chat message link (lib/chat-message-link): /app/messages with
 * `msg=<id>`, either `chat=public` (Public Chat, readable by anyone) or
 * `conversation=<id>` (a DM or group). A Public Chat line unfurls as who said
 * what, with the sender's card; a private chat says only that it is one, since
 * the link reaches people who are not in it. Never indexed.
 */
const CHAT_LINK_ID = /^[A-Za-z0-9_-]{1,80}$/;

export function chatMessageLinkOf(url) {
  const path = url.pathname.replace(/\/+$/, '');
  if (path !== '/app/messages' && path !== '/chat') return null;
  const msg = url.searchParams.get('msg');
  if (!msg || !CHAT_LINK_ID.test(msg)) return null;
  const conversation = url.searchParams.get('conversation');
  if (conversation && CHAT_LINK_ID.test(conversation)) return { kind: 'dm', msg, conversation };
  if (url.searchParams.get('chat') === 'public') {
    const room = url.searchParams.get('room');
    return { kind: 'public', msg, room: room && CHAT_LINK_ID.test(room) ? room : null };
  }
  return null;
}

async function fetchPublicChatLine(room, msg) {
  try {
    // Read as a guest, which sees the newest stretch of the room (`around`
    // is for signed-in readers only): a recent line gets its own card, an
    // older one the room's.
    const qs = new URLSearchParams({ roomId: room || 'global', limit: '100' });
    const res = await fetch(`${DEHUB_API}/livechat/messages?${qs}`, {
      headers: { Accept: 'application/json' },
      cf: { cacheTtl: 300, cacheEverything: true },
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return undefined;
    const body = await res.json();
    const list = Array.isArray(body?.messages) ? body.messages : Array.isArray(body?.result?.messages) ? body.result.messages : [];
    return list.find((m) => m && m.id === msg) || null;
  } catch {
    return undefined;
  }
}

function chatLineSummary(line) {
  const text = String(line?.content || '').replace(/\s+/g, ' ').trim();
  if (text) return text;
  switch (line?.messageType) {
    case 'image': return 'Sent a photo';
    case 'gif': return 'Sent a GIF';
    case 'audio': return 'Sent a voice note';
    default: return 'Sent a message';
  }
}

export function buildChatMessageLinkHtml(link, line) {
  const qs = link.kind === 'dm'
    ? `conversation=${encodeURIComponent(link.conversation)}&msg=${encodeURIComponent(link.msg)}`
    : `chat=public${link.room ? `&room=${encodeURIComponent(link.room)}` : ''}&msg=${encodeURIComponent(link.msg)}`;
  const canonicalUrl = `${APP_URL}/app/messages?${qs}`;
  const breadcrumb = `<a href="${APP_URL}">Riftn</a> › <a href="${APP_URL}/chat">Chat</a>`;
  if (link.kind === 'dm') {
    const title = 'A message in a private chat on Riftn';
    const description = 'Open it on Riftn to read it. Only people in this chat can see it.';
    return entityHtml({
      canonicalUrl, title, description, image: shareImage('chat'), noindex: true,
      heading: title, breadcrumb, bodyHtml: `<p>${escHtml(description)}</p>`,
      jsonLd: { '@context': 'https://schema.org', '@type': 'WebPage', name: title, description, url: canonicalUrl },
    });
  }
  const handle = String(line?.sender?.username || '').trim();
  const name = String(line?.sender?.displayName || '').trim() || (handle ? `@${handle}` : '');
  const said = line ? truncate(chatLineSummary(line), 180) : '';
  const title = name ? `${name} in Riftn Public Chat` : 'A message in Riftn Public Chat';
  const description = said
    ? `${handle ? `@${handle}: ` : ''}“${said}”`
    : 'Join the conversation in Riftn Public Chat, open to everyone.';
  const image = handle && /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}$/.test(handle) ? profileShareImageUrl(handle) : shareImage('chat');
  return entityHtml({
    canonicalUrl, title, description, image, noindex: true,
    heading: title, breadcrumb, bodyHtml: `<p>${escHtml(description)}</p>`,
    jsonLd: {
      '@context': 'https://schema.org', '@type': 'DiscussionForumPosting',
      headline: title, text: said || description, url: canonicalUrl,
      ...(line?.createdAt ? { datePublished: line.createdAt } : {}),
      ...(handle ? { author: { '@type': 'Person', name: `@${handle}`, url: `${APP_URL}/${encodeURIComponent(handle)}` } } : {}),
    },
  });
}

/** One picture from the Creator gallery, /creator/gallery/<id>: the picture is the card. */
function buildCreatorGalleryHtml(item) {
  const canonicalUrl = `${APP_URL}/creator/gallery/${item.id}`;
  const name = item.title || 'Creator image';
  const description = truncate(`${name}, made with Riftn Creator. See it full size, react and comment, or make your own.`, 200);
  const image = absolutize(item.image_url);
  return entityHtml({
    canonicalUrl,
    title: `${name} | Riftn Creator`,
    description,
    image: image || shareImage('creator'),
    heading: name,
    breadcrumb: `<a href="${APP_URL}">Riftn</a> › <a href="${APP_URL}/creator">Creator</a>`,
    bodyHtml: `<p>${escHtml(description)}</p>`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'ImageObject',
      name,
      description,
      url: canonicalUrl,
      ...(image ? { contentUrl: image } : {}),
      ...(item.width ? { width: item.width } : {}),
      ...(item.height ? { height: item.height } : {}),
      ...(item.created_at ? { uploadDate: item.created_at } : {}),
    },
  });
}

function buildEventHtml(event) {
  const canonicalUrl = `${APP_URL}/app/events/${event.event_number}`;
  const name = event.title || 'Event';
  const title = `${name} | Riftn Events`;
  const startsAt = event.starts_at || '';
  const when = startsAt ? new Date(startsAt).toUTCString() : '';
  const description = truncate(
    event.description || `${name} on Riftn${event.location ? ` · ${event.location}` : ''}${when ? ` · ${when}` : ''}`,
    200,
  );
  const image = absolutize(event.cover_image_url);

  return entityHtml({
    canonicalUrl,
    title,
    description,
    image: image || (event.is_private ? '' : entityShareImageUrl('event', event.event_number)),
    ogType: 'article',
    // A private event is shareable by whoever holds the link, not crawlable.
    noindex: !!event.is_private || entityLooksThin({ name: event.title, description: event.description, image }),
    heading: name,
    breadcrumb: `<a href="${APP_URL}">Riftn</a> › <a href="${APP_URL}/app/events">Events</a>`,
    bodyHtml: `<p>${escHtml(description)}</p>
${when ? `<p><strong>${escHtml(when)}</strong></p>` : ''}
${event.location ? `<p>${escHtml(event.location)}</p>` : ''}
<p>${Number(event.going_count) || 0} going · ${Number(event.interested_count) || 0} interested</p>`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Event',
      name,
      description,
      url: canonicalUrl,
      ...(startsAt ? { startDate: startsAt } : {}),
      ...(event.ends_at ? { endDate: event.ends_at } : {}),
      ...(image ? { image } : {}),
      eventAttendanceMode: event.location
        ? 'https://schema.org/OfflineEventAttendanceMode'
        : 'https://schema.org/OnlineEventAttendanceMode',
      // No cancellation or postponement is recorded, so a listed event is a
      // scheduled one.
      eventStatus: 'https://schema.org/EventScheduled',
      // location is required on every Event. An online one happens on its own
      // Riftn page, which is what VirtualLocation names; a typed-in place is
      // the only address there is, so it is the address.
      location: event.location
        ? { '@type': 'Place', name: event.location, address: event.location }
        : { '@type': 'VirtualLocation', url: canonicalUrl },
      // Whoever created the event hosts it; Riftn only lists it.
      organizer: eventOrganizerLd(event),
    },
  });
}

/**
 * Host avatar as an absolute URL. audio_spaces.host_avatar stores whatever the
 * API handed the client — usually the relative "statics/avatars/0x….png" —
 * and avatar files are served by the CDN, not api.dehub.io (which 404s them).
 * Mirrors the client's buildAvatarSourceUrl, minus the cache-bust it can't
 * compute here.
 */
const DEHUB_CDN_BASE = `${MEDIA_ORIGIN}/`;
function stageHostAvatarUrl(stage) {
  const p = stage.host_avatar || '';
  if (!p) return null;
  if (p.startsWith('http')) return p;
  const path = p.startsWith('statics/') ? p.slice('statics/'.length) : p;
  return path.includes('/') ? `${DEHUB_CDN_BASE}${path}` : null;
}

const DEX_POOL_CHAIN_NAMES = { base: 'Base', ethereum: 'Ethereum', robinhood: 'Robinhood Chain', solana: 'Solana' };

function buildDexPoolHtml(pool) {
  const chain = DEX_POOL_CHAIN_NAMES[pool.chain] || pool.chain;
  const canonicalUrl = `${APP_URL}/dex/${pool.chain}/${pool.token_address}`;
  const pair = `${pool.symbol}/USD`;
  const title = `${pair}, ${pool.name} on the Riftn DEX`;
  const description = truncate(`Trade ${pool.name} (${pool.symbol}) on ${chain}: live order book, limit orders and instant buys and sells on the Riftn DEX.`, 200);
  return entityHtml({
    canonicalUrl,
    title,
    description,
    image: pool.image_url || entityShareImageUrl('dex', `${pool.chain}~${pool.token_address}`),
    heading: `${pair} · ${chain}`,
    breadcrumb: `<a href="${APP_URL}">Riftn</a> › <a href="${APP_URL}/dex">DEX</a>`,
    bodyHtml: `<p>${escHtml(description)}</p>
<p>Token contract: <code>${escHtml(pool.token_address)}</code></p>`,
    // WebPage, not WebApplication: see buildMarketingHtml — an app type with
    // no rating is an invalid Software App item.
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: title,
      description,
      url: canonicalUrl,
      ...(pool.image_url ? { image: pool.image_url } : {}),
      about: { '@type': 'Thing', name: `${pool.name} (${pool.symbol})`, identifier: pool.token_address },
      isPartOf: { '@type': 'WebSite', name: 'Riftn', url: APP_URL },
    },
  });
}

function buildStageHtml(stage) {
  const canonicalUrl = stage.short_id != null
    ? `${APP_URL}/stages/${stage.short_id}`
    : `${APP_URL}/stage/${stage.id}`;
  const host = stage.host_username ? `@${stage.host_username}` : 'a Riftn host';
  const isLive = stage.status === 'live';
  const isScheduled = stage.status === 'scheduled';
  const name = stage.title || 'Live Stage';
  const title = isScheduled
    ? `${name}, Upcoming Stage on Riftn`
    : isLive
      ? `${name}, Live now on Riftn`
      : `${name}, Stage on Riftn`;
  const when = isScheduled && stage.scheduled_at ? new Date(stage.scheduled_at).toUTCString() : '';
  const description = truncate(
    stage.description ||
      (isScheduled
        ? `Live audio Stage hosted by ${host} on Riftn${when ? ` · ${when}` : ''}. Set a reminder or add it to your calendar.`
        : isLive
          ? `Live audio Stage hosted by ${host} on Riftn, listen in now, no account needed.`
          : `A recorded audio Stage hosted by ${host} on Riftn.`),
    200,
  );
  // The share image is the stage's own cover when the host set one; failing
  // that, the generated ticket the app and site draw for it
  // (server/stage-share-card.js), so every link unfurls with the stage's
  // title, date and status.
  const image = stage.cover_image_url || (stage.id ? stageShareImageUrl(stage.id) : stageHostAvatarUrl(stage));
  const startsAt = stage.scheduled_at || stage.started_at || '';

  return entityHtml({
    canonicalUrl,
    title,
    description,
    image,
    ogType: 'website',
    // A finished stage is shareable by whoever holds the link, not crawlable.
    noindex: stage.status === 'ended',
    heading: name,
    breadcrumb: `<a href="${APP_URL}">Riftn</a> › <a href="${APP_URL}/stages">Stages</a>`,
    bodyHtml: `<p>${escHtml(description)}</p>
${when ? `<p><strong>${escHtml(when)}</strong></p>` : ''}
<p>Hosted by ${escHtml(host)}</p>`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'BroadcastEvent',
      name,
      description,
      url: canonicalUrl,
      isLiveBroadcast: isLive,
      ...(startsAt ? { startDate: startsAt } : {}),
      ...(stage.ended_at ? { endDate: stage.ended_at } : {}),
      ...(image ? { image } : {}),
      publishedOn: { '@type': 'BroadcastService', name: 'Riftn Stages', url: `${APP_URL}/stages` },
    },
  });
}

/** Every duet of one video, /app/post/<id>/duets. The original's own share card. */
const DUETS_PATH = /^\/(?:app\/)?post\/(\d{1,15})\/duets\/?$/;

function buildDuetsHtml(post, tokenId) {
  const canonicalUrl = `${APP_URL}/app/post/${tokenId}/duets`;
  const [kind] = postKind(post, '');
  const raw = cleanComposerText(post.name || post.title || '');
  const name = truncate(titleSaysNothing(raw) ? postCaption('', post, false) || kind : raw, 90);
  const creator = post.minterUsername || post.mintername || '';
  const title = creator ? `Duets of ${name} by @${creator}` : `Duets of ${name}`;
  const description = truncate(`Watch every duet of ${creator ? `@${creator}'s` : 'this'} ${kind} on Riftn, or record your own side by side.`, 200);
  return entityHtml({
    canonicalUrl,
    title: `${title} | Riftn`,
    description,
    image: postShareImageUrl(tokenId),
    ogType: 'website',
    heading: title,
    breadcrumb: `<a href="${APP_URL}">Riftn</a> › <a href="${APP_URL}/app/post/${escHtml(tokenId)}">${escHtml(name)}</a>`,
    bodyHtml: `<p>${escHtml(description)}</p>
<p><a href="${APP_URL}/app/post/${escHtml(tokenId)}">Watch the original</a></p>`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: title,
      description,
      url: canonicalUrl,
      about: { '@type': kind === 'video' ? 'VideoObject' : kind === 'audio post' ? 'AudioObject' : kind === 'article' ? 'Article' : 'SocialMediaPosting', name, url: `${APP_URL}/app/post/${tokenId}` },
    },
  });
}

/** Every reaction to one video, recorded and live: /app/post/<id>/reactions. The original's own share card. */
const REACTIONS_PATH = /^\/(?:app\/)?post\/(\d{1,15})\/reactions\/?$/;

function buildReactionsHtml(post, tokenId) {
  const canonicalUrl = `${APP_URL}/app/post/${tokenId}/reactions`;
  const [kind] = postKind(post, '');
  const raw = cleanComposerText(post.name || post.title || '');
  const name = truncate(titleSaysNothing(raw) ? postCaption('', post, false) || kind : raw, 90);
  const creator = post.minterUsername || post.mintername || '';
  const title = creator ? `Reactions to ${name} by @${creator}` : `Reactions to ${name}`;
  const description = truncate(`Watch creators react to ${creator ? `@${creator}'s` : 'this'} ${kind} on Riftn, recorded and live, or record your own reaction.`, 200);
  return entityHtml({
    canonicalUrl,
    title: `${title} | Riftn`,
    description,
    image: postShareImageUrl(tokenId),
    ogType: 'website',
    heading: title,
    breadcrumb: `<a href="${APP_URL}">Riftn</a> › <a href="${APP_URL}/app/post/${escHtml(tokenId)}">${escHtml(name)}</a>`,
    bodyHtml: `<p>${escHtml(description)}</p>
<p><a href="${APP_URL}/app/post/${escHtml(tokenId)}">Watch the original</a></p>`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: title,
      description,
      url: canonicalUrl,
      about: { '@type': kind === 'video' ? 'VideoObject' : kind === 'audio post' ? 'AudioObject' : kind === 'article' ? 'Article' : 'SocialMediaPosting', name, url: `${APP_URL}/app/post/${tokenId}` },
    },
  });
}

/** A posted live clip, /clip/<n>. Columns are the ones anon may read. */
const LIVE_CLIP_PATH = /^\/(?:app\/)?clip\/(\d{1,15})\/?$/;
const LIVE_CLIP_COLUMNS = 'short_id,title,stream_title,stream_token_id,streamer_username,clipper_username,kind,video_url,poster_url,card_url,duration_seconds,post_token_id,posted_at';

function buildClipHtml(clip) {
  const canonicalUrl = `${APP_URL}/app/clip/${clip.short_id}`;
  const name = clip.title || clip.stream_title || 'Live clip';
  const streamer = clip.streamer_username ? `@${clip.streamer_username}` : 'a Riftn streamer';
  const by = clip.kind === 'viewer' && clip.clipper_username ? `, clipped by @${clip.clipper_username}` : '';
  const description = truncate(`A clip from ${streamer}'s live stream on Riftn${by}. Watch it, then catch the next stream live.`, 200);
  const video = clip.video_url || '';
  const extraHead = video
    ? `
<meta property="og:video" content="${escHtml(video)}">
<meta property="og:video:secure_url" content="${escHtml(video)}">
<meta property="og:video:type" content="video/mp4">
<meta property="og:video:width" content="1080">
<meta property="og:video:height" content="1920">`
    : '';
  return entityHtml({
    canonicalUrl,
    title: `${name}: Clip on Riftn`,
    description,
    image: clip.card_url || clip.poster_url || entityShareImageUrl('clip', clip.short_id),
    ogType: 'video.other',
    extraHead,
    heading: name,
    breadcrumb: `<a href="${APP_URL}">Riftn</a> › <a href="${APP_URL}/shorts">Shorts</a>`,
    bodyHtml: `<p>${escHtml(description)}</p>
${video ? `<video src="${escHtml(video)}" poster="${escHtml(clip.poster_url || '')}" controls playsinline style="max-width:360px;width:100%"></video>` : ''}
<p><a href="${APP_URL}/post/${escHtml(String(clip.stream_token_id))}">Watch the stream</a>${clip.post_token_id != null ? ` · <a href="${APP_URL}/post/${escHtml(String(clip.post_token_id))}">Open the Short</a>` : ''}</p>`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'VideoObject',
      name,
      description,
      url: canonicalUrl,
      ...(clip.poster_url || clip.card_url ? { thumbnailUrl: clip.poster_url || clip.card_url } : {}),
      ...(video ? { contentUrl: video } : {}),
      ...(clip.posted_at ? { uploadDate: clip.posted_at } : {}),
      ...(clip.duration_seconds ? { duration: `PT${Math.round(Number(clip.duration_seconds))}S` } : {}),
    },
  });
}

/**
 * A single mini app, /apps/<slug>.
 *
 * Only live apps are readable with the anon key (RLS), so a suspended or
 * rejected app falls through to the store card. Unlisted apps render but are
 * noindex, matching the SPA: they open from a link, they are not in the store.
 * Title and description mirror MiniAppPage's SEOHead.
 */
function buildMiniAppHtml(app) {
  const canonicalUrl = `${APP_URL}/apps/${app.slug}`;
  const name = app.name || 'Mini app';
  const description = truncate(
    app.description || app.subtitle || `${name} is a mini app on Riftn. Open it inside Riftn, already signed in.`,
    200,
  );
  const manifest = app.manifest && typeof app.manifest === 'object' ? app.manifest : {};
  const image = absolutize(manifest.ogImageUrl) || shareImage('apps');
  // WebPage, not SoftwareApplication: a listed app has no ratings to give,
  // and Google reports a Software App item without one as invalid.
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name,
    description,
    url: canonicalUrl,
    ...(app.icon_url ? { image: absolutize(app.icon_url) } : {}),
    isPartOf: { '@type': 'WebSite', name: 'Riftn', url: APP_URL },
  };
  return entityHtml({
    canonicalUrl,
    title: `${name} | Riftn Apps`,
    description,
    image,
    jsonLd,
    ogType: 'website',
    noindex: app.tier === 'unlisted',
    heading: name,
    breadcrumb: `<a href="${APP_URL}">Riftn</a> › <a href="${APP_URL}/apps">Apps</a>`,
    bodyHtml: `<p>${escHtml(description)}</p>
<p>Runs at <strong>${escHtml(app.domain)}</strong>${app.category ? ` · ${escHtml(String(app.category).replace(/-/g, ' '))}` : ''}</p>
<p><a href="${canonicalUrl}">Open ${escHtml(name)} in Riftn</a> or <a href="${APP_URL}/apps">browse the other apps</a>.</p>`,
  });
}

/**
 * A shared Builder app, /builder/preview/<id>. The SPA renders the generated
 * index.html from public storage in a sandboxed frame; there is no row with a
 * name or a description, so the app's own <title> and meta description are
 * the only words that say what it is. Always noindex, here and in the SPA
 * (BuilderPreviewPage): a preview is somebody's generated app, not a page of
 * ours to rank. It still needs a card of its own — it is a link people send.
 */
const BUILDER_PREVIEW_ID = /^\/builder\/preview\/([A-Za-z0-9_-]{6,64})\/?$/;

async function fetchBuilderAppMeta(id) {
  try {
    const res = await fetch(`${SUPABASE_STORAGE_PUBLIC}/builder-apps/${id}/index.html`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const html = (await res.text()).slice(0, 65536);
    const decode = (s) => String(s || '').replace(/&(?:amp|quot|lt|gt|#39);/g, (e) => HTML_ENTITIES[e]).replace(/\s+/g, ' ').trim();
    const title = decode((html.match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1]);
    const description = decode((html.match(/<meta\s+name=["']description["']\s+content=["']([^"']*)["']/i) || [])[1]);
    return { title, description };
  } catch {
    return null;
  }
}

/**
 * A co-stream invite, /app/live/join/<uuid>: a host asking someone onto
 * their live. Never indexed — it is an invitation, not a page — but it
 * unfurls with the host's name so the person it was sent to knows who is
 * asking. Title mirrors src/pages/app/CoStreamJoinPage.tsx.
 */
function buildCoStreamHtml(room) {
  const canonicalUrl = `${APP_URL}/app/live/join/${room.id}`;
  const name = room.host_username ? `@${String(room.host_username).replace(/^@/, '')}` : '';
  const live = room.status === 'active';
  const title = name ? `Join ${name} live on Riftn` : 'Join a live on Riftn';
  const description = live
    ? 'You have been invited on screen in a live video stream on Riftn. Open the link to join with your camera.'
    : 'This live has ended. The host has closed their guest seats.';
  return entityHtml({
    canonicalUrl,
    title,
    description,
    image: entityShareImageUrl('costream', room.id),
    noindex: true,
    heading: title,
    breadcrumb: `<a href="${APP_URL}">Riftn</a>`,
    bodyHtml: `<p>${escHtml(description)}</p>`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: title,
      description,
      url: canonicalUrl,
      isPartOf: { '@type': 'WebSite', name: 'Riftn', url: APP_URL },
    },
  });
}

/**
 * An invite to a Friends list, /lists/join/<token>: who asks and the name they
 * gave the list. Who is on it is never shown, and the page is never indexed.
 * Copy mirrors en.json network.invite, which ListInvitePage.tsx renders.
 */
function buildListInviteHtml(token, invite) {
  const canonicalUrl = `${APP_URL}/app/lists/join/${token}`;
  const owner = invite.owner || {};
  const name = owner.displayName || (owner.username ? `@${owner.username}` : 'Someone');
  const title = `${name} invites you to a list: ${invite.title}`;
  const description = `Join and you and ${name} follow each other. You can leave any time.`;
  return entityHtml({
    canonicalUrl,
    title,
    description,
    image: invite.cover || shareImage('invite'),
    noindex: true,
    heading: title,
    breadcrumb: `<a href="${APP_URL}">Riftn</a>`,
    bodyHtml: `<p>${escHtml(description)}</p>`,
    jsonLd: { '@context': 'https://schema.org', '@type': 'WebPage', name: title, description, url: canonicalUrl },
  });
}

/** A filter someone made: its name, who made it and the Filters card. */
const FILTER_PATH = /^\/(?:app\/)?filter\/([a-f\d]{24})\/?$/i;

async function fetchMadeFilter(id) {
  try {
    const res = await fetch(`${DEHUB_API}/filters/${encodeURIComponent(id)}`, { signal: AbortSignal.timeout(6000) });
    if (res.status === 404 || res.status === 403) return null;
    if (!res.ok) return undefined;
    const data = await res.json();
    return data && data.filter ? data.filter : null;
  } catch {
    return undefined;
  }
}

function buildFilterHtml(id, filter) {
  const canonicalUrl = `${APP_URL}/filter/${id}`;
  const author = filter.author || {};
  const by = author.username ? `@${String(author.username).replace(/^@/, '')}` : (author.displayName || 'someone');
  const name = truncate(String(filter.name || 'A filter'), 60);
  const title = `${name}: a filter by ${by} on Riftn`;
  const description = `Try the ${name} filter on your Moments, or make and share your own filter on Riftn.`;
  return entityHtml({
    canonicalUrl,
    title,
    description,
    image: shareImage('filters'),
    heading: title,
    breadcrumb: `<a href="${APP_URL}">Riftn</a> › <a href="${APP_URL}/filters">Filters</a>`,
    bodyHtml: `<p>${escHtml(description)}</p>
<p><a href="${APP_URL}/filters">See more filters people made</a>.</p>`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'CreativeWork',
      name,
      description,
      url: canonicalUrl,
      author: { '@type': 'Person', name: by },
      isPartOf: { '@type': 'WebSite', name: 'Riftn', url: APP_URL },
    },
  });
}

/** A moment (24-hour story): the poster as the card, never indexed. */
const MOMENT_PATH = /^\/(?:app\/)?moment\/([a-f\d]{24})\/?$/i;

async function fetchMoment(id) {
  try {
    const res = await fetch(`${DEHUB_API}/stories/${encodeURIComponent(id)}`, { signal: AbortSignal.timeout(6000) });
    if (res.status === 404 || res.status === 403) return null;
    if (!res.ok) return undefined;
    const data = await res.json();
    return data && data.item ? data : null;
  } catch {
    return undefined;
  }
}

function buildMomentHtml(id, moment) {
  const canonicalUrl = `${APP_URL}/moment/${id}`;
  const author = moment.author || {};
  const item = moment.item || {};
  const who = author.username ? `@${String(author.username).replace(/^@/, '')}` : (author.displayName || 'Someone');
  const ended = !!item.expired;
  const title = ended ? `${who}'s moment has ended` : `${who}'s moment on Riftn`;
  const description = ended
    ? 'Moments stay up for 24 hours. See what they are sharing now on Riftn.'
    : truncate(item.caption || `A moment from ${who}, up for 24 hours on Riftn.`, 200);
  const poster = !ended && /^https:\/\//.test(String(item.posterUrl || '')) ? item.posterUrl : SHARE_IMAGE;
  return entityHtml({
    canonicalUrl,
    title,
    description,
    image: poster,
    noindex: true,
    heading: title,
    breadcrumb: `<a href="${APP_URL}">Riftn</a>`,
    bodyHtml: `<p>${escHtml(description)}</p>`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: title,
      description,
      url: canonicalUrl,
      isPartOf: { '@type': 'WebSite', name: 'Riftn', url: APP_URL },
    },
  });
}

function buildBuilderPreviewHtml(id, appMeta) {
  const canonicalUrl = `${APP_URL}/builder/preview/${id}`;
  const name = truncate((appMeta && appMeta.title) || '', 80);
  const description = truncate(
    (appMeta && appMeta.description) || (name ? `${name}, an app built on Riftn Builder.` : 'An app built on Riftn Builder.'),
    200,
  );
  return entityHtml({
    canonicalUrl,
    title: name ? `${name}: Built with Riftn Builder` : 'Built with Riftn Builder',
    description,
    image: shareImage('builder'),
    noindex: true,
    heading: name || 'Built with Riftn Builder',
    breadcrumb: `<a href="${APP_URL}">Riftn</a> › <a href="${APP_URL}/builder">Builder</a>`,
    bodyHtml: `<p>${escHtml(description)}</p>
<p><a href="${APP_URL}/builder">Build your own with Riftn Builder</a>.</p>`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: name || 'Built with Riftn Builder',
      description,
      url: canonicalUrl,
      isPartOf: { '@type': 'WebSite', name: 'Riftn', url: APP_URL },
    },
  });
}

/**
 * A single bounty, /bounty/<job_number>.
 *
 * Before this existed the whole space was invisible: `work` is a reserved
 * ROUTE_SEGMENT, so shouldServeSSR's profile fall-through rejected
 * /work/<uuid>, and every bounty link anyone shared unfurled as the homepage
 * card under an `X-Robots-Tag: noindex`. Same failure the stages had — the gate
 * has to learn the route as well as the renderer.
 *
 * Title, description and indexability mirror src/features/work/seo.ts, which is
 * what the SPA writes for the same URL. Change one, change the other: bot copy
 * that has drifted from browser copy is what cloaking looks like from outside.
 */
function bountyMetaDescription(job) {
  const budget = Number(job.total_budget).toLocaleString('en-US', { maximumFractionDigits: 4 });
  return truncate(
    job.description ||
      `A ${job.job_type} bounty on Riftn paying ${budget} ${job.currency}. Claim it, submit your proof and get paid from escrow.`,
    200,
  );
}

/** Live bounties are indexable; finished ones are dead listings. So is one
 *  still marked open whose deadline has passed: nobody can act on it. */
export function isBountyIndexable(job, now = Date.now()) {
  if (job.status !== 'open' && job.status !== 'in_progress') return false;
  const deadline = job.deadline ? Date.parse(job.deadline) : NaN;
  return !(Number.isFinite(deadline) && deadline <= now);
}

/** The poster's full brief as paragraphs, or the meta description when there is none. */
function bountyBriefHtml(brief, fallback) {
  const paragraphs = String(brief || '')
    .replace(/\r/g, '')
    .split(/\n{2,}|\n(?=[-*•]\s)/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  if (!paragraphs.length) return `<p>${escHtml(fallback)}</p>`;
  return paragraphs.map((p) => `<p>${escHtml(p)}</p>`).join('\n');
}

function buildBountyHtml(job) {
  const canonicalUrl = `${APP_URL}/bounty/${job.job_number}`;
  const name = job.title || 'Bounty';
  const title = `${name} | Riftn Bounties`;
  const description = bountyMetaDescription(job);
  // The poster's own cover art when there is one; otherwise the board's card,
  // which at least says "bounty" rather than showing the generic Riftn banner.
  const image = absolutize(job.cover_image_url) || shareImage('work');
  const budget = Number(job.total_budget).toLocaleString('en-US', { maximumFractionDigits: 4 });

  // Deliberately NOT schema.org/JobPosting, which is the obvious fit and the
  // wrong one. Google's JobPosting rich result requires a real hiringOrganization
  // and either a jobLocation or an applicantLocationRequirements country; a
  // bounty has an anonymous wallet address for a poster and no geography at all,
  // so every one of those fields would have to be invented. Inventing them is
  // what earns a structured-data manual action. `Offer` carries the same facts
  // — price, currency, what is on offer, when it closes — truthfully, and
  // schema.org explicitly allows a crypto ticker in priceCurrency.
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Offer',
    name,
    description,
    url: canonicalUrl,
    price: Number(job.total_budget),
    priceCurrency: job.currency,
    availability: job.status === 'open'
      ? 'https://schema.org/InStock'
      : job.status === 'in_progress'
        ? 'https://schema.org/LimitedAvailability'
        : 'https://schema.org/SoldOut',
    ...(job.created_at ? { validFrom: job.created_at } : {}),
    ...(job.deadline ? { availabilityEnds: job.deadline } : {}),
    ...(image ? { image } : {}),
    itemOffered: { '@type': 'Service', name, ...(job.platform ? { serviceType: job.platform } : {}) },
    offeredBy: ORG_JSONLD,
  };

  const deadline = job.deadline ? new Date(job.deadline).toUTCString() : '';
  return entityHtml({
    canonicalUrl,
    title,
    description,
    image,
    jsonLd,
    ogType: 'website',
    noindex: !isBountyIndexable(job),
    heading: name,
    breadcrumb: `<a href="${APP_URL}">Riftn</a> › <a href="${APP_URL}/work">Bounties</a>`,
    // The whole brief, not the 200-character meta cut of it: the crawl found
    // every bounty page at ~76 words, which was that cut plus the facts line.
    bodyHtml: `${bountyBriefHtml(job.description, description)}
<p><strong>${escHtml(budget)} ${escHtml(job.currency)}</strong> · ${escHtml(job.job_type)}${job.platform ? ` · ${escHtml(job.platform)}` : ''} · ${escHtml(String(job.status).replace(/_/g, ' '))}</p>
${Array.isArray(job.tags) && job.tags.length ? `<p>Tags: ${job.tags.slice(0, 10).map((t) => escHtml(String(t))).join(', ')}</p>` : ''}
${deadline ? `<p>Closes ${escHtml(deadline)}</p>` : ''}
<p>${Number(job.units_approved) || 0} of ${Number(job.max_units) || 0} slots filled · ${Number(job.application_count) || 0} applicants${Number(job.view_count) ? ` · ${Number(job.view_count).toLocaleString('en-US')} views` : ''}</p>
<h2>How a Riftn bounty works</h2>
<p>A bounty is a scoped task with a budget attached, posted by a Riftn account and open to anyone. The poster funds it up front and the money is held in escrow; a worker applies, does the work, submits it, and is paid in ${escHtml(!job.currency || job.currency === 'DHB' ? 'tokens' : job.currency)} on approval${Number(job.price_per_unit) > 0 ? `, ${escHtml(Number(job.price_per_unit).toLocaleString('en-US', { maximumFractionDigits: 4 }))} ${escHtml(job.currency === 'DHB' ? 'tokens' : job.currency || '')} per completed unit, up to ${Number(job.max_units) || 0} on this one` : ''}. Disputes go to the platform, and an unfilled bounty returns its funds to the poster when it closes. The open board is at <a href="${APP_URL}/work">riftn.com/work</a>.</p>`,
  });
}

/**
 * A shared Creator Flow, /creator/flow/<id>. The row's cover_url is the first
 * finished still in the graph; a flow that has not rendered anything yet
 * falls back to the creator card, which is still the page's subject.
 */
function buildCreatorFlowHtml(flow) {
  const canonicalUrl = `${APP_URL}/creator/flow/${flow.id}`;
  const name = flow.name || 'Creator Flow';
  const nodeCount = Number(flow.node_count) || 0;
  const description = truncate(
    `${name}, a shared AI generation flow on Riftn with ${nodeCount} node${nodeCount === 1 ? '' : 's'}. Open a copy in Creator Flow to run it with your own prompts and references.`,
    200,
  );
  return entityHtml({
    canonicalUrl,
    title: `${name} | Riftn Creator Flow`,
    description,
    image: absolutize(flow.cover_url) || shareImage('creator'),
    ogType: 'article',
    heading: name,
    breadcrumb: `<a href="${APP_URL}">Riftn</a> › <a href="${APP_URL}/creator">Creator</a> › <a href="${APP_URL}/creator/flow">Flow</a>`,
    bodyHtml: `<p>${escHtml(description)}</p>
<p><a class="dh-cta" href="${appHref(canonicalUrl)}" rel="nofollow">Open this flow</a> · <a href="${APP_URL}/creator/flow">Build your own</a></p>`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'CreativeWork',
      name,
      description,
      url: canonicalUrl,
      ...(flow.created_at ? { dateCreated: flow.created_at } : {}),
      ...(flow.updated_at ? { dateModified: flow.updated_at } : {}),
      // A WebPage: a nested SoftwareApplication is still a Software App item
      // to Google, and invalid without a rating.
      isPartOf: { '@type': 'WebPage', name: 'Riftn Creator Flow', url: `${APP_URL}/creator/flow` },
    },
  });
}

/**
 * A single creator pack, /packs/<slug>. Its card shows the first few items
 * under its name; the bare cover was one tiny sticker, 200px at most.
 */
function buildCreatorPackHtml(pack) {
  const canonicalUrl = `${APP_URL}/packs/${pack.slug}`;
  const name = pack.name || 'Pack';
  const kind = pack.kind === 'emoji' ? 'emoji pack' : pack.kind === 'sticker' ? 'sticker pack' : 'GIF pack';
  const count = Number(pack.item_count) || 0;
  const description = `${name}, a Riftn ${kind} with ${count} item${count === 1 ? '' : 's'}. Add it to your picker and use it in chats, comments and reactions.`;
  return entityHtml({
    canonicalUrl,
    title: `${name}: Riftn ${kind}`,
    description,
    image: count ? entityShareImageUrl('pack', pack.slug) : shareImage('packs'),
    heading: name,
    breadcrumb: `<a href="${APP_URL}">Riftn</a> › <a href="${APP_URL}/packs">Packs</a>`,
    bodyHtml: `<p>${escHtml(description)}</p>
<p><a class="dh-cta" href="${appHref(canonicalUrl)}" rel="nofollow">Add this pack</a> · <a href="${APP_URL}/packs">Browse packs</a></p>`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'ImageGallery',
      name,
      description,
      url: canonicalUrl,
      ...(pack.cover_url ? { image: pack.cover_url } : {}),
      numberOfItems: count,
      ...(pack.created_at ? { dateCreated: pack.created_at } : {}),
    },
  });
}

export function boardAuthor(name, username) {
  const handle = String(username || '').trim().replace(/^@+/, '');
  // The board's service account has a dedicated canonical page. Other
  // reserved names must never be treated as ordinary profile paths.
  if (handle.toLowerCase() === 'assistant') return { '@type': 'Person', name, url: APP_URL + '/assistant' };
  const profile = /^[a-z0-9_.-]+$/i.test(handle) && couldBeProfileSegment(handle.toLowerCase(), SYSTEM_ROUTES);
  return { '@type': 'Person', name, ...(profile ? { url: APP_URL + '/' + encodeURIComponent(handle) } : {}) };
}

/**
 * A single DAO proposal, /app/governance/<n> (or the legacy uuid). An attached
 * image is the share card; otherwise the governance card stands in.
 */
function buildProposalHtml(proposal) {
  const canonicalUrl = `${APP_URL}/app/governance/${proposal.proposal_number ?? proposal.id}`;
  const name = proposal.title || 'Proposal';
  const author = proposal.author_username
    ? `@${proposal.author_username}`
    : `${String(proposal.author_wallet_address || '').slice(0, 6)}...${String(proposal.author_wallet_address || '').slice(-4)}`;
  const status = String(proposal.status || 'open').replace(/_/g, ' ');
  const votes = Number(proposal.vote_count) || 0;
  const description = truncate(
    proposal.description || `${name}, a governance proposal on Riftn, ${status}, with ${votes} votes.`,
    200,
  );
  return entityHtml({
    canonicalUrl,
    title: `${name} | Riftn Governance Proposal`,
    description: proposalSummary(description, status, votes),
    image: proposal.media_type === 'image' && /^https:\/\//.test(String(proposal.media_url || ''))
      ? proposal.media_url
      : shareImage('governance'),
    ogType: 'article',
    heading: name,
    breadcrumb: `<a href="${APP_URL}">Riftn</a> › <a href="${APP_URL}/governance">Governance</a>`,
    bodyHtml: `<p>${escHtml(description)}</p>
<p><strong>${escHtml(status)}</strong> · ${votes} votes · ${Number(proposal.comment_count) || 0} comments · proposed by ${escHtml(author)}</p>`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'DiscussionForumPosting',
      headline: name,
      text: description,
      url: canonicalUrl,
      datePublished: proposal.created_at,
      ...(proposal.updated_at ? { dateModified: proposal.updated_at } : {}),
      author: boardAuthor(author, proposal.author_username),
      commentCount: Number(proposal.comment_count) || 0,
      interactionStatistic: {
        '@type': 'InteractionCounter',
        interactionType: 'https://schema.org/LikeAction',
        userInteractionCount: votes,
      },
    },
  });
}

/**
 * A single request or bug report on the Build board, /build?feature=<id>
 * (older /features and /requests links 301 here, query intact). FeaturesPage never mints a per-request
 * URL of its own — `?feature=<id>` is read purely client-side to scrollIntoView
 * the card by its DOM id (`#feature-<id>`) — so every deep link into the board,
 * no matter which request or whose reply someone was looking at when they
 * copied the address bar, unfurled as the one static `features` MARKETING_PAGES
 * card below. Read straight from PostgREST, same as stores/events/stages/
 * bounties above: ssr-seo has never heard of this table either.
 */
function buildFeatureRequestHtml(feature, replies = []) {
  const comments = replies.flatMap(reply => {
    const text = String(reply.content || '').trim();
    const handle = String(reply.username || '').trim();
    if (!text || !handle || !reply.created_at || reply.parent_id) return [];
    return [{
      '@type': 'Comment',
      text,
      datePublished: reply.created_at,
      author: boardAuthor('@' + handle, handle),
    }];
  });
  const thread = comments.map(comment =>
    '<blockquote><p>' + escHtml(comment.text) + '</p><footer>' + escHtml(comment.author.name) + '</footer></blockquote>'
  ).join('');
  const canonicalUrl = `${APP_URL}/build?feature=${feature.id}`;
  const name = feature.title || 'Feature Request';
  const description = truncate(
    feature.description || 'A community feature request or bug report on the Riftn roadmap board.',
    200,
  );
  const image = absolutizeImage(feature.image_url) || shareImage('build');
  const authorName = feature.author_username
    ? `@${feature.author_username}`
    : `${feature.author_wallet_address.slice(0, 6)}...${feature.author_wallet_address.slice(-4)}`;
  const status = String(feature.status || 'open').replace(/_/g, ' ');
  const category = String(feature.category || 'other').replace(/_/g, ' ');
  const preview = requestPreview(name, feature.description, status);

  return entityHtml({
    canonicalUrl,
    ...preview,
    image,
    ogType: 'article',
    // Shareable by whoever holds the link, not a search result: see the
    // features entry of ENTITY_SITEMAPS.
    noindex: true,
    heading: name,
    breadcrumb: `<a href="${APP_URL}">Riftn</a> › <a href="${APP_URL}/build">Build</a>`,
    bodyHtml: `<p>${escHtml(description)}</p>
<p><strong>${escHtml(status)}</strong> · ${escHtml(category)}</p>
<p>${Number(feature.vote_count) || 0} votes · ${Number(feature.comment_count) || 0} comments · posted by ${escHtml(authorName)}</p>${thread}`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'DiscussionForumPosting',
      headline: name,
      text: description,
      url: canonicalUrl,
      datePublished: feature.created_at,
      ...(feature.updated_at ? { dateModified: feature.updated_at } : {}),
      ...(image ? { image } : {}),
      author: boardAuthor(authorName, feature.author_username),
      ...(comments.length ? { comment: comments } : {}),
      commentCount: Number(feature.comment_count) || 0,
      interactionStatistic: {
        '@type': 'InteractionCounter',
        interactionType: 'https://schema.org/LikeAction',
        userInteractionCount: Number(feature.vote_count) || 0,
      },
    },
  });
}

/** The full guide article, pre-rendered from its React page into
 *  public/guide-content/<slug>.json. Same caching rules as getDocsContent. */
const _guideContentCache = new Map();
async function getGuideContent(request, env, slug) {
  if (_guideContentCache.has(slug)) return _guideContentCache.get(slug);
  let content = null;
  try {
    const res = await env.ASSETS.fetch(new URL(`/guide-content/${slug}.json`, request.url), { headers: { Accept: 'application/json' } });
    if (res.ok) content = await res.json();
  } catch (e) {
    console.error('[Edge] guide content fetch failed', slug, e);
  }
  if (content) _guideContentCache.set(slug, content); // never cache failures
  return content;
}

function buildGuidePageHtml(slug, meta, contentHtml) {
  const canonicalUrl = `${APP_URL}/guides/${slug}`;
  // The rendered article carries its own <h1>; the fallback summary does not.
  const article = contentHtml || `<h1>${escHtml(meta.title)}</h1>
${meta.bodyHtml || `<p>${escHtml(meta.description)}</p>`}`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${escHtml(meta.title)}</title>
<meta name="description" content="${escHtml(meta.description)}">
<link rel="canonical" href="${canonicalUrl}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Riftn">
${ogLocaleTag()}
<meta property="og:url" content="${canonicalUrl}">
<meta property="og:title" content="${escHtml(meta.title)}">
<meta property="og:description" content="${escHtml(meta.description)}">
${twitterTextTags(meta.title, meta.description)}
${shareMetaTags(`guides/${slug}`, meta.title)}
<meta name="twitter:site" content="@riftn_com">
<script type="application/ld+json">${jsonLdScript({
  '@context': 'https://schema.org', '@type': 'Article',
  headline: meta.title, description: meta.description,
  // The route's own share card, and the organisation as author: the guide
  // has no byline, and inventing a Person for it would be a false claim.
  image: shareImage(`guides/${slug}`),
  ...(meta.datePublished ? { datePublished: meta.datePublished } : {}),
  ...(meta.dateModified || meta.datePublished ? { dateModified: meta.dateModified || meta.datePublished } : {}),
  author: { '@type': 'Organization', name: 'Riftn', url: APP_URL },
  publisher: ORG_JSONLD, mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
})}</script>
${breadcrumbScript([HOME_CRUMB, { name: 'Blog', url: `${APP_URL}/docs/blog` }, { name: meta.title.replace(/ (?:—|\|) Riftn Guide$/, ''), url: canonicalUrl }])}
</head>
<body>
<p><a href="${APP_URL}/">Riftn</a> › <a href="${APP_URL}/docs/blog">Blog</a></p>
<article><!--hl-body-->${article}<!--/hl-body--></article>
<p><a href="${APP_URL}/docs/blog">← All Riftn blog posts</a> · <a href="${APP_URL}/">Riftn home</a></p>
</body>
</html>`;
}


/** The share tags a blog post or guide's own page carries, or null. */
async function articleShareMeta(pathname, request, env) {
  const m = pathname.replace(/\/+$/, '').match(/^\/(?:docs\/blog|guides)\/([^/?#]+)$/);
  if (!m) return null;
  let slug;
  try { slug = decodeURIComponent(m[1]); } catch { return null; }
  const url = `${APP_URL}/guides/${encodeURIComponent(slug)}`;
  if (pathname.startsWith('/guides/') && Object.hasOwn(GUIDE_PAGES, slug)) {
    const g = GUIDE_PAGES[slug];
    return { url, title: g.title, description: g.description, image: shareImage(`guides/${slug}`), alt: g.title };
  }
  const manifest = await getBlogManifest(request, env);
  const post = manifest.get(slug);
  if (!post) return null;
  const description = (post.seoDescription || post.excerpt || `${post.title}, read on Riftn.`).replace(/\s+/g, ' ').trim();
  return {
    url,
    title: blogTitle(post),
    description: snippet(description, 280),
    image: buildBlogShareImage(post),
    alt: post.bannerImageAlt || post.title,
  };
}

/**
 * The SPA shell with an article's share tags in place of the homepage's.
 * Only the values change; React's SEOHead still takes over once it runs.
 */
async function withArticleShareMeta(resp, pathname, request, env) {
  const type = (resp.headers.get('Content-Type') || '').toLowerCase();
  if (resp.status !== 200 || !type.startsWith('text/html')) return resp;
  let meta = null;
  try { meta = await articleShareMeta(pathname, request, env); } catch { meta = null; }
  if (!meta) return resp;
  const set = (html, attr, key, value) => html.replace(
    new RegExp(`(<meta ${attr}="${key}" content=")[^"]*(")`, 'i'),
    (_, a, b) => `${a}${escHtml(value)}${b}`,
  );
  let html = await resp.text();
  html = html.replace(/<title>[^<]*<\/title>/i, () => `<title>${escHtml(meta.title)}</title>`);
  html = set(html, 'name', 'description', meta.description);
  html = set(html, 'property', 'og:type', 'article');
  html = set(html, 'property', 'og:title', meta.title);
  html = set(html, 'name', 'twitter:title', meta.title);
  html = set(html, 'property', 'og:description', meta.description);
  html = set(html, 'name', 'twitter:description', meta.description);
  html = set(html, 'property', 'og:image', meta.image);
  html = set(html, 'name', 'twitter:image', meta.image);
  html = html.replace('</head>', () => `<meta property="og:url" content="${escHtml(meta.url)}">
<meta property="og:image:alt" content="${escHtml(meta.alt)}">
</head>`);
  const out = new Response(html, resp);
  out.headers.delete('Content-Length');
  return out;
}

/** Minimal OG HTML served to bots when SSR times out or fails.
 *  Prevents them from caching the generic React SPA index.html,
 *  which has no post-specific image and causes the 2-3 hour re-scrape delay.
 */
function buildFallbackHtml(pathname, canonicalUrl) {
  const postMatch = pathname.match(/\/post\/(\d+)/);
  const postId = postMatch ? postMatch[1] : null;
  const title = postId
    ? 'Post on Riftn'
    : 'Riftn | Open Source, User Owned & Censorship Resistant Media';
  const description = HOME_DESCRIPTION;
  const image = shareImage('fallback');
  // Canonical must never echo mirror hostnames or query strings.
  const url = `${APP_URL}${canonicalizePath(pathname)}`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${title}</title>
  <meta name="description" content="${description}">
${canonicalizePath(pathname) === '/' ? `  <meta name="google-site-verification" content="${GOOGLE_SITE_VERIFICATION}">\n` : ''}  <meta property="og:type" content="website">
  <meta property="og:url" content="${url}">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:image" content="${image}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${title}">
  <meta name="twitter:description" content="${description}">
  <meta name="twitter:image" content="${image}">
  <meta name="twitter:site" content="@riftn_com">
  <link rel="canonical" href="${url}">
</head>
<body>
  <h1><a href="${url}">${title}</a></h1>
</body>
</html>`;
}

/**
 * First path segments that are NOT usernames. Read from the same list the app
 * refuses to hand out at signup, so the two can no longer disagree.
 *
 * This used to be a hand-kept array here, and every entry below the original
 * dozen was added reactively after a real route shipped and got read as a
 * profile: /stats, then a batch of seven (/connect looked like @connect), then
 * /apk (the download lander answered "Join @apk" to every unfurl), then /blog
 * (a user had registered that handle), then /arcade. Each of those was the same
 * bug arriving again because adding a route and reserving its name were two
 * separate manual steps in two separate files. Now they are one list: add a
 * top-level route, add it to src/lib/reserved-usernames.js, and both the signup
 * guard and this renderer pick it up together.
 */
const SYSTEM_ROUTES = new Set([
  ...ROUTE_SEGMENTS,
  ...WORKER_ASSET_ROUTES,
]);

// Fixed paths the edge 301s elsewhere. A user whose handle matches one can't be
// reached at riftn.com/<handle>, so the profile sitemap leaves them out too
// (riftn.com/support was listed for @support and answered a redirect).
const SPA_REDIRECTS = {
  '/radio': '/music',
  '/app/radio': '/music',
  // The bridge is gone (App.tsx redirects it the same way).
  '/bridge': '/buy',
  '/app/bridge': '/buy',
  // Prize draws are gone (App.tsx redirects it the same way).
  '/raffle': '/arcade',
  '/app/raffle': '/arcade',
  '/mcp': '/connect',
  '/app/mcp': '/connect',
  // Short address for the developer hub (App.tsx redirects it the same way).
  '/developers': '/docs/developers',
  '/developer': '/docs/developers',
  // The sign-in help link in the app opens /support.
  '/support': '/docs/contact',
  // A relative Telegram link on the old site. Contact lists the current channel.
  '/t.me/dehubofficial': '/docs/contact',
  // Activity is the Market's Activity tab (App.tsx redirects it the same way).
  '/activity': '/fractions?tab=activity&scope=all',
  '/app/activity': '/fractions?tab=activity&scope=all',
};
export const PROFILE_SITEMAP_SKIP = new Set([
  ...SYSTEM_ROUTES,
  ...Object.keys(SPA_REDIRECTS).filter((p) => !p.slice(1).includes('/')).map((p) => p.slice(1)),
]);


// `bot|crawl|spider` covers the crawlers that announce themselves. It does NOT
// cover Google's own non-Googlebot tooling (Google-InspectionTool backs Search
// Console's URL Inspection; GoogleOther backs assorted product checks including
// the OAuth app-verification homepage fetch) nor plain HTTP clients. Those all
// fell through to the SPA shell — an empty <div id="root"> — which is why OAuth
// verification reported dehub.io as unresponsive in July 2026.
//
// Deliberately excludes headless-browser UAs: those execute JS and are better
// served the real SPA. Every UA added here is a non-rendering fetcher, so the
// prerendered HTML is strictly more than it could otherwise see.
//
// The link-preview fetchers on the second line name no bot at all: Bluesky's
// Cardyb, Mastodon before 4.2 (`http.rb/… (Mastodon/…)`), Teams/Skype,
// Embedly, Iframely, VK, Google Chat's snippet fetcher, and the user-triggered
// AI fetchers (the `*-User/1.0` agents, matched on `-user/`). Each of them unfurled
// every Riftn link as the homepage card. Naver's Yeti and Yahoo's Slurp are
// search crawlers that do not run the SPA.
const BOT_UA_PATTERN = /bot|crawl|spider|wordpress|facebook|twitter|linkedin|whatsapp|telegram|slack|discord|facebot|oggrabber|google-inspectiontool|googleother|apis-google|feedfetcher|curl|wget|python-requests|python-urllib|axios|node-fetch|got |okhttp|go-http-client|java\/|libwww-perl|ruby|postmanruntime|insomnia|httpie|cardyb|bluesky|mastodon|http\.rb|skypeuripreview|embedly|iframely|vkshare|yeti|slurp|-user\/|gemini-deep-research|google-notebooklm|google \(\+https/i;

// Search engines, as opposed to link previewers. When the data behind a page
// cannot be read, a search engine should be told to come back (503) rather
// than shown a thin stand-in it might index; a previewer only ever wants a
// card, and a stand-in card beats a failed unfurl.
const SEARCH_BOT_UA_PATTERN = /googlebot|google-inspectiontool|googleother|storebot-google|adsbot-google|bingbot|msnbot|bingpreview|applebot|duckduckbot|duckassistbot|yandex|baiduspider|petalbot|seznambot|qwantbot|yeti|slurp|gptbot|oai-searchbot|claudebot|claude-searchbot|perplexitybot|perplexity-user|chatgpt-user|claude-user|meta-externalagent|mistralai-user|ccbot|amazonbot|bytespider|ahrefsbot|semrushbot|mj12bot|dotbot/i;

// Aggressive scrapers that collect pages to train AI models and send no
// visitors back: a 403 on every path except Riftn's own pages about itself,
// matching their group in public/robots.txt. Robots rules alone are a
// request; this is the part that holds for the ones that ignore it.
//
// Deliberately NOT here: the major AI crawlers (GPTBot, ClaudeBot, Claude-Web,
// anthropic-ai, CCBot, Applebot-Extended), which may read Riftn so it shows up
// in AI answers; search engines (Googlebot, Bingbot, Applebot), link
// previewers (facebookexternalhit, Twitterbot, Discordbot, TelegramBot...),
// and the AI search / user-triggered fetchers (OAI-SearchBot, ChatGPT-User,
// Claude-SearchBot, Claude-User, PerplexityBot, Perplexity-User,
// DuckAssistBot, MistralAI-User). Those show Riftn links to people and send
// them here. Meta-ExternalFetcher is a user fetch; Meta-ExternalAgent and
// FacebookBot are Meta's training crawlers.
const AI_TRAINING_BOT_UA_PATTERN = /\b(?:bytespider|meta-externalagent|facebookbot|diffbot|omgilibot|omgili|imagesiftbot|timpibot|ai2bot|pangubot|img2dataset|cohere-ai|cohere-training-data-crawler|webzio-extended|scrapy|iaskspider|kangaroo bot|velenpublicwebcrawler|friendlycrawler|icc-crawler|sidetrade indexer bot)\b/i;

export function isAiTrainingBotUa(ua) {
  return AI_TRAINING_BOT_UA_PATTERN.test(ua || '');
}

/** The 403 an AI training crawler gets, or null for everyone else. */
/**
 * Riftn's own pages about itself: the home page, docs, guides, blog,
 * llms.txt and the product pages llms.txt points to (compare, glossary,
 * pricing and the like). Training crawlers may read these, so that assistants
 * know what Riftn is and that DeHub became Riftn. Nothing a member posted is
 * in here. public/robots.txt carries the same list as Allow lines.
 */
const AI_TRAINING_OPEN_PATH = /^\/(?:$|robots\.txt$|llms(?:-full)?\.txt$|rss\.xml$|(?:docs|guides|blog|connect)(?:\/|$)|(?:compare|glossary|pricing|premium|creator|converter|migrate-youtube|dehub-app)$)/;

export function aiTrainingBotRefusal(request) {
  if (!isAiTrainingBotUa(request.headers.get('User-Agent'))) return null;
  const url = new URL(request.url);
  if (AI_TRAINING_OPEN_PATH.test(url.pathname)) return null;
  return new Response('AI training crawlers are not allowed on Riftn. See /robots.txt.\n', {
    status: 403,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, noai, noimageai',
    },
  });
}

// Plain HTTP clients and scraping libraries. A person never browses with one;
// a script that does is held to a page rate a person could not reach. Link
// previewers, search engines and the app are not in it (the Android app's
// OkHttp is left out on purpose: many phones share one carrier address).
const SCRIPTED_CLIENT_UA_PATTERN = /^\s*$|curl\/|wget\/|python-requests|python-urllib|python-httpx|aiohttp|axios\/|node-fetch|undici|got \(|go-http-client|java\/|libwww-perl|ruby|postmanruntime|insomnia|httpie|scrapy|colly|guzzlehttp|reqwest|wget2/i;

export function isScriptedClientUa(ua) {
  return SCRIPTED_CLIENT_UA_PATTERN.test(ua || '');
}

// TV browsers: Google TV / Android TV, Fire TV (Silk, AFT*), Samsung (Tizen),
// LG (webOS), Sony BRAVIA, Philips, Roku, HbbTV sets and the TV browser apps.
// Matches src/lib/tv-browser-pair.ts isTvBrowser.
const TV_BROWSER_UA_PATTERN = /\b(?:GoogleTV|Google TV|Android TV|AndroidTV|BRAVIA|SmartTV|SMART-TV|SmartHub|Tizen|Web0S|webOS|NetCast|HbbTV|CrKey|AFT(?!ER\b)[A-Z0-9]{1,4}|Silk\/.*(?:AFT|TV)|Roku|PhilipsTV|AQUOS|VIERA|Opera TV|Vewd|TV Bro|Puffin TV|Large Screen|SHIELD Android TV|MiTV|MIBOX|Chromecast)\b/i;

export function isTvBrowserUa(ua) {
  return TV_BROWSER_UA_PATTERN.test(ua || '');
}

/**
 * riftn.com/tv on a TV: the one-file TV screen (public/tv-lite/screen.html)
 * instead of the full app, which a TV's CPU takes 20 s or more to start.
 * Bare "/" on a TV goes to /tv. "Full site" on that page sets riftn_tv_full,
 * which turns this off for that TV; ?lite=1 forces the TV screen on any
 * browser and clears it. Returns null when the full app should answer.
 */
export function tvScreenDecision(request, url, path) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  if (path !== '/' && path !== '/tv' && path !== '/app/tv') return null;
  const forced = url.searchParams.get('lite') === '1';
  if (!forced) {
    if (!isTvBrowserUa(request.headers.get('User-Agent'))) return null;
    if (url.searchParams.get('full') === '1') return null;
    if (/(?:^|;\s*)riftn_tv_full=1(?:;|$)/.test(request.headers.get('Cookie') || '')) return null;
  }
  if (path === '/') return { redirect: '/tv' };
  return { serve: true, clearFull: forced };
}

/**
 * Per-address limits at the edge, on Cloudflare's rate-limiting bindings
 * (wrangler.jsonc "ratelimits"). Each is counted per Cloudflare location and
 * keyed on the visitor's address, which only the edge knows: the API behind
 * the relays sees the Worker, not the visitor. A missing binding (tests, a
 * host deployed without it) limits nothing, and a binding error lets the
 * request through rather than breaking the site.
 */
export async function edgeRateLimited(env, binding, ip, scope) {
  const limiter = env && env[binding];
  if (!limiter || typeof limiter.limit !== 'function') return null;
  if (!ip) return null;
  try {
    const { success } = await limiter.limit({ key: `${scope}:${ip}` });
    if (success) return null;
  } catch {
    return null;
  }
  return new Response(JSON.stringify({ error: 'Too many requests. Slow down and try again in a minute.' }), {
    status: 429,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Retry-After': '60',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

/**
 * The visitor's address. dehub.io reaches the Worker through the nginx
 * gateway as origin.dehub.io, so there CF-Connecting-IP is the gateway for
 * everyone and the gateway's X-Real-IP is the visitor (as in
 * server/account-mcp-auth.js). Read before canonicalOriginRequest renames
 * the host. Only used to key rate limits.
 */
export function edgeVisitorIp(request) {
  const viaGateway = new URL(request.url).hostname === 'origin.dehub.io'
    && request.headers.get('X-DeHub-Public-Host') === 'dehub.io';
  return (viaGateway && request.headers.get('X-Real-IP')) || request.headers.get('CF-Connecting-IP') || '';
}

export function isSearchBotUa(ua) {
  return SEARCH_BOT_UA_PATTERN.test(ua || '');
}

// A link-preview crawler and a social app's in-app browser are not the same
// thing, and the brand words above cannot tell them apart. "Twitter for
// iPhone/10.31", "LinkedInApp" and "WhatsApp/2.24.1.75 A" each sit at the end
// of an ordinary WebView user agent belonging to a PERSON who tapped a shared
// link — and they matched `twitter`, `linkedin` and `whatsapp`, so everyone
// arriving from those apps was served the prerendered crawler page instead of
// Riftn. The only control on that page is a link back to its own URL, which is
// classified the same way and answers with the same page — the reported
// "View on Riftn does nothing". It covered every shared post, profile, doc and
// referral landing, which is the whole point of sharing a link.
//
// The tell is the rendering engine. A fetcher either omits it entirely
// (`Twitterbot/1.0`, `WhatsApp/2.23.20.0 A`, `facebookexternalhit/1.1`) or
// declares itself behind `compatible;` (`Mozilla/5.0 (compatible;
// LinkedInBot/1.0)`, Googlebot, Google-InspectionTool, Discordbot). A WebView
// sends the real AppleWebKit/Gecko token and never says `compatible;`.
//
// Anything that still names itself a crawler inside a browser-shaped UA
// (Applebot, Chrome-Lighthouse, SkypeUriPreview) stays on the bot side.
// Google Chat's fetcher is the one of those that wears a full Chrome UA with
// no `compatible;`, so its signature is listed here too.
const CRAWLER_TOKEN_PATTERN = /\b(?:bot|crawler|spider|scraper)\b|(?:bot|crawler|spider)[/-]|externalhit|externalagent|externalfetcher|oggrabber|lighthouse|inspectiontool|preview|cardyb|embedly|iframely|vkshare|-user\/|google \(\+https/i;

function looksLikeRenderingBrowser(ua) {
  if (!/AppleWebKit\/[\d.]|Gecko\/\d/i.test(ua)) return false;
  if (/compatible[;)]/i.test(ua)) return false;
  return !CRAWLER_TOKEN_PATTERN.test(ua);
}

// Every browser and in-app WebView introduces itself as `Mozilla/5.0 ...`
// (Presto Opera as `Opera/`). A UA that does not is a program fetching the
// page, and a program cannot run the SPA, so it reads the prerendered card.
// Our own link-preview function (`DeHubLinkPreview/1.0`) named no bot and got
// the homepage shell, so every article, post and profile pasted into a Riftn
// post unfurled as the generic "Riftn" card. Same for any new previewer that
// has not been listed in BOT_UA_PATTERN yet.
const BROWSER_UA_PREFIX = /^\s*(?:mozilla|opera)\//i;

export function isCrawlerUa(ua) {
  const agent = ua || '';
  if (agent.trim() && !BROWSER_UA_PREFIX.test(agent)) return true;
  return BOT_UA_PATTERN.test(agent) && !looksLikeRenderingBrowser(agent);
}

// The escape hatch out of a prerendered page. Every self-referencing CTA in
// crawler HTML ("View on Riftn", "Open X on Riftn") points at the page's own
// URL, so without a marker the link re-requests that URL, is judged the same
// way and renders the same page again. `?app=1` forces the React SPA for any
// user agent, and its response carries a noindex so the query-string twin
// never enters the index.
const APP_ESCAPE_PARAM = 'app';

/**
 * Every prerendered page is Riftn's front door. It is what a crawler indexes,
 * what a preview card is built from, and what anyone lands on when a link is
 * opened somewhere an ordinary browser is not. For years it was raw markup —
 * pale-green links on black, a #00ff00 "View on Riftn" button, sans-serif —
 * which looked nothing at all like the product it was advertising.
 *
 * This is the app's own design system (the rule block at the top of
 * src/index.css: black / white / zinc only, Manrope, liquid glass, no coloured
 * accents) reduced to one inline stylesheet. Inline on purpose — a crawler
 * fetches one document and the page has to render from it alone, so a
 * stylesheet request is a request that may never be made.
 *
 * It reaches every prerendered response through guard(), including the pages
 * proxied from the ssr-seo function: that function deploys on its own track
 * and cannot be relied on to change, so its markup is restyled here instead.
 */
const PRERENDER_STYLE = `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap"><style>
:root{--dh-bg:#000;--dh-panel:#131316;--dh-line:rgba(255,255,255,.12);--dh-fg:#fff;--dh-muted:#a1a1aa;--dh-dim:#71717a}
*{box-sizing:border-box}
body{margin:0;background:var(--dh-bg);color:var(--dh-fg);font-family:'Manrope','Apple Color Emoji','Noto Color Emoji','Segoe UI Emoji',system-ui,-apple-system,'Segoe UI',sans-serif;line-height:1.65;-webkit-font-smoothing:antialiased;overflow-wrap:break-word}
.dh-head{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 20px;border-bottom:1px solid var(--dh-line);background:rgba(0,0,0,.72);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px)}
.dh-head img{height:26px;width:auto;display:block;border:0;border-radius:0;margin:0}
.dh-head a{border:0}
.dh-open{font-size:13px;font-weight:700;padding:7px 15px;border-radius:999px;background:rgba(255,255,255,.08);border:1px solid var(--dh-line);color:#fff;white-space:nowrap}
.dh-open:hover{background:rgba(255,255,255,.16)}
.dh-main{max-width:760px;margin:0 auto;padding:36px 20px 52px}
h1{font-size:34px;line-height:1.16;font-weight:900;letter-spacing:-.01em;margin:0 0 14px}
h2{font-size:20px;font-weight:700;margin:34px 0 12px}
h3{font-size:16px;font-weight:700;margin:24px 0 8px}
p,li{color:var(--dh-muted)}
p{margin:0 0 14px}
strong{color:#fff}
a{color:#fff;text-decoration:none;border-bottom:1px solid rgba(255,255,255,.28)}
a:hover{border-bottom-color:#fff}
img{max-width:100%;height:auto;display:block;border-radius:16px;border:1px solid var(--dh-line);margin:22px 0}
.dh-watch-player{display:block;width:100%;max-height:70vh;aspect-ratio:16/9;object-fit:contain;margin:16px 0 22px;background:#000;border-radius:16px}
.dh-cta{display:inline-block;margin:12px 0 6px;padding:11px 24px;border-radius:10px;background:#fff;color:#000;font-weight:700;border:0}
.dh-cta:hover{background:#e4e4e7;border:0}
nav{margin:34px 0 0;display:flex;flex-wrap:wrap;gap:8px}
nav h2{flex:0 0 100%;font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--dh-dim);margin:0}
nav ul{flex:0 0 100%;list-style:none;padding:0;margin:0;display:flex;flex-wrap:wrap;gap:8px}
nav li{margin:0}
nav a,nav strong{display:inline-block;padding:7px 14px;border-radius:999px;background:rgba(255,255,255,.06);border:1px solid var(--dh-line);color:var(--dh-muted);font-size:13px;font-weight:400}
nav a:hover{background:rgba(255,255,255,.12);color:#fff;border-color:rgba(255,255,255,.3)}
nav strong{background:rgba(255,255,255,.14);border-color:rgba(255,255,255,.3);color:#fff}
section{margin:34px 0 0}
section h2{font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--dh-dim);margin:0 0 12px}
section ul{list-style:none;padding:0;margin:0}
section li{padding:12px 16px;margin:0 0 8px;background:var(--dh-panel);border:1px solid var(--dh-line);border-radius:12px}
section li a{border:0;font-weight:700}
code{background:rgba(255,255,255,.07);border:1px solid var(--dh-line);border-radius:6px;padding:1px 6px;font-size:.92em}
table{width:100%;border-collapse:collapse;margin:18px 0}
td,th{border:1px solid var(--dh-line);padding:9px 11px;text-align:left}
th{color:#fff;font-weight:700}
.dh-foot{border-top:1px solid var(--dh-line);padding:24px 20px 30px;color:var(--dh-dim);font-size:13px;text-align:center}
.dh-foot a{color:var(--dh-muted);border:0}
.dh-foot a:hover{color:#fff}
@media(max-width:600px){h1{font-size:27px}.dh-main{padding:26px 16px 40px}}
</style>`;

// Site-wide links on every crawler page point at canonical URLs: /app/explore
// canonicalises to /explore and /guides 301s to /docs/blog, so linking either
// spent a hop or a duplicate on every page.
const PRERENDER_HEADER = `<header class="dh-head"><a href="${APP_URL}/"><img src="${APP_URL}/brand/riftn-wordmark-white.png" alt="Riftn" width="720" height="213"></a><a class="dh-open" href="${APP_URL}/explore">Open Riftn</a></header><main class="dh-main">`;

// The main guide for each search we want to be found for. Every page links to
// them; keep the list short, and the names in LINK_LABELS.
const FOOTER_GUIDES = [
  ['best-decentralized-social-media-platforms', 'Decentralized social media platforms'],
  ['top-10-alternative-social-media-apps', 'Alternative social media apps'],
  ['what-is-decentralized-social-media', 'What is decentralized social media?'],
  ['first-user-built-social-network', 'First user-built social network'],
  ['top-50-decentralized-social-apps', 'Top 50 decentralized apps'],
];

const PRERENDER_FOOTER = `</main><footer class="dh-foot">Riftn (formerly DeHub) | open source, user owned and censorship resistant media.<br><a href="${APP_URL}/docs">Docs</a> · <a href="${APP_URL}/docs/blog">Blog</a> · <a href="${APP_URL}/glossary">Glossary</a> · <a href="${APP_URL}/compare">Compare</a> · <a href="${APP_URL}/explore">Explore</a> · <a href="${APP_URL}/download">Download</a><br>${FOOTER_GUIDES.map(([slug, label]) => `<a href="${APP_URL}/guides/${slug}">${label}</a>`).join(' · ')}</footer>`;

/**
 * The other half of the problem: every builder in this file, and the ssr-seo
 * function, carries its own hardcoded inline colours, and each one outranks the
 * sheet above. They are dropped wholesale so a single stylesheet owns the page.
 * Scoped outside script and style blocks, where the same characters could
 * belong to content rather than to an element.
 */
function stripInlineStyles(html) {
  return html
    .split(/(<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>)/i)
    .map((part, i) => (i % 2 ? part : part.replace(/\sstyle="[^"]*"/gi, '')))
    .join('');
}

// Inline element styles are stripped from public documents. Derive a scoped
// rule from the numeric attributes for both the readable and no-script views.
function watchPlayerStyle(html) {
  const size = /<video id="video" class="dh-watch-player"[^>]* width="([1-9]\d{0,4})" height="([1-9]\d{0,4})"/.exec(html);
  if (!size) return '';
  const [, w, h] = size;
  return `<style>video#video.dh-watch-player,#root .edge-public-content video#video.dh-watch-player{aspect-ratio:auto ${w}/${h};max-width:calc(70vh * ${w} / ${h});height:auto;margin-inline:auto}</style>`;
}

/**
 * The head boilerplate every crawler page needs, applied at the one point
 * they all pass through.
 *
 * The proxied post and profile pages arrive with a viewport meta and titles
 * already clamped by normalizeProxiedMeta. The pages built at the edge —
 * guides, docs, blog, marketing, stores, stages, bounties — return before that
 * runs and carried neither: the 2026-09-13 crawl found 177 of 178 static pages
 * with no viewport, so mobile-first indexing lays them out at desktop width,
 * and 65 titles of 71–110 characters, all on the pages written to rank, which
 * Google cuts off. One place, both fixed. Idempotent for the pages that
 * already had them: a present viewport is left alone and a title inside the
 * limit is byte-identical on the way out.
 */
const VIEWPORT_META = '<meta name="viewport" content="width=device-width, initial-scale=1">';
const HTML_ENTITIES = { '&amp;': '&', '&quot;': '"', '&lt;': '<', '&gt;': '>', '&#39;': "'" };
function clampEscapedTitle(escaped, max) {
  const plain = String(escaped).replace(/&(?:amp|quot|lt|gt|#39);/g, (e) => HTML_ENTITIES[e]);
  if (plain.length <= max) return escaped;
  return escHtml(clampTitle(plain, max));
}
function normalizePrerenderedHead(html) {
  let out = html;
  if (!/<meta[^>]+name="viewport"/i.test(out)) {
    const withCharset = out.replace(/(<meta charset="[^"]*">)/i, `$1\n${VIEWPORT_META}`);
    out = withCharset !== out ? withCharset : out.replace('<head>', `<head>\n${VIEWPORT_META}`);
  }
  return out
    .replace(/(<title>)([^<]*)(<\/title>)/i, (m, a, v, b) => `${a}${clampEscapedTitle(v, TITLE_MAX)}${b}`)
    .replace(
      /(<meta (?:property|name)="(?:og:title|twitter:title|og:image:alt|twitter:image:alt)" content=")([^"]*)(">)/g,
      (m, a, v, b) => `${a}${clampEscapedTitle(v, TITLE_MAX)}${b}`,
    );
}

export function stylePrerendered(html) {
  if (typeof html !== 'string') return html;
  if (!html.includes('</head>') || !html.includes('</body>')) return html;
  if (html.includes('class="dh-main"')) return html;
  return stripInlineStyles(normalizePrerenderedHead(html).replace('</head>', () => `${PRERENDER_STYLE}${watchPlayerStyle(html)}</head>`))
    .replace(/<body[^>]*>/i, `<body>${PRERENDER_HEADER}`)
    .replace('</body>', `${PRERENDER_FOOTER}</body>`);
}

export function appHref(url) {
  if (url.includes(`${APP_ESCAPE_PARAM}=1`)) return url;
  return `${url}${url.includes('?') ? '&' : '?'}${APP_ESCAPE_PARAM}=1`;
}

/**
 * The same links without the escape, for search engines. robots.txt keeps them
 * out of every `?app=1` address, so each "Open on Riftn" button was one more
 * page Bing listed as blocked. Nobody is reading these copies to press it.
 */
export function withoutAppEscape(html) {
  return html.replace(/(\shref=")([^"]*)"/gi, (whole, attr, href) => {
    const at = href.search(/[?#]/);
    if (at < 0 || href[at] === '#') return whole;
    const [, query, hash] = href.slice(at + 1).match(/^([^#]*)(.*)$/s);
    const parts = query.split(/&amp;|&/);
    const kept = parts.filter((part) => part !== `${APP_ESCAPE_PARAM}=1`);
    if (kept.length === parts.length) return whole;
    return `${attr}${href.slice(0, at)}${kept.length ? `?${kept.join('&amp;')}` : ''}${hash}"`;
  });
}

// Static marketing/app routes that need per-route OG meta (bots only).
// Kept in sync with the STATIC_ROUTES map inside supabase/functions/ssr-seo.
const SSR_STATIC_ROUTES = new Set([
  'feedback',
  'build', 'pricing', 'depin', 'creator', 'editor', 'feedbuilder', 'work',
  'affiliate', 'premium', 'governance', 'leaderboard', 'top-100', 'dao',
  'music', 'radio', 'tv', 'agents',
  'assistant', 'creators', 'jobs',
  // Same reason as 'arcade' below: /app/usernames and /usernames are the same
  // page, and without this the /app twin self-canonicalizes and indexes as a
  // duplicate. Rendered from MARKETING_PAGES, never proxied to the fn.
  'usernames',
  // The NFT market, same arrangement as usernames.
  'nfts',
  // Listed for canonicalizePath, not for the Supabase fn: /app/arcade is a
  // real SPA route and without this it self-canonicalizes, indexing as a
  // duplicate of /arcade. The page itself is rendered from MARKETING_PAGES,
  // which is checked before the fn is ever consulted (same as 'build').
  'arcade',
  // Same again: each of these is one page with a top-level route AND an /app
  // twin, both rendered from MARKETING_PAGES.
  'accounts', 'converter', 'events', 'launchpad', 'stats', 'live-studio',
  'migrate-youtube', 'nftmarket',
  // These three used to be the exception — /app-only pages that named their own
  // `path` in MARKETING_PAGES so the canonical would not point at a URL the
  // router did not have. The router has it now: every /app child answers at the
  // bare path as well, so they canonicalize the same way as everything above
  // and their `path` overrides are gone.
  'stores', 'fractions', 'superpowers', 'glossary', 'christmasjackpot',
  'ads', 'buy',
  // /guides/* is handled entirely at the edge (GUIDE_PAGES + blog manifest),
  // never proxied to the Supabase fn — its STATIC_ROUTES allowlist is stale.
  //
  // 'delete-account' is out for the same reason: the Supabase fn's STATIC_ROUTES
  // never learned it, so proxying there answered 404 to every crawler while
  // browsers saw the real React page. It's in SYSTEM_ROUTES, so dropping it here
  // routes it to the SPA shell (200) instead. App-store and OAuth reviewers do
  // check the account-deletion URL, and a 404 there fails review.
]);

/** Canonical path: strip trailing slashes, and collapse the /app-prefixed
 *  twins of static marketing routes onto the bare variant (/app/tv -> /tv).
 *  Both variants serve identical HTML; without one canonical they index as
 *  duplicates and split ranking signals. Query strings never survive
 *  (dehub.io/?type=new was indexed as a homepage duplicate). */
function canonicalizePath(pathname) {
  const p = pathname.replace(/\/+$/, '') || '/';
  const noApp = p.replace(/^\/app\//, '/');
  const key = noApp.replace(/^\/+|\/+$/g, '').toLowerCase();
  if (SSR_STATIC_ROUTES.has(key)) return noApp;
  // Profile deep paths: /<user>/<anything> served 200 with a self-canonical,
  // letting every registered username mint an unbounded duplicate URL space
  // (fed by dehub.net's catch-all 301). Canonicalize to the profile root.
  const parts = p.replace(/^\/+/, '').split('/');
  if (parts.length > 1) {
    const first = parts[0].toLowerCase().replace('@', '');
    if (couldBeProfileSegment(first, SYSTEM_ROUTES)) {
      return `/${parts[0]}`;
    }
  }
  return p;
}

/**
 * Make `pageUrl` the page's one URL: rel=canonical and og:url set to it (added
 * if missing), and twitter:url too where the page carries one. Every existing
 * copy is dropped first, so a proxied page can never end up declaring two.
 * Written in exactly the shape localizePage and the profile branch match on.
 */
export function setPageUrl(html, pageUrl) {
  const hadTwitterUrl = /<meta\s+(?:name|property)="twitter:url"/i.test(html);
  const out = html
    .replace(/[ \t]*<link\s+rel="canonical"[^>]*>\n?/gi, '')
    .replace(/[ \t]*<meta\s+(?:property|name)="og:url"[^>]*>\n?/gi, '')
    .replace(/[ \t]*<meta\s+(?:name|property)="twitter:url"[^>]*>\n?/gi, '');
  const tags = [
    `<link rel="canonical" href="${pageUrl}">`,
    `<meta property="og:url" content="${pageUrl}">`,
    ...(hadTwitterUrl ? [`<meta name="twitter:url" content="${pageUrl}">`] : []),
  ].join('\n');
  return out.replace('</head>', () => `${tags}\n</head>`);
}

/** Exact <title> strings the deployed Supabase fn emits when an entity
 *  lookup comes back empty. Serving them as 200 minted an indexable thin
 *  page for every random URL; they must be 404s. */
const NOT_FOUND_TITLES = [
  '<title>Post by someone on Riftn</title>',
  '<title>Riftn | Open Source, User Owned & Censorship Resistant Media</title>',
];

/** Resolve an off-chain post slug (/newpost/<n>) to the tokenId every other
 *  surface addresses that post by. The mapping lives behind the API and
 *  survives minting, so a link shared before the mint keeps resolving. */
async function resolveNewPostTokenId(n) {
  try {
    const res = await fetch(`https://api.dehub.io/api/newpost/${encodeURIComponent(n)}`, {
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const id = data?.tokenId ?? data?.result?.tokenId;
    return Number.isFinite(Number(id)) ? String(Number(id)) : null;
  } catch {
    return null;
  }
}

/** An article's readable address, /app/post/<first-ten-words-of-title>. Never
 *  digits only (that is a tokenId) and never a 24-hex stream ObjectId. */
function articleSlugOf(pathname) {
  const m = pathname.match(/^\/(?:app\/)?post\/([a-z0-9][a-z0-9-]{0,120})\/?$/i);
  if (!m || !/[a-z]/i.test(m[1]) || /^[a-f\d]{24}$/i.test(m[1])) return null;
  return m[1].toLowerCase();
}

/** Resolve an article slug to its tokenId through the API that owns it.
 *  Returns the tokenId, null when the API says the slug does not exist, or
 *  undefined when the lookup failed (rate limit, timeout, 5xx). A failed
 *  lookup is not a missing post: answering 404 for it told crawlers that
 *  real articles were gone whenever the API was busy. */
async function resolveArticleSlugTokenId(slug, timeoutMs = 6000) {
  try {
    const res = await fetch(`https://api.dehub.io/api/article/${encodeURIComponent(slug)}`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status === 429 || res.status >= 500) return undefined;
    if (res.status === 404 || res.status === 410) return null;
    if (!res.ok) return undefined;
    const data = await res.json();
    if (data === null || data?.result === null && data.tokenId == null) return null;
    const id = data?.tokenId ?? data?.result?.tokenId;
    // An empty or malformed success cannot establish permanent removal.
    return /^[1-9]\d{0,14}$/.test(String(id)) ? String(id) : undefined;
  } catch {
    return undefined;
  }
}

/** riftn.com/<handle>/<title> to the post's canonical slug, or null when the
 *  API does not know it (or could not answer: the request then falls through). */
async function resolveHandlePostLink(handle, slug, timeoutMs = 5000) {
  try {
    const res = await fetch(`${DEHUB_API}/article/${encodeURIComponent(handle)}/${encodeURIComponent(slug)}`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data?.articleSlug === 'string' && /^[a-z0-9][a-z0-9-]{0,140}$/.test(data.articleSlug) ? data.articleSlug : null;
  } catch {
    return null;
  }
}

/** Riftn Books for crawlers: the shelf, a book (cover card, description,
 *  chapter list) or a chapter's free opening, never a paid chapter's text. */
async function booksEntityHtml(cleanPath, bookMatch) {
  const get = async (path) => {
    try {
      const res = await fetch(`${DEHUB_API}/books${path}`, { signal: AbortSignal.timeout(5000) });
      if (res.status === 404) return null;
      if (!res.ok) return undefined;
      const data = await res.json();
      return data && typeof data === 'object' && 'result' in data ? data.result : data;
    } catch { return undefined; }
  };
  const byline = (b) => b.byline || b.author?.displayName || (b.author?.username ? '@' + b.author.username : 'Riftn');
  if (!bookMatch) {
    const home = await get('/home');
    const items = [...(home?.top || []), ...(home?.classics || []), ...(home?.fresh || [])].filter((b, i, a) => a.findIndex((x) => x.slug === b.slug) === i).slice(0, 40);
    const list = items.map((b) => `<li><a href="${APP_URL}/book/${escHtml(b.slug)}">${escHtml(b.title)}</a> by ${escHtml(byline(b))}</li>`).join('\n');
    return { status: 200, body: entityHtml({
      canonicalUrl: `${APP_URL}/books`,
      title: 'Riftn Books: read and publish books and serials | Riftn',
      description: 'Read books and serials chapter by chapter, free classics included. Highlight, ask @assistant with no spoilers, read in your language, and publish your own book.',
      image: items[0] ? `${DEHUB_API}/books/cover/${encodeURIComponent(items[0].slug)}.png?card=1` : `${APP_URL}/og/riftn-share.png`,
      heading: 'Riftn Books',
      jsonLd: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Riftn Books', url: `${APP_URL}/books`, mainEntity: { '@type': 'ItemList', itemListElement: items.slice(0, 20).map((b, i) => ({ '@type': 'ListItem', position: i + 1, url: `${APP_URL}/book/${b.slug}`, name: b.title })) } },
      bodyHtml: `<p>Read books and serials on Riftn, chapter by chapter. Free classics, new chapters from writers you follow, and your place saved on every device.</p>\n<h2>Books</h2>\n<ul>${list}</ul>`,
    }) };
  }
  const [, slug, noRaw] = bookMatch;
  if (noRaw) {
    const read = await get(`/b/${encodeURIComponent(slug)}/c/${Number(noRaw)}`);
    if (read === undefined) return null;
    if (read === null || !read.book) return { status: 404, body: entityHtml({ canonicalUrl: `${APP_URL}/books`, title: 'Book not found | Riftn Books', description: 'This chapter is not on Riftn.', image: `${APP_URL}/og/riftn-share.png`, heading: 'Not found', bodyHtml: '<p>This chapter is not on Riftn.</p>', noindex: true }) };
    const b = read.book; const c = read.chapter;
    const paras = String(c.body || '').split(/\n{2,}/).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const preview = [];
    let len = 0;
    for (const x of paras) { if (preview.length >= 2 || len > 700) break; preview.push(x.length > 700 ? x.slice(0, 700) + '…' : x); len += x.length; }
    const url = `${APP_URL}/book/${slug}/${c.no}`;
    return { status: 200, body: entityHtml({
      canonicalUrl: url,
      title: `${c.title} · ${b.title} | Riftn Books`,
      description: preview[0] || b.description || `Read ${b.title} on Riftn.`,
      image: `${DEHUB_API}/books/cover/${encodeURIComponent(slug)}.png?card=1&ch=${c.no}`,
      heading: `${b.title}: ${c.title}`,
      ogType: 'article',
      breadcrumb: `<a href="${APP_URL}">Riftn</a> › <a href="${APP_URL}/books">Books</a> › <a href="${APP_URL}/book/${escHtml(slug)}">${escHtml(b.title)}</a>`,
      jsonLd: { '@context': 'https://schema.org', '@type': 'Chapter', name: c.title, position: c.no, url, isPartOf: { '@type': 'Book', name: b.title, url: `${APP_URL}/book/${slug}`, author: { '@type': 'Person', name: byline(b) } } },
      bodyHtml: `${preview.map((x) => `<p>${escHtml(x)}</p>`).join('\n')}\n<p><a href="${url}">Keep reading ${escHtml(b.title)} on Riftn</a></p>`,
    }) };
  }
  const d = await get(`/b/${encodeURIComponent(slug)}`);
  if (d === undefined) return null;
  if (d === null || !d.book) return { status: 404, body: entityHtml({ canonicalUrl: `${APP_URL}/books`, title: 'Book not found | Riftn Books', description: 'This book is not on Riftn.', image: `${APP_URL}/og/riftn-share.png`, heading: 'Not found', bodyHtml: '<p>This book is not on Riftn.</p>', noindex: true }) };
  const b = d.book;
  const url = `${APP_URL}/book/${slug}`;
  const chapters = (d.chapters || []).filter((c) => c.access !== 'scheduled').slice(0, 200).map((c) => `<li><a href="${url}/${c.no}">${escHtml(c.title)}</a></li>`).join('\n');
  return { status: 200, body: entityHtml({
    canonicalUrl: url,
    title: `${b.title} by ${byline(b)} | Riftn Books`,
    description: b.description || `Read ${b.title} by ${byline(b)} on Riftn, chapter by chapter.`,
    image: `${DEHUB_API}/books/cover/${encodeURIComponent(slug)}.png?card=1`,
    heading: b.title,
    ogType: 'book',
    breadcrumb: `<a href="${APP_URL}">Riftn</a> › <a href="${APP_URL}/books">Books</a>`,
    jsonLd: { '@context': 'https://schema.org', '@type': 'Book', name: b.title, url, author: { '@type': 'Person', name: byline(b) }, inLanguage: b.language || 'en', genre: b.genres || [], description: b.description || undefined, image: `${DEHUB_API}/books/cover/${encodeURIComponent(slug)}.png`, isAccessibleForFree: b.mode === 'free' || !!b.classic },
    bodyHtml: `<p>By ${escHtml(byline(b))}</p>\n${b.description ? `<p>${escHtml(b.description)}</p>\n` : ''}<h2>Chapters</h2>\n<ol>${chapters}</ol>`,
  }) };
}

/** The sitemap spec's own cap, and the page size the API is asked for. */
const PROFILE_SITEMAP_PAGE_SIZE = 50000;

/**
 * One page of the profile list, or null.
 *
 * The API decides who is in it — accounts with at least one post a signed-out
 * visitor can see. That threshold lives there rather than here because it is an
 * indexation policy, not a rendering detail: submitting a few thousand empty
 * profile pages is a thin-content signal Google applies to the whole site.
 *
 * The generous timeout is deliberate. This runs at most twice an hour per
 * colo (the responses carry s-maxage=3600) and the first uncached call behind
 * it aggregates every published post; giving up early would mean publishing the
 * fifty-URL fallback for an hour to save a few seconds nobody is waiting on.
 */
async function dehubProfileSitemap(page, limit) {
  try {
    const res = await fetch(
      `https://api.dehub.io/api/sitemap/profiles?page=${page}&limit=${limit}`,
      { signal: AbortSignal.timeout(20000) },
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !Array.isArray(data.profiles)) return null;
    return data;
  } catch {
    return null;
  }
}

function profileListed(key, row, routes = PROFILE_SITEMAP_SKIP) {
  // A stale row still resolves to 404. A refreshed account is eligible again.
  return couldBeProfileSegment(key, routes) && !(key === 'bravemercury_6eb0' && row.lastmod === '2026-11-05');
}

/**
 * A page of profile rows as sitemap XML.
 *
 * Exported for its tests: the two filters below are the difference between a
 * sitemap of real pages and a sitemap of 404s, and neither is visible in a
 * response anyone reads.
 *
 *  - `couldBeProfileSegment` is the same test the SSR path uses to decide a URL
 *    IS a profile. A handful of accounts pre-date the reserved-name list and
 *    hold names like `admin` and `explore`; `dehub.io/<that>` serves the route,
 *    not the person, so submitting it asks Google to index a page that will
 *    never exist. It also drops anything with a dot, which is the same rule
 *    that keeps `/favicon.ico` from being read as a username.
 *  - Case-insensitive de-duplication, because the router matches
 *    case-insensitively: `/Alice` and `/alice` are one page, and submitting
 *    both is a self-inflicted duplicate.
 *
 * `changefreq` is weekly rather than the old daily. Fifty hand-picked accounts
 * could honestly claim daily; several thousand cannot, and a sitemap whose
 * hints are contradicted by every recrawl is one whose hints get ignored.
 */
export function profileSitemapXml(profiles, systemRoutes) {
  const seen = new Set();
  const urls = [];
  for (const p of profiles || []) {
    const username = typeof p?.username === 'string' ? p.username.trim().replace(/^@+/, '') : '';
    if (!username) continue;
    const key = username.toLowerCase();
    if (seen.has(key) || !profileListed(key, p, systemRoutes)) continue;
    seen.add(key);
    // Anything not an exact YYYY-MM-DD is dropped rather than passed through:
    // a malformed lastmod invalidates the whole file for some parsers, and the
    // date is the least important thing in the entry.
    const lastmod = /^\d{4}-\d{2}-\d{2}$/.test(p?.lastmod ?? '') ? `<lastmod>${p.lastmod}</lastmod>` : '';
    // The avatar, when the API row carries one. Today's rows are a username
    // and a date, so this stays empty until the endpoint adds it — nothing is
    // fetched per profile to find one.
    const avatar = [p?.avatarUrl, p?.avatarImageUrl, p?.avatar].find((u) => typeof u === 'string' && u.trim());
    const image = avatar
      ? transformedImageUrl(/^https?:\/\//i.test(avatar.trim()) ? avatar.trim() : `${CDN_ORIGIN}/${avatar.trim().replace(/^\/+/, '')}`)
      : '';
    const img = image ? `<image:image><image:loc>${xmlText(image)}</image:loc></image:image>` : '';
    urls.push(
      `  <url><loc>${APP_URL}/${encodeURIComponent(username)}</loc>${lastmod}<changefreq>weekly</changefreq><priority>0.5</priority>${img}</url>`,
    );
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.join('\n')}\n</urlset>`;
}

/** Post ids are sequential, so a sitemap page is an id range. */
const POST_SITEMAP_CHUNK_SIZE = 50000;
/** Rows per /api/sitemap/posts page (its cap is 5,000). */
const POST_SITEMAP_FEED_PAGE_SIZE = 5000;
const POST_SITEMAP_RETRIES = 4;
const POST_SITEMAP_MAX_WAIT_SECONDS = 30;
/** Start waiting with this many requests still in the budget: waiting out the
 *  tail of a window costs seconds, being throttled costs a whole one. */
const POST_SITEMAP_RATE_HEADROOM = 1;
/** Bounds both the run and the worker's subrequest count if the feed never
 *  says "no more". 200 pages is 20,000 posts against today's 3,299. */
const POST_SITEMAP_MAX_FEED_PAGES = 200;
/**
 * The quality bar a post clears to be offered to Google.
 *
 * Measured against 1,200 live posts on 2026-09-16: 44% carry fewer than 15
 * characters of letters and digits across their title and body, 10% carry none
 * at all, and 81% have no comments. Google had already reached its own verdict
 * on that corpus — 4,441 post URLs sat in "Crawled - currently not indexed" and
 * another 851 in "Discovered", i.e. it fetched them, read a caption and a view
 * count, and declined. Submitting the whole set costs crawl budget on pages
 * that will not be indexed and puts a site-wide thin-content signal on the ones
 * that would be.
 *
 * The first bar was 40 characters, roughly a sentence. It let 3,253 posts
 * through, they earned 19 clicks in the eight weeks to 2026-12-27, and Google
 * dropped most of them that Christmas along with some of our best pages. So:
 * 200 characters of real text (a short paragraph) in the title or body, or a
 * real conversation on the page. Comments count because the crawler HTML
 * carries them — they are the page's substance when the caption is not.
 *
 * A post under the bar opens, links and shares as before. It is left out of
 * the sitemap and its page says noindex, by this one rule.
 */
const POST_SEARCH_MIN_TEXT = 200;
const POST_SEARCH_MIN_COMMENTS = 3;

export function postHasSubstance(post) {
  // /api/sitemap/posts sends the count, not the text.
  const text = Number.isFinite(post.textLength)
    ? post.textLength
    : `${post.name || ''} ${post.description || ''} ${post.articleBody || ''}`.replace(/[^\p{L}\p{N}]/gu, '').length;
  return text >= POST_SEARCH_MIN_TEXT || Number(post.commentCount) >= POST_SEARCH_MIN_COMMENTS;
}

export function postQualifiesForSitemap(post) {
  if (!publicThreadAllowed(post)) return false;
  // A subscriber-gated post renders a paywall to a signed-out crawler, so the
  // page Google would index is not the page the URL promises.
  if (post.gated === true) return false;
  if (Array.isArray(post.plansDetails) && post.plansDetails.length) return false;
  // Deliberately no `status` test. The feed's own `status=minted` parameter is
  // silently ignored — 308 of 1,200 rows came back `signed`, i.e. posted
  // off-chain, which minting being optional makes routine — and all eight
  // sampled `signed` posts answer 200 at /app/post/<tokenId>. Rejecting them
  // would drop a quarter of the corpus for a distinction the page does not
  // make.
  return postHasSubstance(post);
}

/**
 * Qualifying posts as sitemap XML.
 *
 * Exported for its tests: the filter above is the whole point of the file and
 * it is invisible in any single response.
 */
export function postSitemapXml(posts, { byNumber = false } = {}) {
  const seen = new Set();
  const rows = [];
  for (const post of posts || []) {
    const id = Number(post && post.tokenId);
    if (!Number.isFinite(id) || seen.has(id)) continue;
    if (!postQualifiesForSitemap(post)) continue;
    seen.add(id);
    // The readable link, where the post has one: /app/post/<id> moves there
    // with a 301, and a sitemap of redirects is read as "page with redirect"
    // rather than indexed.
    const slug = typeof post.slug === 'string' && /^[a-z0-9-]+$/.test(post.slug) ? readableSlug(post.slug) : '';
    rows.push({ id, slug, createdAt: post.createdAt, image: postSitemapImage(post), video: byNumber ? null : postSitemapVideo(post) });
  }
  rows.sort((a, b) => a.id - b.id);
  const urls = rows.map(({ id, slug, createdAt, image, video }) => {
    // Anything not an ISO date is dropped rather than passed through: a
    // malformed lastmod invalidates the whole file for some parsers.
    const day = /^\d{4}-\d{2}-\d{2}/.test(String(createdAt || '')) ? String(createdAt).slice(0, 10) : '';
    const lastmod = day ? `<lastmod>${day}</lastmod>` : '';
    const img = image ? `<image:image><image:loc>${xmlText(image)}</image:loc></image:image>` : '';
    // A video entry needs a thumbnail, so a video with no picture gets none.
    const vid = video && image
      ? `<video:video><video:thumbnail_loc>${xmlText(image)}</video:thumbnail_loc><video:title>${xmlText(video.title)}</video:title><video:description>${xmlText(video.title)}</video:description><video:content_loc>${xmlText(video.url)}</video:content_loc>${video.duration ? `<video:duration>${video.duration}</video:duration>` : ''}${/^\d{4}-\d{2}-\d{2}T/.test(String(createdAt || '')) ? `<video:publication_date>${xmlText(String(createdAt))}</video:publication_date>` : ''}</video:video>`
      : '';
    return `  <url><loc>${APP_URL}/app/post/${byNumber ? id : slug || id}</loc>${lastmod}<changefreq>weekly</changefreq><priority>0.6</priority>${img}${vid}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">\n${urls.join('\n')}\n</urlset>`;
}

/**
 * The video part of a sitemap row: the file the post page plays, its title
 * and its length. Search Console counted 0 videos in the sitemap while 1,687
 * sat unindexed, so the sitemap now says which posts are videos. Null for
 * anything else, and for rows from before the API sent `video`.
 */
function postSitemapVideo(post) {
  const v = post && post.video;
  const raw = v && typeof v.url === 'string' ? v.url.trim() : '';
  // XML has no way to carry control characters, escaped or not.
  const title = String((v && v.title) || '').replace(/[\u0000-\u001f\u007f\ufffe\uffff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
  if (!raw || !title) return null;
  const url = watchFileUrl(raw);
  const seconds = Math.round(Number(v.duration));
  // The format's own bounds: 1 second to 8 hours.
  return { url, title, duration: seconds >= 1 && seconds <= 28800 ? seconds : 0 };
}

/**
 * The picture a post's page shows, served the way its share card serves it.
 * The feed row already carries the path, so this costs nothing. The legacy
 * nfts/images/ prefix is moved and a CDN copy goes through the same transform
 * the og:image does (see repairProxiedImages) — a real image/jpeg rather than
 * the octet-stream some originals answer with. Text posts have none.
 */
function postSitemapImage(post) {
  const raw = [post && post.imageUrl, ...(post && Array.isArray(post.imageUrls) ? post.imageUrls : [])]
    .find((u) => typeof u === 'string' && u.trim());
  if (!raw) return '';
  const url = /^https?:\/\//i.test(raw.trim()) ? raw.trim() : `${CDN_ORIGIN}/${raw.trim().replace(/^\/+/, '')}`;
  return transformedImageUrl(servedImagePaths(url));
}

const postSitemapSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Seconds to wait before the next feed request, read from the response's own
 * budget. api.dehub.io answers with `X-RateLimit-{Limit,Remaining,Reset}-
 * {short,medium,long}` and enforces all three; whichever is closest to empty
 * decides. A full enumeration is ~33 requests against a 20-per-10s bucket, so
 * it does not fit in one window and a naive run is throttled partway through.
 */
function postSitemapRateWait(headers) {
  let wait = 0;
  for (const bucket of ['short', 'medium', 'long']) {
    const remaining = Number(headers.get(`x-ratelimit-remaining-${bucket}`));
    const reset = Number(headers.get(`x-ratelimit-reset-${bucket}`));
    if (!Number.isFinite(remaining) || !Number.isFinite(reset)) continue;
    if (remaining > POST_SITEMAP_RATE_HEADROOM) continue;
    wait = Math.max(wait, Math.min(reset, POST_SITEMAP_MAX_WAIT_SECONDS));
  }
  return wait;
}

/** One page of the feed, retried through transient failures. Null once the
 *  retries are spent — which the caller must treat as an incomplete run, not
 *  as the end of the data. */
async function fetchSitemapFeedPage(page, minId, maxId) {
  for (let attempt = 0; attempt < POST_SITEMAP_RETRIES; attempt++) {
    try {
      // The sitemap list, not the feed: signed-out reads of the feed stop a
      // few pages in (riftn-backend common/util/signed-out-wall.ts), and this
      // list only carries ids, dates, a picture and the quality counts.
      const res = await fetch(
        `https://api.dehub.io/api/sitemap/posts?minId=${minId}&maxId=${maxId}`
          + `&page=${page}&limit=${POST_SITEMAP_FEED_PAGE_SIZE}`,
        { signal: AbortSignal.timeout(15000) },
      );
      if (!res.ok) {
        // A 429 or a 502 is "ask again", not "there are no more posts".
        const retryAfter = Number(res.headers.get('retry-after'));
        const wait = Math.max(
          postSitemapRateWait(res.headers),
          Number.isFinite(retryAfter) ? Math.min(retryAfter, POST_SITEMAP_MAX_WAIT_SECONDS) : 0,
          2 ** attempt,
        );
        await postSitemapSleep(wait * 1000);
        continue;
      }
      const json = await res.json();
      const wait = postSitemapRateWait(res.headers);
      if (wait > 0) await postSitemapSleep(wait * 1000);
      return json;
    } catch {
      await postSitemapSleep(1000 * 2 ** attempt);
    }
  }
  return null;
}

/**
 * Whether the sitemap index lists posts page `raw` — true, false, or null when
 * the newest post id could not be read.
 *
 * Counted the way the sitemap-index function counts: one page per
 * POST_SITEMAP_CHUNK_SIZE ids up to the newest minted post, never fewer than
 * one. Page 1 always exists and costs nothing; any other number costs one
 * single-row feed read instead of a full walk. `01` or `0` is not a page.
 */
async function postSitemapPageListed(raw) {
  if (!/^[1-9]\d{0,5}$/.test(String(raw))) return false;
  const page = Number(raw);
  if (page === 1) return true;
  try {
    const res = await fetch(
      'https://api.dehub.io/api/feed?limit=1&page=1&sortBy=createdAt&sortOrder=desc&status=minted',
      { signal: AbortSignal.timeout(5000) },
    );
    if (!res.ok) return null;
    const json = await res.json();
    const maxId = Number(json && Array.isArray(json.result) && json.result[0] && json.result[0].tokenId);
    if (!Number.isFinite(maxId)) return null;
    return page <= Math.max(1, Math.ceil(maxId / POST_SITEMAP_CHUNK_SIZE));
  } catch {
    return null;
  }
}

/** The answer for a posts page the index does not list, or null to build it.
 *  An uncountable index is a 503 (retry), never a walk. */
async function unlistedPostSitemapResponse(raw) {
  const listed = await postSitemapPageListed(raw);
  if (listed === true) return null;
  if (listed === null) {
    return new Response('sitemap temporarily unavailable', { status: 503, headers: { 'Retry-After': '600' } });
  }
  return new Response('Not Found', {
    status: 404,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}

/**
 * Every minted post in this sitemap page's id range, or null if the feed
 * failed partway.
 *
 * Null matters as much as the rows do: a feed that errors mid-walk says
 * nothing about the posts it did not return, so the caller keeps its cached
 * copy or falls back to the Supabase function rather than publishing a file
 * cut short by an outage. Running out of walk budget is different — see the
 * end of the loop.
 *
 * Built here rather than left in that function for the usual reason: the
 * sitemap-* functions only move on a manual `supabase functions deploy` that
 * nobody runs, so a filter added there would never reach production. Bounties
 * and profiles came across for the same reason; this was the last one left.
 */
async function dehubPostSitemap(page) {
  const minId = (page - 1) * POST_SITEMAP_CHUNK_SIZE + 1;
  const maxId = page * POST_SITEMAP_CHUNK_SIZE;
  const posts = [];
  const seen = new Set();
  for (let feedPage = 1; feedPage <= POST_SITEMAP_MAX_FEED_PAGES; feedPage++) {
    const json = await fetchSitemapFeedPage(feedPage, minId, maxId);
    if (!json) return null;
    const rows = Array.isArray(json.result) ? json.result : [];
    if (rows.length === 0) return posts;
    let smallest = Infinity;
    for (const row of rows) {
      const id = Number(row && row.tokenId);
      if (!Number.isFinite(id)) continue;
      smallest = Math.min(smallest, id);
      if (id < minId || id > maxId || seen.has(id)) continue;
      seen.add(id);
      posts.push(row);
    }
    // Feed is newest-first, so once the smallest id on a page is below the
    // range no later page can add one inside it.
    if (smallest < minId) return posts;
    if (!(json.pagination && json.pagination.hasMore)) return posts;
  }
  // Out of walk budget with the feed still going: the newest posts in the
  // range, filtered. Returning null here used to hand the page to the
  // Supabase fallback, which lists every minted post unfiltered — thousands of
  // URLs Google has already declined — the moment the corpus outgrew the cap.
  // The older tail stays reachable through profiles; it is simply not
  // recommended, which is all a sitemap omission means.
  console.warn(`[Edge] post sitemap ${page}: walk cap of ${POST_SITEMAP_MAX_FEED_PAGES} feed pages reached, publishing the newest ${posts.length}`);
  return posts;
}

/**
 * Correct the profile entries in a sitemap index built by the Supabase
 * function: give chunk 1 the real newest-profile date, and add the chunks the
 * function does not know exist.
 *
 * Exported for its tests, and every step is guarded — a null `meta`, a changed
 * upstream shape or a missing closing tag all leave the index exactly as it
 * arrived. Publishing a broken index costs every sitemap on the site; missing
 * chunk 2 costs the profiles above 50,000.
 */
export function patchProfileChunks(indexXml, meta) {
  if (!indexXml || !meta || !indexXml.includes('</sitemapindex>')) return indexXml;

  let out = indexXml;

  if (/^\d{4}-\d{2}-\d{2}$/.test(meta.lastmod ?? '')) {
    out = out.replace(
      /<sitemap><loc>[^<]*\/sitemap-profiles-1\.xml<\/loc>(?:<lastmod>[^<]*<\/lastmod>)?<\/sitemap>/,
      `<sitemap><loc>${APP_URL}/sitemap-profiles-1.xml</loc><lastmod>${meta.lastmod}</lastmod></sitemap>`,
    );
  }

  const total = Number(meta.total);
  if (!Number.isFinite(total) || total <= 0) return out;
  const chunks = Math.ceil(total / PROFILE_SITEMAP_PAGE_SIZE);
  for (let i = 2; i <= chunks; i++) {
    if (out.includes(`/sitemap-profiles-${i}.xml`)) continue;
    out = out.replace(
      '</sitemapindex>',
      `  <sitemap><loc>${APP_URL}/sitemap-profiles-${i}.xml</loc></sitemap>\n</sitemapindex>`,
    );
  }
  return out;
}

function shouldServeSSR(pathname) {
  // Feed section pages (/explore, /videos, /shorts) + their /app twins — bot
  // HTML built at the edge. Must be checked before the profile fall-through so
  // /shorts and /videos aren't mistaken for @shorts / @videos profiles.
  const sec = pathname.replace(/^\/app\//, '/').replace(/^\/+|\/+$/g, '').toLowerCase();
  if (Object.hasOwn(SECTION_PAGES, sec)) return true;
  // Edge-rendered marketing pages (/connect, /pricing, /communities, …)
  if (Object.hasOwn(MARKETING_PAGES, sec)) return true;
  // Always SSR for post pages
  if (pathname.includes('/post/')) return true;
  // Always SSR for community pages
  if (pathname.includes('/communities/')) return true;
  // Stores, shop items and events — rendered at the edge below. Without these
  // a shared listing unfurled as the SPA shell, i.e. as the homepage.
  // The /app prefix is optional throughout: every one of these pages answers at
  // the bare path too, and a share link written the short way must get the same
  // card as the long one rather than the SPA shell.
  if (/^\/(?:app\/)?stores\/[^/]+/.test(pathname)) return true;
  // Books: shelf, book and chapter pages. Chapters show the free opening only.
  if (/^\/(app\/)?books\/?$/.test(pathname)) return true;
  if (/^\/(app\/)?book\/[a-z0-9-]{1,80}(\/\d{1,4})?\/?$/.test(pathname)) return true;
  // My Files: the drive page and its share links (/f/<slug>). A share link
  // never says what it holds at the edge; it unfurls as a generic card under
  // a noindex, and the page itself decides what a signed-in reader sees.
  if (/^\/app\/files\/?$/.test(pathname)) return true;
  if (/^\/f\/[A-Za-z0-9_-]{6,32}\/?$/.test(pathname)) return true;
  if (/^\/(?:app\/)?events\/\d+/.test(pathname)) return true;
  // A company's jobs, and one job. `careers` is a reserved ROUTE_SEGMENT.
  if (/^\/(?:app\/)?careers\/[^/]+(?:\/[^/]+)?\/?$/.test(pathname)) return true;
  // An invite to someone's list, rendered from the API below.
  if (/^\/(?:app\/)?lists\/join\/[A-Za-z0-9]{12}\/?$/.test(pathname)) return true;
  // A co-stream invite link, rendered from PostgREST below.
  if (/^\/app\/live\/join\/[0-9a-fA-F-]{36}\/?$/.test(pathname)) return true;
  // A single governance proposal, rendered from PostgREST below.
  if (/^\/(?:app\/)?governance\/(?:\d{1,9}|[0-9a-fA-F-]{8,})\/?$/.test(pathname)) return true;
  // A shared Creator Flow, /creator/flow/<id>. `creator` is a reserved
  // ROUTE_SEGMENT, so without this rule the share link unfurls as the SPA
  // shell — the flow renderer below would never run.
  if (/^\/creator\/flow\/[a-z0-9]{6,32}\/?$/.test(pathname)) return true;
  // One Creator gallery picture, /creator/gallery/<uuid>.
  if (/^\/creator\/gallery\/[0-9a-fA-F-]{36}\/?$/.test(pathname)) return true;
  // One creator pack and one community DEX pool. Same story: `packs` and
  // `dex` are reserved ROUTE_SEGMENTs, so both renderers below sat unreached
  // and crawlers got the noindexed SPA shell.
  if (/^\/(?:app\/)?packs\/[a-z0-9][a-z0-9_-]{2,47}\/?$/i.test(pathname)) return true;
  if (/^\/dex\/(?:base|ethereum|robinhood|solana)\/(?:0x[0-9a-fA-F]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})\/?$/.test(pathname)) return true;
  // One film or series. The renderer for these has existed since /cinema
  // shipped and had never run once: `cinema` is a reserved ROUTE_SEGMENT, so
  // the profile fall-through rejected the path and the SPA shell went out
  // before the branch was reached.
  //
  // The id is not always digits. It is whatever the JustWatch partner API
  // hands back for a title, which for a good part of the catalogue is a node
  // id like `tm12345` — so a `\d+` gate dropped those links to the SPA shell
  // and the share button produced a blank unfurl for them. `movie` and `show`
  // are the object-type names the client passes around internally; they reach
  // this route from older links, and the renderer canonicalizes them onto
  // /cinema like every other title path, so there is no reason to card one
  // spelling and not the other.
  if (/^\/cinema\/(?:film|series|movie|show)\/[A-Za-z0-9_-]{1,64}\/?$/.test(pathname)) return true;
  // Sub-paths that fall back to their section's card below.
  if (/^\/(?:app\/)?launchpad\/[^/]+\/?$/.test(pathname)) return true;
  if (/^\/(?:app\/)?arcade\/kings-gambit\/online\/?$/.test(pathname)) return true;
  // /app/video/<tokenId> is a post — SinglePostPage renders it, and
  // parseDehubLink reads it as one — so it needs the post treatment. It is
  // normalised onto /app/post/<tokenId> before the proxy.
  if (/^\/(?:app\/)?video\/\d+\/?$/.test(pathname)) return true;
  // Stage invite links, both shapes. Needed here and not only at the renderer
  // below: `stage` and `stages` are both reserved ROUTE_SEGMENTS, so the
  // profile fall-through at the foot of this function rejects them, and the
  // `!shouldServeSSR` branch then returns the SPA shell with noindex before
  // the stage renderer is ever reached — which is why every stage link
  // unfurled as the generic homepage card.
  // Tolerant of a trailing slash: this function receives the RAW pathname
  // (the renderer below matches cleanPath), so a $-anchor alone made
  // /stages/1/ fall back to the homepage card while /stages/1 rendered.
  if (/^\/stage\/[0-9a-fA-F-]{16,}\/?$/.test(pathname)) return true;
  if (/^\/stages\/\d+\/?$/.test(pathname)) return true;
  // A posted live clip. `clip` is a reserved ROUTE_SEGMENT, so without this
  // the profile fall-through rejects it and the SPA shell goes out instead.
  if (LIVE_CLIP_PATH.test(pathname)) return true;
  // A moment link: `moment` is a reserved segment, so it needs its own yes here.
  if (MOMENT_PATH.test(pathname)) return true;
  // A filter's link, the same reason.
  if (FILTER_PATH.test(pathname)) return true;
  // A video's duets list: its own title and card, not the post page's.
  if (DUETS_PATH.test(pathname)) return true;
  // Same for its reactions list.
  if (REACTIONS_PATH.test(pathname)) return true;
  // Bounties, /bounty/<job_number>. Needed here for exactly the reason stages
  // were: `bounty` is a reserved ROUTE_SEGMENT, so the profile fall-through at
  // the foot of this function rejects it and the SPA shell would go out under
  // a noindex long before the renderer below is reached.
  if (/^\/bounty\/\d+\/?$/.test(pathname)) return true;
  // One mini app, /apps/<slug>. `apps` is reserved too, and /apps/dev is a
  // static card of its own, handled above.
  if (/^\/apps\/(?!dev\/?$)[a-z0-9][a-z0-9-]{1,39}\/?$/.test(pathname)) return true;
  // A shared Builder app. `builder` is a MARKETING key, so the bare segment
  // passes above and the preview path under it did not.
  if (BUILDER_PREVIEW_ID.test(pathname)) return true;
  // Off-chain post slugs (/newpost/<n>) and the short post shapes (/posts/<n>,
  // /posts/<n>/b, /posts/<n>/b/<commentId>). Same trap a third time: `newpost`
  // and `posts` are both reserved ROUTE_SEGMENTS, so the profile fall-through
  // rejected them and the SPA shell went out under a noindex before any
  // renderer was reached. This one was the widest of the three — minting is
  // optional, so a post that never mints is only ever shared as /newpost/<n>,
  // from web and from the app alike.
  if (/^\/(?:app\/)?newpost\/\d+\/?$/.test(pathname)) return true;
  if (/^\/posts\/\d+(?:\/b(?:\/[^/]+)?)?\/?$/.test(pathname)) return true;
  // Always SSR for affiliate referral landings (/r/{code})
  if (/^\/r\/[A-Za-z0-9]+/.test(pathname)) return true;
  // Always SSR for the blog: index + posts at both URL schemes
  // (/guides/<slug> is canonical; /docs/blog/<slug> is the legacy twin),
  // the reserved legacy /blog space (redirected), and the docs section
  // (edge-rendered for bots from docs-content JSON).
  const cleanBlog = pathname.replace(/\/+$/, '');
  if (cleanBlog === '/docs/blog' || /^\/(?:guides|docs\/blog)\//.test(cleanBlog)) return true;
  if (cleanBlog === '/blog' || /^\/blog\//.test(cleanBlog)) return true;
  if (cleanBlog === '/docs' || /^\/docs\//.test(cleanBlog)) return true;
  // Always SSR for root
  if (pathname === '/') return true;
  // Static marketing routes with per-route OG meta.
  // Accept both `/slug` and `/app/slug` — many product pages live under /app.
  const trimmed = pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  const trimmedNoApp = trimmed.replace(/^app\//, '');
  if (SSR_STATIC_ROUTES.has(trimmed) || SSR_STATIC_ROUTES.has(trimmedNoApp)) return true;
  // Always SSR for profile pages (top-level non-system routes), including a
  // verified `.eth` handle — see isEnsHandle.
  if (couldBeProfileSegment(firstSegmentOf(pathname), SYSTEM_ROUTES)) return true;
  return false;
}


// ==========================================================================
// Live visitor stats — /api/stats
// ==========================================================================
// Backs the /stats page. Numbers come from Cloudflare's own GraphQL Analytics
// API for this zone, which counts requests at the edge — before they ever
// reach the SPA. That matters for honesty: this is not a client-side counter
// the page could inflate, and it is not a number anyone here typed. It is the
// same aggregation the Cloudflare dashboard renders.
//
// The three queries below are echoed verbatim in the `provenance` block of
// every response, and /api/stats/raw returns Cloudflare's untouched reply. The
// query we publish is therefore, by construction, the query we ran — see the
// "Where this comes from" panel on /stats.
//
// Requires one secret:  wrangler secret put CF_ANALYTICS_TOKEN
// (a Cloudflare API token with Zone → Analytics → Read on dehub.io).
// Without it the endpoint answers 501 and the page renders an honest
// "not configured" state rather than inventing numbers.
const STATS_ZONE_TAG = 'bedbbcab93853fe4a11f9d004370c130'; // dehub.io
const STATS_GRAPHQL_ENDPOINT = 'https://api.cloudflare.com/client/v4/graphql';
// One response serves every range the page offers (24h / 3d / 7d / 30d / all):
// it carries the widest window of each resolution and the page slices it. That
// keeps range switching instant and costs the Analytics API one read per minute
// no matter how many people are looking or which range they pick.
//
// The two ceilings below are Cloudflare's, not ours, and were measured against
// this zone rather than assumed:
//   * hourly buckets refuse any window wider than 3 days ("cannot request a
//     time range wider than 3d"), so 72 buckets is the hard maximum and "all
//     time" can never be hourly;
//   * daily buckets accept a request up to a year wide (the API rejects
//     anything over 52w1d1h) and simply return what they still retain — so
//     asking wide IS the all-time query. 360 days sits comfortably under that
//     ceiling, and since the span is measured to the hour, asking for a round
//     365 would trip it.
const STATS_ALLTIME_LOOKBACK_DAYS = 360;
const STATS_HOURLY_HOURS = 72;
const STATS_BREAKDOWN_DAYS = 30;
// Per-day country/browser maps run ~77 and ~19 entries; trimming to these keeps
// the whole month's breakdown near 17KB instead of 55KB, and nothing below the
// cut would ever be rendered anyway.
const STATS_COUNTRIES_PER_DAY = 20;
const STATS_BROWSERS_PER_DAY = 10;
// Cloudflare's analytics pipeline updates in ~minutes, so a 60s edge cache
// costs no freshness worth having and keeps a traffic spike on /stats from
// turning into a matching spike of Analytics API calls.
const STATS_CACHE_SECONDS = 60;

const STATS_QUERY_DAILY = `query DeHubDailyVisitors($zoneTag: String!, $since: Date!, $until: Date!) {
  viewer {
    zones(filter: { zoneTag: $zoneTag }) {
      httpRequests1dGroups(limit: 400, filter: { date_geq: $since, date_leq: $until }, orderBy: [date_ASC]) {
        dimensions { date }
        sum { pageViews requests bytes }
        uniq { uniques }
      }
    }
  }
}`;

const STATS_QUERY_HOURLY = `query DeHubHourlyVisitors($zoneTag: String!, $since: Time!, $until: Time!) {
  viewer {
    zones(filter: { zoneTag: $zoneTag }) {
      httpRequests1hGroups(limit: 80, filter: { datetime_geq: $since, datetime_lt: $until }, orderBy: [datetime_ASC]) {
        dimensions { datetime }
        sum { pageViews requests }
        uniq { uniques }
      }
    }
  }
}`;

const STATS_QUERY_BREAKDOWN = `query DeHubVisitorBreakdown($zoneTag: String!, $since: Date!, $until: Date!) {
  viewer {
    zones(filter: { zoneTag: $zoneTag }) {
      httpRequests1dGroups(limit: 31, filter: { date_geq: $since, date_leq: $until }, orderBy: [date_ASC]) {
        dimensions { date }
        sum {
          requests
          cachedRequests
          encryptedRequests
          threats
          countryMap { clientCountryName requests }
          browserMap { uaBrowserFamily pageViews }
        }
      }
    }
  }
}`;

function statsDayString(date) {
  return date.toISOString().slice(0, 10);
}

/** Run one named GraphQL query against Cloudflare's Analytics API. */
async function statsGraphql(token, query, variables) {
  const res = await fetch(STATS_GRAPHQL_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json();
  // GraphQL answers 200 with an `errors` array on query failures, so HTTP
  // status alone is not a success signal here.
  if (!res.ok || (body && body.errors && body.errors.length)) {
    const message = body && body.errors && body.errors.length
      ? body.errors.map((e) => e.message).join('; ')
      : `HTTP ${res.status}`;
    const err = new Error(message);
    err.cfRay = res.headers.get('cf-ray');
    throw err;
  }
  return { body, cfRay: res.headers.get('cf-ray') };
}

function statsZoneGroups(body, field) {
  const zones = body && body.data && body.data.viewer && body.data.viewer.zones;
  const zone = Array.isArray(zones) ? zones[0] : null;
  return (zone && zone[field]) || [];
}

/**
 * Sort one day's map by its value and keep the top `limit`, renaming the fields
 * to the shorter names the page uses. Kept per-day rather than pre-aggregated
 * so the page can total whichever range the reader picks without a refetch.
 */
function statsTrimMap(rows, keyField, valueField, outKey, outValue, limit) {
  return (rows || [])
    .filter((entry) => entry && entry[keyField])
    .sort((a, b) => (b[valueField] || 0) - (a[valueField] || 0))
    .slice(0, limit)
    .map((entry) => ({ [outKey]: entry[keyField], [outValue]: entry[valueField] || 0 }));
}

/**
 * Every Cloudflare zone the site has lived on. The site moved from dehub.io to
 * riftn.com on 3 November 2026: after that, people browse riftn.com (its own
 * zone) and dehub.io only sees hand-offs, apps and API traffic. Reading one
 * zone made the chart fall off a cliff on the day of the move, so every zone is
 * read and the days are added together. dehub.io stays first: its tag is
 * compiled in and it carries all the history.
 */
const STATS_ZONES = [
  { name: 'dehub.io', tag: STATS_ZONE_TAG, env: 'CF_ZONE_TAG' },
  { name: 'riftn.com', tag: null, env: 'CF_RIFTN_ZONE_TAG' },
];

const statsZoneTagCache = new Map();

/** A zone's tag: env override, compiled-in tag, or looked up once by name. */
async function statsResolveZoneTag(token, zone, env) {
  const fromEnv = env && env[zone.env];
  if (fromEnv) return String(fromEnv).trim();
  if (zone.tag) return zone.tag;
  if (statsZoneTagCache.has(zone.name)) return statsZoneTagCache.get(zone.name);
  const res = await fetch(`https://api.cloudflare.com/client/v4/zones?name=${encodeURIComponent(zone.name)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await res.json().catch(() => null);
  const tag = body && body.success && body.result && body.result[0] && body.result[0].id;
  if (!tag) {
    const codes = ((body && body.errors) || []).map((e) => e.code).join(',');
    throw new Error(`zone lookup for ${zone.name} failed (HTTP ${res.status}${codes ? `; codes ${codes}` : ''})`);
  }
  statsZoneTagCache.set(zone.name, tag);
  return tag;
}

function statsMergeMap(lists, key, value, limit) {
  const totals = new Map();
  for (const list of lists) {
    for (const entry of list || []) totals.set(entry[key], (totals.get(entry[key]) || 0) + (entry[value] || 0));
  }
  return [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([k, v]) => ({ [key]: k, [value]: v }));
}

/** Add rows from several zones that share a bucket key (date or hour). */
function statsSumByKey(seriesList, keyField, numberFields, mergeExtra) {
  const byKey = new Map();
  for (const series of seriesList) {
    for (const row of series) {
      const k = row[keyField];
      if (!byKey.has(k)) byKey.set(k, []);
      byKey.get(k).push(row);
    }
  }
  return [...byKey.keys()].sort().map((k) => {
    const rows = byKey.get(k);
    const out = { [keyField]: k };
    for (const f of numberFields) out[f] = rows.reduce((n, r) => n + (r[f] || 0), 0);
    return mergeExtra ? mergeExtra(out, rows) : out;
  });
}

async function statsReadZone(token, zone, env, windows) {
  const zoneTag = await statsResolveZoneTag(token, zone, env);
  const { since, until, hourSince, hourUntil, breakdownSince } = windows;
  const [daily, hourly, breakdown] = await Promise.all([
    statsGraphql(token, STATS_QUERY_DAILY, { zoneTag, since, until }),
    statsGraphql(token, STATS_QUERY_HOURLY, { zoneTag, since: hourSince, until: hourUntil }),
    statsGraphql(token, STATS_QUERY_BREAKDOWN, { zoneTag, since: breakdownSince, until }),
  ]);

  const dailySeries = statsZoneGroups(daily.body, 'httpRequests1dGroups').map((g) => ({
    date: g.dimensions.date,
    visitors: g.uniq.uniques,
    pageViews: g.sum.pageViews,
    requests: g.sum.requests,
    bytes: g.sum.bytes,
  }));

  const hourlySeries = statsZoneGroups(hourly.body, 'httpRequests1hGroups').map((g) => ({
    hour: g.dimensions.datetime,
    visitors: g.uniq.uniques,
    pageViews: g.sum.pageViews,
    requests: g.sum.requests,
  }));

  // Per-day rows, not pre-totalled. The page picks a range and adds up the days
  // inside it, so switching between 7d / 30d / all costs nothing and every
  // figure on screen is derived from the same rows the reader can see.
  const breakdownSeries = statsZoneGroups(breakdown.body, 'httpRequests1dGroups').map((g) => ({
    date: g.dimensions.date,
    // `requests` rides along with the cached/encrypted counts so a share can
    // always be taken over the same rows. Dividing a 7-day numerator by a
    // 30-day denominator would quietly understate caching.
    requests: g.sum.requests || 0,
    cachedRequests: g.sum.cachedRequests || 0,
    encryptedRequests: g.sum.encryptedRequests || 0,
    threats: g.sum.threats || 0,
    countries: statsTrimMap(g.sum.countryMap, 'clientCountryName', 'requests', 'code', 'requests', STATS_COUNTRIES_PER_DAY),
    browsers: statsTrimMap(g.sum.browserMap, 'uaBrowserFamily', 'pageViews', 'name', 'pageViews', STATS_BROWSERS_PER_DAY),
  }));

  return {
    name: zone.name,
    zoneTag,
    ok: true,
    daily: dailySeries,
    hourly: hourlySeries,
    breakdown: breakdownSeries,
    cfRay: { daily: daily.cfRay, hourly: hourly.cfRay, breakdown: breakdown.cfRay },
  };
}

function statsWindows() {
  const now = new Date();
  const until = statsDayString(now);
  // Asking a year back is the all-time query: Cloudflare accepts the width and
  // returns only what it still retains, which today is everything since the
  // zone went live.
  const since = statsDayString(new Date(now.getTime() - STATS_ALLTIME_LOOKBACK_DAYS * 86400000));
  const breakdownSince = statsDayString(new Date(now.getTime() - STATS_BREAKDOWN_DAYS * 86400000));
  // Hourly buckets are half-open [since, until): round the upper bound up to
  // the next hour so the bucket currently being filled is included.
  const hourUntil = new Date(now);
  hourUntil.setUTCMinutes(0, 0, 0);
  hourUntil.setUTCHours(hourUntil.getUTCHours() + 1);
  const hourSince = new Date(hourUntil.getTime() - STATS_HOURLY_HOURS * 3600000);
  return { since, until, breakdownSince, hourSince: hourSince.toISOString(), hourUntil: hourUntil.toISOString() };
}

async function buildStatsPayload(env) {
  const token = env && env.CF_ANALYTICS_TOKEN;
  if (!token) {
    return { status: 501, payload: { ok: false, reason: 'unconfigured' } };
  }

  const windows = statsWindows();
  const settled = await Promise.allSettled(STATS_ZONES.map((zone) => statsReadZone(token, zone, env, windows)));
  // dehub.io holds the history, so it failing is a real outage. Any other zone
  // failing is reported in `zones` and the page still renders what it has.
  if (settled[0].status === 'rejected') throw settled[0].reason;
  const zones = settled.map((r, i) => (r.status === 'fulfilled'
    ? r.value
    : { name: STATS_ZONES[i].name, ok: false, error: String((r.reason && r.reason.message) || r.reason) }));
  const readable = zones.filter((z) => z.ok);
  const primary = readable[0];

  const dailySeries = statsSumByKey(readable.map((z) => z.daily), 'date', ['visitors', 'pageViews', 'requests', 'bytes']);
  const hourlySeries = statsSumByKey(readable.map((z) => z.hourly), 'hour', ['visitors', 'pageViews', 'requests']);
  const breakdownSeries = statsSumByKey(
    readable.map((z) => z.breakdown),
    'date',
    ['requests', 'cachedRequests', 'encryptedRequests', 'threats'],
    (out, rows) => ({
      ...out,
      countries: statsMergeMap(rows.map((r) => r.countries), 'code', 'requests', STATS_COUNTRIES_PER_DAY),
      browsers: statsMergeMap(rows.map((r) => r.browsers), 'name', 'pageViews', STATS_BROWSERS_PER_DAY),
    }),
  );

  const payload = {
    ok: true,
    fetchedAt: new Date().toISOString(),
    window: {
      // What was actually returned, so the page can label ranges with real
      // spans instead of the ones it asked for. Analytics only exists from the
      // day the zone went live on Cloudflare, so the series is short by fact.
      firstDay: dailySeries.length ? dailySeries[0].date : null,
      lastDay: dailySeries.length ? dailySeries[dailySeries.length - 1].date : null,
      dailyDays: dailySeries.length,
      hourlyHours: hourlySeries.length,
      breakdownDays: breakdownSeries.length,
      // Cloudflare's ceilings, surfaced so the page can explain why "all time"
      // is never hourly and why the country breakdown stops at a month.
      hourlyMaxHours: STATS_HOURLY_HOURS,
      breakdownMaxDays: STATS_BREAKDOWN_DAYS,
    },
    // Days and hours added up across every zone the site is served from.
    daily: dailySeries,
    hourly: hourlySeries,
    breakdown: breakdownSeries,
    // Each zone's own rows. Unique visitors are counted per zone, so the page
    // corrects each zone on its own (see estimateRelayedVisitors) before adding.
    zones: zones.map((z) => (z.ok
      ? { name: z.name, zoneTag: z.zoneTag, ok: true, daily: z.daily, hourly: z.hourly }
      : z)),
    provenance: {
      source: 'Cloudflare GraphQL Analytics API',
      endpoint: STATS_GRAPHQL_ENDPOINT,
      datasets: ['httpRequests1dGroups', 'httpRequests1hGroups'],
      measuredAt: 'Cloudflare edge (server-side, before the page loads)',
      zoneTag: readable.map((z) => `${z.name} ${z.zoneTag}`).join(' + '),
      // Cloudflare stamps every API response with a unique ray ID. It ties this
      // payload to a real call against their infrastructure at a real time.
      cfRay: primary.cfRay,
      queries: {
        daily: STATS_QUERY_DAILY,
        hourly: STATS_QUERY_HOURLY,
        breakdown: STATS_QUERY_BREAKDOWN,
      },
      variables: {
        zoneTag: readable.map((z) => z.zoneTag).join(','),
        since: windows.since,
        until: windows.until,
        breakdownSince: windows.breakdownSince,
      },
      rawUrl: '/api/stats/raw',
      // Stated plainly on the page too: this proves the numbers came from
      // Cloudflare's aggregation rather than from application code, and that
      // the published query is the one that ran. It does not make the endpoint
      // trustless — only Cloudflare exposing a public read would do that.
      note: 'Server-measured by Cloudflare. Not a client-side counter.',
    },
  };

  return { status: 200, payload };
}

/** /api/stats/raw — Cloudflare's untouched GraphQL replies, for verification. */
async function buildStatsRawPayload(env) {
  const token = env && env.CF_ANALYTICS_TOKEN;
  if (!token) {
    return { status: 501, payload: { ok: false, reason: 'unconfigured' } };
  }
  const { since, until } = statsWindows();
  const replies = await Promise.all(STATS_ZONES.map(async (zone) => {
    try {
      const zoneTag = await statsResolveZoneTag(token, zone, env);
      const daily = await statsGraphql(token, STATS_QUERY_DAILY, { zoneTag, since, until });
      return {
        zone: zone.name,
        request: { endpoint: STATS_GRAPHQL_ENDPOINT, query: STATS_QUERY_DAILY, variables: { zoneTag, since, until } },
        cfRay: daily.cfRay,
        response: daily.body,
      };
    } catch (err) {
      return { zone: zone.name, error: String((err && err.message) || err) };
    }
  }));
  return {
    status: 200,
    payload: { ok: true, fetchedAt: new Date().toISOString(), zones: replies },
  };
}

async function handleStatsRequest(request, env, isRaw) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(JSON.stringify({ ok: false, reason: 'method_not_allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json', Allow: 'GET, HEAD' },
    });
  }

  const cache = caches.default;
  const cacheKey = new Request(new URL(request.url).toString(), { method: 'GET' });
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  let status;
  let payload;
  try {
    ({ status, payload } = isRaw ? await buildStatsRawPayload(env) : await buildStatsPayload(env));
  } catch (err) {
    status = 502;
    payload = { ok: false, reason: 'upstream_error', message: String((err && err.message) || err), cfRay: err && err.cfRay };
  }

  const response = new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      // Anyone may read and re-check these numbers — that is the point of
      // publishing them.
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': status === 200
        ? `public, max-age=${STATS_CACHE_SECONDS}, s-maxage=${STATS_CACHE_SECONDS}`
        : 'no-store',
      'X-Robots-Tag': 'noindex',
    },
  });

  if (status === 200) await cache.put(cacheKey, response.clone());
  return response;
}

/** /api/stats/sources?date= — one day of page views split by who asked for them. */
async function handleTrafficSources(request, env) {
  const reply = (status, payload, maxAge) => new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': maxAge ? `public, max-age=${maxAge}, s-maxage=${maxAge}` : 'no-store',
      'X-Robots-Tag': 'noindex',
    },
  });
  if (request.method !== 'GET') return reply(405, { ok: false, reason: 'method_not_allowed' });
  const token = env && env.CF_ANALYTICS_TOKEN;
  if (!token) return reply(501, { ok: false, reason: 'unconfigured' });
  const url = new URL(request.url);
  const day = trafficDay(url.searchParams.get('date'));
  if (!day) return reply(400, { ok: false, reason: 'bad_date' });

  // Keyed on the day alone, so extra parameters cannot force a fresh read.
  const cache = caches.default;
  const cacheKey = new Request(`${url.origin}/api/stats/sources?date=${day.date}&split=${TRAFFIC_SPLIT}`, { method: 'GET' });
  const cached = await cache.match(cacheKey);
  if (cached) return cached;
  try {
    const tags = await Promise.all(STATS_ZONES.map((zone) => statsResolveZoneTag(token, zone, env)));
    const payload = await readTrafficSources(day, tags, (query, variables) => statsGraphql(token, query, variables));
    // A day that has been over for a few hours no longer changes.
    const settled = Date.now() > Date.parse(day.until) + 6 * 3600000;
    const response = reply(200, payload, settled ? 86400 : 1800);
    await cache.put(cacheKey, response.clone());
    return response;
  } catch (err) {
    return reply(502, { ok: false, reason: 'upstream_error', message: String((err && err.message) || err).replace(/[0-9a-f]{32}/gi, '…') });
  }
}

const API_RELAY_PREFIX = '/_api';

/**
 * What the two relays pass on is read by fetch() and by image, video and audio
 * tags, which take no notice of these headers. Opened as a page of its own, a
 * file keeps its look but runs nothing, the same rule /_og/storage has.
 */
function relayedAsData(headers) {
  headers.set('Content-Security-Policy', "default-src 'none'; img-src data:; media-src 'self'; style-src 'unsafe-inline'; sandbox");
  headers.set('X-Content-Type-Options', 'nosniff');
}

/**
 * Carry ordinary API traffic over the apex hostname visitors have already
 * reached. The upstream remains private to this hop, so a device whose route
 * to api.dehub.io is stalled can still load and authenticate through dehub.io.
 */
export async function proxyApiRequest(request) {
  const incoming = new URL(request.url);
  const upstreamUrl = new URL(
    `${incoming.pathname.slice(API_RELAY_PREFIX.length)}${incoming.search}`,
    'https://api.dehub.io',
  );

  try {
    const method = request.method.toUpperCase();
    const body = method === 'GET' || method === 'HEAD'
      ? undefined
      : await request.arrayBuffer();
    const upstreamHeaders = new Headers(request.headers);
    // Cloudflare regenerates these for the subrequest. Do not let an incoming
    // value masquerade as edge metadata at the API origin.
    upstreamHeaders.delete('host');
    upstreamHeaders.delete('cf-connecting-ip');
    upstreamHeaders.delete('cf-ray');
    upstreamHeaders.delete('cf-worker');
    // The API sees every request from this worker arriving from a Cloudflare
    // address. It treats the worker's own reads (page renders for crawlers) as
    // unlimited, so a visitor relayed through here has to say who they are, or
    // they would ride that exemption. Always overwritten, never passed through.
    upstreamHeaders.set('x-edge-client-ip', request.headers.get('cf-connecting-ip') || 'unknown');
    const upstream = await fetch(upstreamUrl, {
      method,
      headers: upstreamHeaders,
      body,
      redirect: 'manual',
    });
    const response = new Response(upstream.body, upstream);
    relayedAsData(response.headers);
    response.headers.set('X-DeHub-Relay', 'dehub.io');
    return response;
  } catch {
    return new Response(JSON.stringify({
      status: false,
      message: 'API temporarily unreachable',
    }), {
      status: 502,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-DeHub-Relay': 'dehub.io',
      },
    });
  }
}

const SUPABASE_RELAY_PREFIX = '/_sb';
const SUPABASE_RELAY_ORIGIN = 'https://aigxuutjaqsywioxjefr.supabase.co';
// Hosts that serve the web app. The client picks its own origin as the relay
// base on these, so each has to answer /_sb itself.
// Paths that keep answering on dehub.io after the move: APIs, the relay,
// app-link and passkey files, built assets and image transforms.
const DEHUB_IO_KEEP_PATHS = [
  /^\/api\//, /^\/_sb(?:\/|$)/, /^\/\.well-known\//, /^\/apple-app-site-association$/,
  /^\/assets\//, /^\/cdn-cgi\//, /^\/_handoff-out$/,
  // Fediverse accounts were @name@dehub.io before the move. Their old actor
  // documents keep answering here (as "moved to riftn.com"), which is what
  // lets Mastodon servers move their followers over. Not redirected: a
  // redirect to another host would fail Mastodon's id check.
  /^\/ap\/users\/[^/]+\/?$/,
];
// Installed app builds load arcade games, the mesh preview and other pages
// from dehub.io inside a WebView, and send any load that leaves dehub.io out
// to the system browser. Those keep being served on dehub.io. Android
// WebViews carry "; wv)" in the UA; iOS WKWebViews omit the "Safari/" token.
function isEmbeddedWebView(request) {
  const ua = request.headers.get('User-Agent') || '';
  if (/;\s*wv\)/.test(ua)) return true;
  return /\b(?:iPhone|iPad|iPod)\b/.test(ua) && /AppleWebKit\//.test(ua) && !/Safari\//.test(ua);
}
const SUPABASE_RELAY_HOSTS = new Set(['dehub.io', 'www.dehub.io', 'staging.dehub.io', 'origin.dehub.io', 'riftn.com', 'www.riftn.com']);
const HOP_BY_HOP_HEADERS = [
  'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization',
  'proxy-connection', 'te', 'trailer', 'transfer-encoding', 'upgrade',
];

export function isSupabaseRelayRequest(url) {
  return SUPABASE_RELAY_HOSTS.has(url.hostname) &&
    (url.pathname === SUPABASE_RELAY_PREFIX || url.pathname.startsWith(`${SUPABASE_RELAY_PREFIX}/`));
}

function supabaseRelayError(status, message) {
  return new Response(JSON.stringify({ message }), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
      'X-DeHub-Relay': 'dehub.io',
    },
  });
}

/**
 * Same-origin route to Supabase for browsers whose network blocks the project
 * host's address ranges (see src/integrations/supabase/relayFetch.ts). It only
 * ever reaches the one project host: the path is appended to a fixed origin
 * and re-checked, and dot segments or encoded separators are refused. Auth
 * headers pass through untouched; nothing is cached. No client IP is
 * forwarded — Supabase ignores forwarded addresses on publishable-key calls.
 */
export async function proxySupabaseRequest(request) {
  const incoming = new URL(request.url);
  // The URL parser has already resolved dot segments; one that climbed out of
  // the prefix no longer starts with it.
  if (!isSupabaseRelayRequest(incoming)) return supabaseRelayError(400, 'Bad relay path');
  const rest = incoming.pathname.slice(SUPABASE_RELAY_PREFIX.length) || '/';
  let decoded;
  try {
    decoded = decodeURIComponent(rest);
  } catch {
    return supabaseRelayError(400, 'Bad relay path');
  }
  if (
    !rest.startsWith('/') ||
    /%2f|%5c/i.test(rest) ||
    decoded.includes('\\') ||
    decoded.split('/').some((segment) => segment === '..' || segment === '.')
  ) {
    return supabaseRelayError(400, 'Bad relay path');
  }
  const upstreamUrl = new URL(`${SUPABASE_RELAY_ORIGIN}${rest}${incoming.search}`);
  if (upstreamUrl.origin !== SUPABASE_RELAY_ORIGIN) return supabaseRelayError(400, 'Bad relay path');

  const method = request.method.toUpperCase();
  const websocket = (request.headers.get('upgrade') || '').toLowerCase() === 'websocket';
  const upstreamHeaders = new Headers(request.headers);
  const named = (request.headers.get('connection') || '').split(',').map((h) => h.trim().toLowerCase());
  for (const header of [...HOP_BY_HOP_HEADERS, ...named]) {
    if (header) upstreamHeaders.delete(header);
  }
  // A websocket handshake needs its Upgrade header to reach the upstream.
  if (websocket) upstreamHeaders.set('Upgrade', 'websocket');
  for (const header of ['host', 'cf-connecting-ip', 'cf-ray', 'cf-worker', 'cf-ipcountry', 'cf-visitor', 'x-forwarded-for', 'x-real-ip']) {
    upstreamHeaders.delete(header);
  }

  try {
    const upstream = await fetch(upstreamUrl, {
      method,
      headers: upstreamHeaders,
      body: method === 'GET' || method === 'HEAD' ? undefined : await request.arrayBuffer(),
      redirect: 'manual',
    });
    if (upstream.status === 101) return upstream;
    const response = new Response(upstream.body, upstream);
    for (const header of HOP_BY_HOP_HEADERS) response.headers.delete(header);
    relayedAsData(response.headers);
    response.headers.set('Cache-Control', 'no-store');
    response.headers.set('X-Robots-Tag', 'noindex');
    response.headers.set('X-DeHub-Relay', 'dehub.io');
    response.headers.delete('alt-svc');
    return response;
  } catch {
    return supabaseRelayError(502, 'Supabase temporarily unreachable');
  }
}

export function canonicalOriginRequest(request) {
  const target = new URL(request.url);
  // The direct gateway uses a separate upstream DNS name to avoid a loop
  // after the public apex moves. This affects URL semantics, not access rights.
  if (target.hostname !== 'origin.dehub.io' || request.headers.get('X-DeHub-Public-Host') !== 'dehub.io') return request;
  target.hostname = 'dehub.io';
  return new Request(target, request);
}

/**
 * How long a built sitemap counts as fresh, and the header the build time is
 * stamped into. `Cache-Control: s-maxage` cannot be read back off a cache hit
 * as an age, so the stamp is what decides stale.
 */
const SITEMAP_FRESH_SECONDS = 3600;
const SITEMAP_BUILT_HEADER = 'X-Sitemap-Built';

/** A built sitemap, stamped so its age survives a round trip through the cache. */
function sitemapResponse(xml) {
  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
      [SITEMAP_BUILT_HEADER]: String(Date.now()),
    },
  });
}

/**
 * A sitemap from the edge cache, rebuilt behind the response rather than in
 * front of it.
 *
 * sitemap-posts-1.xml took 21–23 seconds to answer on every request, measured
 * warm and cold on 2026-09-22. It enumerates ~33 pages of the feed and sleeps
 * out api.dehub.io's rate-limit windows between them, and `s-maxage` alone
 * never covered that: a Worker's own subrequests and its generated response
 * are not zone-cached unless the Worker puts them there itself, so every fetch
 * paid the full walk. Google abandons slow sitemap fetches, which put all
 * 1,129 post URLs at risk of never being read.
 *
 * So the build result is held in `caches.default` and served from there. Past
 * SITEMAP_FRESH_SECONDS the stale copy is still answered immediately and the
 * rebuild runs in `waitUntil` — one request per hour per colo pays the walk,
 * and it is a request nobody is waiting on. A failed rebuild leaves the stale
 * copy in place, which is a better sitemap than the unfiltered Supabase
 * fallback the caller would otherwise reach for.
 *
 * Returns null only when there is no cached copy and the build failed, which
 * is the caller's cue to fall through as before.
 */
export async function cachedSitemap(request, ctx, build) {
  const cache = caches.default;
  const key = new Request(new URL(request.url).toString(), { method: 'GET' });
  const hit = await cache.match(key);
  const builtAt = hit ? Number(hit.headers.get(SITEMAP_BUILT_HEADER)) : NaN;
  const ageSeconds = Number.isFinite(builtAt) ? (Date.now() - builtAt) / 1000 : Infinity;

  if (hit && ageSeconds < SITEMAP_FRESH_SECONDS) return hit;

  const rebuild = async () => {
    const fresh = await build();
    if (fresh) await cache.put(key, fresh.clone());
    return fresh;
  };

  // A stale copy answers now; only a cold cache waits for the walk.
  if (hit && ctx && typeof ctx.waitUntil === 'function') {
    ctx.waitUntil(rebuild().catch((e) => console.error('[Edge] sitemap refresh failed:', e)));
    return hit;
  }

  const fresh = await rebuild().catch((e) => {
    console.error('[Edge] sitemap build failed:', e);
    return null;
  });
  return fresh || hit || null;
}

/**
 * Sitemaps on dehub.io list every page at its old dehub.io address.
 *
 * Google returns to an old address on its own schedule, and until it does it
 * has not seen that address's 301. Five weeks after the move most dehub.io
 * pages still in its index had not been fetched since October. A sitemap of
 * the old addresses is what sends the crawler back to each one, and every
 * address in it answers with the 301 to its riftn.com twin. Before this,
 * dehub.io/sitemap.xml forwarded to the riftn.com sitemap, which only lists
 * addresses Google already gets from riftn.com itself.
 */
const OLD_ADDRESS_ORIGIN = 'https://dehub.io';
/** The day dehub.io started forwarding: when each old address last changed. */
const DOMAIN_MOVE_DAY = '2026-11-03';
const OLD_ADDRESS_SITEMAP_PATH = /^\/sitemap(?:-[a-z]+(?:-\d+)?)?\.xml$/;

/** A riftn.com sitemap (or sitemap index) rewritten to the old addresses. */
export function oldAddressSitemapXml(xml) {
  return String(xml)
    // Language alternates describe the riftn.com pages; these only forward.
    .replace(/[ \t]*<xhtml:link\b[^>]*\/>\r?\n?/g, '')
    .replace(/<loc>https:\/\/riftn\.com(?=[/<])/g, `<loc>${OLD_ADDRESS_ORIGIN}`)
    .replace(/<lastmod>(\d{4}-\d{2}-\d{2})[^<]*<\/lastmod>/g, (row, day) => (
      day < DOMAIN_MOVE_DAY ? `<lastmod>${DOMAIN_MOVE_DAY}</lastmod>` : row
    ));
}

async function oldAddressSitemap(request, env, ctx, pathname) {
  const postPage = pathname.match(/^\/sitemap-posts-(\d+)\.xml$/);
  if (postPage) {
    const unlisted = await unlistedPostSitemapResponse(postPage[1]);
    if (unlisted) return unlisted;
  }
  let missing = false;
  const cached = await cachedSitemap(new Request(`${OLD_ADDRESS_ORIGIN}${pathname}`), ctx, async () => {
    let xml = '';
    if (postPage) {
      // By number: that is the address Google holds for a post from before
      // the move. The readable links came later, on riftn.com.
      const posts = await dehubPostSitemap(Number(postPage[1]));
      if (posts) xml = postSitemapXml(posts, { byNumber: true });
    } else {
      const twin = await handleRequest(
        new Request(`${APP_URL}${pathname}`, { headers: { 'User-Agent': request.headers.get('User-Agent') || '' } }),
        env,
        ctx,
      );
      const body = twin.status === 200 ? await twin.text() : '';
      if (/<(?:urlset|sitemapindex)\b/.test(body)) xml = body;
      else missing = twin.status === 200 || twin.status === 404;
    }
    return xml ? sitemapResponse(oldAddressSitemapXml(xml)) : null;
  });
  if (cached) return cached;
  if (missing) return new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  return new Response('sitemap temporarily unavailable', { status: 503, headers: { 'Retry-After': '600' } });
}

/** Text escaped for an XML element body or attribute. */
function xmlText(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** A YYYY-MM-DD from any date-ish value, or ''. */
function sitemapDay(value) {
  const s = String(value || '');
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '';
}

/** How many <url> rows a sitemap holds and the newest <lastmod> among them. */
function sitemapSummary(xml) {
  const count = (String(xml).match(/<url>/g) || []).length;
  let lastmod = '';
  for (const m of String(xml).matchAll(/<lastmod>([^<]+)<\/lastmod>/g)) {
    const day = sitemapDay(m[1]);
    if (day > lastmod) lastmod = day;
  }
  return { count, lastmod };
}

/** Letters and digits in a string — the same measure the post filter uses. */
function substantiveLength(s) {
  return String(s || '').replace(/[^\p{L}\p{N}]/gu, '').length;
}

/**
 * One sitemap <url>. `image` becomes an image-sitemap entry, which is how a
 * post's thumbnail or a store's banner gets into Google Images without the
 * crawler having to find it on the page first.
 */
function sitemapUrl({ loc, lastmod, changefreq, priority, image }) {
  const day = sitemapDay(lastmod);
  return `  <url><loc>${xmlText(loc)}</loc>${day ? `<lastmod>${day}</lastmod>` : ''}`
    + `${changefreq ? `<changefreq>${changefreq}</changefreq>` : ''}${priority ? `<priority>${priority}</priority>` : ''}`
    + `${image ? `<image:image><image:loc>${xmlText(image)}</image:loc></image:image>` : ''}</url>`;
}

function urlsetXml(urls) {
  return '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n'
    + `${urls.join('\n')}\n</urlset>`;
}

/**
 * Sitemaps for the entity pages the worker renders straight from PostgREST.
 *
 * Every one of these had a crawler page and no sitemap, so a community, a
 * store or a proposal was findable only if something happened to link to it.
 * Each part is one anon-readable select and a row → entry mapping that
 * applies the same indexability rule the page builder does: a URL the builder
 * would mark noindex is left out, because submitting a page we then ask
 * Google to drop is a wasted crawl and a soft-404 signal. Where the builder
 * has no rule, the entry needs a sentence of real text (or, for a community,
 * some members) — the bar the post sitemap already uses.
 *
 * Stages are deliberately absent: a stage is noindex the moment it ends, so a
 * sitemap of them would be a list of pages that are about to disappear.
 */
const ENTITY_SITEMAP_MIN_TEXT = 40;
const FEATURE_SITEMAP_MIN_TEXT = 280;
const FEATURE_SITEMAP_MIN_COMMENTS = 2;
const FEATURE_SITEMAP_MIN_VOTES = 3;

function featureIsIndexable(feature) {
  if (feature.status === 'declined') return false;
  const text = substantiveLength(feature.description);
  const comments = Number(feature.comment_count) || 0;
  const votes = Number(feature.vote_count) || 0;
  return text >= FEATURE_SITEMAP_MIN_TEXT ||
    (text >= ENTITY_SITEMAP_MIN_TEXT && comments >= FEATURE_SITEMAP_MIN_COMMENTS && votes >= FEATURE_SITEMAP_MIN_VOTES);
}
const ENTITY_SITEMAPS = {
  bounties: [{
    // Same rule as the page's own robots (status and deadline), so an open
    // bounty past its deadline is left out as well.
    query: () => 'work_jobs?status=in.(open,in_progress)&select=job_number,status,deadline,updated_at,cover_image_url&order=job_number.asc',
    entry: (j) => (isBountyIndexable(j)
      ? { loc: `${APP_URL}/bounty/${j.job_number}`, lastmod: j.updated_at, changefreq: 'daily', priority: '0.6', image: absolutize(j.cover_image_url) }
      : null),
  }],
  communities: [{
    query: () => 'communities?is_private=eq.false&select=slug,description,member_count,avatar_url,updated_at&order=created_at.asc,slug.asc',
    entry: (c) => {
      const slug = String(c.slug || '');
      // `join` is the invite-link route, not a community.
      if (!slug || slug === 'join' || slug.includes('/')) return null;
      if (substantiveLength(c.description) < ENTITY_SITEMAP_MIN_TEXT && Number(c.member_count) < 3) return null;
      return { loc: `${APP_URL}/app/communities/${encodeURIComponent(slug)}`, lastmod: c.updated_at, changefreq: 'daily', priority: '0.6', image: absolutize(c.avatar_url) };
    },
  }],
  stores: [
    {
      query: () => 'stores?is_active=eq.true&select=id,name,description,banner_url,avatar_url,updated_at&order=created_at.asc,id.asc',
      entry: (s) => (storeIsIndexable(s)
        ? { loc: `${APP_URL}/stores/${s.id}`, lastmod: s.updated_at, changefreq: 'weekly', priority: '0.5', image: absolutize(s.banner_url || s.avatar_url) }
        : null),
    },
    {
      // Items of live stores only. A sold or withdrawn item is noindex on its
      // own page (buildListingHtml), and its store's page is gone with it.
      query: () => 'store_listings?status=eq.active&select=id,store_id,title,description,status,images,updated_at,stores!inner(is_active)&stores.is_active=eq.true&order=created_at.asc,id.asc',
      entry: (l) => (listingIsIndexable(l) ? {
        loc: `${APP_URL}/stores/${l.store_id}?listing=${l.id}`,
        lastmod: l.updated_at,
        changefreq: 'weekly',
        priority: '0.5',
        image: absolutize(Array.isArray(l.images) ? l.images[0] : null),
      } : null),
    },
  ],
  events: [{
    // Upcoming or still running. A past event is a dead listing even while
    // its page stays up.
    query: (directory = false) => {
      const now = new Date().toISOString();
      return `community_events?is_private=eq.false&or=${encodeURIComponent(`(starts_at.gte."${now}",ends_at.gte."${now}")`)}`
        + `&select=event_number,${directory ? 'title' : 'cover_image_url,created_at'}&order=starts_at.asc,event_number.asc${directory ? '&limit=30' : ''}`;
    },
    entry: (e) => ({ loc: `${APP_URL}/app/events/${e.event_number}`, lastmod: e.created_at, changefreq: 'daily', priority: '0.5', image: absolutize(e.cover_image_url) }),
  }],
  packs: [{
    query: () => 'creator_packs?item_count=gt.0&select=slug,cover_url,updated_at&order=created_at.asc,slug.asc',
    entry: (p) => (/^[a-z0-9][a-z0-9_-]{2,47}$/i.test(String(p.slug || ''))
      ? { loc: `${APP_URL}/packs/${String(p.slug).toLowerCase()}`, lastmod: p.updated_at, changefreq: 'weekly', priority: '0.4', image: absolutize(p.cover_url) }
      : null),
  }],
  flows: [{
    query: () => 'creator_flows?is_public=eq.true&node_count=gt.0&select=id,cover_url,updated_at&order=created_at.asc,id.asc',
    entry: (f) => (/^[a-z0-9]{6,32}$/.test(String(f.id || ''))
      ? { loc: `${APP_URL}/creator/flow/${f.id}`, lastmod: f.updated_at, changefreq: 'weekly', priority: '0.4', image: absolutize(f.cover_url) }
      : null),
  }],
  proposals: [{
    query: () => 'governance_proposals?select=*&order=created_at.asc,id.asc',
    entry: (p) => (substantiveLength(`${p.title || ''} ${p.description || ''}`) >= ENTITY_SITEMAP_MIN_TEXT
      ? { loc: `${APP_URL}/app/governance/${p.proposal_number ?? p.id}`, lastmod: p.updated_at, changefreq: 'weekly', priority: '0.5' }
      : null),
  }],
  features: [{
    // Requests open and link as before, but none is offered to search: 1,166
    // of them earned no click and 56 views in the eight weeks to 2026-12-27,
    // and that many short pages weigh on how the rest of the site is judged.
    // The entry stays for the lists on Build, which show the same requests.
    offered: false,
    entry: (f) => (featureIsIndexable(f) ? { loc: `${APP_URL}/build?feature=${f.id}` } : null),
  }],
};

/**
 * The pages members make, listed on the page of the section they belong to.
 * Without these the sitemap was the only way to reach them. Each list holds
 * what the sitemap would, by the same rule.
 */
const DIRECTORY_LISTS = {
  governance: {
    heading: 'Community proposals',
    query: 'governance_proposals?select=id,proposal_number,title,description&order=created_at.desc&limit=100',
    kind: 'proposals',
    limit: 60,
  },
  build: {
    heading: 'Recent requests',
    query: 'feature_requests?status=neq.declined&is_private=not.is.true&select=id,title,description,status,vote_count,comment_count&order=created_at.desc&limit=300',
    kind: 'features',
    limit: 40,
    // The ten newest, which lead back through the older ones, then the ones
    // most people asked for.
    order: (rows) => [...rows.slice(0, 10), ...rows.slice(10).sort((a, b) => (Number(b.vote_count) || 0) - (Number(a.vote_count) || 0))],
  },
  communities: {
    heading: 'Public communities',
    query: 'communities?is_private=eq.false&select=slug,name,description,member_count&order=member_count.desc&limit=200',
    kind: 'communities',
    limit: 60,
  },
  packs: {
    heading: 'Packs to add',
    query: 'creator_packs?item_count=gt.0&select=slug,name&order=updated_at.desc&limit=100',
    kind: 'packs',
    limit: 60,
  },
  stores: {
    heading: 'Stores on Riftn',
    query: 'stores?is_active=eq.true&select=id,name,description,banner_url,avatar_url&order=updated_at.desc&limit=100',
    kind: 'stores',
    limit: 60,
  },
};

export function directoryListHtml(key, rows, { heading, limit, order } = DIRECTORY_LISTS[key]) {
  const { entry } = ENTITY_SITEMAPS[DIRECTORY_LISTS[key].kind][0];
  const nameOf = (row) => String(row.title || row.name || '').replace(/\s+/g, ' ').trim();
  const listed = (rows || []).filter((row) => nameOf(row) && entry(row));
  const items = (order ? order(listed) : listed).slice(0, limit).map((row) =>
    `<li><a data-creator-copy href="${escHtml(entry(row).loc)}">${escHtml(truncate(nameOf(row), 90))}</a></li>`);
  return items.length ? `<section class="dh-list"><h2>${escHtml(heading)}</h2><ul>${items.join('')}</ul></section>` : '';
}

/**
 * Every request on the Build board that search may list, in pages of the
 * board's newest rows: /build?page=1 onwards. The board's own page links to
 * each of them, so no request is more than a few links from the home page.
 */
const BUILD_ARCHIVE_ROWS = 250;
const buildArchiveUrl = (page) => `${APP_URL}/build?page=${page}`;

const buildArchiveNav = (total, current) => archiveNav('All requests', Math.ceil(total / BUILD_ARCHIVE_ROWS), buildArchiveUrl, current);

/** Links to every page of an archive, by number. */
function archiveNav(label, pages, urlOf, current = 0) {
  if (!(pages > 0)) return '';
  const links = Array.from({ length: pages }, (_, i) => i + 1).map((page) => (page === current
    ? `<li><strong aria-current="page">${page}</strong></li>`
    : `<li><a data-creator-copy href="${urlOf(page)}">${page}</a></li>`));
  return `<nav aria-label="${label}"><h2>${label}</h2><ul>${links.join('')}</ul></nav>`;
}

/** The days a page of rows covers, given its newest and its oldest date. */
function archiveDates(newest, oldest) {
  const [to, from] = [newest, oldest].map((date) => new Date(date).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }));
  return from === to ? `on ${to}` : `from ${from} to ${to}`;
}

/** One archive page from its rows, or null when there is no such page. Exported for its tests. */
export function buildArchiveHtml(page, { rows, total }) {
  const pages = Math.ceil(total / BUILD_ARCHIVE_ROWS);
  if (page > pages || !rows.length) return null;
  const listed = rows.filter((row) => String(row.title || '').trim() && featureIsIndexable(row));
  const dates = archiveDates(rows[0].created_at, rows[rows.length - 1].created_at);
  const description = `Ideas and bug reports members posted on Riftn Build ${dates}, with votes, replies and progress. Page ${page} of ${pages}.`;
  const items = listed.map((row) => {
    const votes = Number(row.vote_count) || 0;
    const facts = [String(row.status || 'open').replace(/_/g, ' '), ...(votes > 0 ? [`${votes} ${votes === 1 ? 'vote' : 'votes'}`] : [])];
    return `<li><a href="${APP_URL}/build?feature=${escHtml(row.id)}">${escHtml(truncate(row.title.replace(/\s+/g, ' ').trim(), 90))}</a> · ${escHtml(facts.join(' · '))}</li>`;
  });
  return buildMarketingHtml('build/all', {
    path: `/build?page=${page}`,
    og: 'build',
    title: `All Build requests, page ${page} of ${pages} | Riftn`,
    description,
    heading: `All Build requests, page ${page} of ${pages}`,
    jsonLdType: 'CollectionPage',
    noindex: true,
    cta: 'Open Build on Riftn',
    bodyHtml: `<p>${escHtml(description)} See <a href="${APP_URL}/build">Build</a> for the newest requests and the most wanted ones.</p>
<section class="dh-list"><ul>${items.join('')}</ul></section>
${buildArchiveNav(total, page)}`,
  });
}

/**
 * Every post in the post sitemap, in pages: /explore?page=1 onwards, newest
 * first. A profile lists its latest hundred, and most members' older posts
 * had no link from any page at all.
 */
const POST_ARCHIVE_ROWS = 250;
const postArchiveUrl = (page) => `${APP_URL}/explore?page=${page}`;

/**
 * The posts of the post sitemap, newest first, or null when they took longer
 * than `waitMs` or could not be read. A build cut short here still finishes
 * behind the response. Post ids are a long way short of a second file.
 */
async function postArchiveRows(ctx, waitMs) {
  const read = cachedSitemap(new Request(`${APP_URL}/sitemap-posts-1.xml`), ctx, async () => {
    const posts = await dehubPostSitemap(1);
    return posts ? sitemapResponse(postSitemapXml(posts)) : null;
  }).catch(() => null);
  ctx.waitUntil(read);
  const res = await Promise.race([read, new Promise((resolve) => setTimeout(resolve, waitMs, null))]);
  if (!res) return null;
  const text = (value) => decodeFnText(value || '').replace(/&amp;/g, '&').trim();
  return [...(await res.clone().text()).matchAll(/<url>([\s\S]*?)<\/url>/g)].map(([, row]) => {
    const url = text(row.match(/<loc>([^<]+)<\/loc>/)?.[1]);
    const segment = url.slice(url.lastIndexOf('/') + 1);
    // Many addresses end in the post's number. A year stays: it is the title's.
    const words = segment.replace(/-(?!(?:19|20)\d\d$)\d{4,}$/, '').replace(/-/g, ' ');
    const video = text(row.match(/<video:title>([^<]+)<\/video:title>/)?.[1]).replace(/\.(?:mp4|m4v|mov|webm|mp3)$/i, '');
    const title = [video, words].find((name) => !titleSaysNothing(name) && !/^(?:\d+|[\da-f_ -]{16,}n?)$/i.test(name));
    return {
      url,
      day: row.match(/<lastmod>(\d{4}-\d{2}-\d{2})/)?.[1] || '',
      title: title ? title.charAt(0).toUpperCase() + title.slice(1) : `Post ${/^\d+$/.test(segment) ? segment : row.match(/<lastmod>([^<T]+)/)?.[1] || ''}`.trim(),
    };
  }).filter((row) => row.url && row.day).reverse();
}

/** One page of the post archive, or null when there is no such page. Exported for its tests. */
export function postArchiveHtml(page, all) {
  const pages = Math.ceil(all.length / POST_ARCHIVE_ROWS);
  const rows = all.slice((page - 1) * POST_ARCHIVE_ROWS, page * POST_ARCHIVE_ROWS);
  if (!rows.length) return null;
  const description = `Public posts members shared on Riftn ${archiveDates(rows[0].day, rows[rows.length - 1].day)}: videos, pictures, music and writing, newest first. Page ${page} of ${pages}.`;
  return buildMarketingHtml('explore/all', {
    path: `/explore?page=${page}`,
    og: 'explore',
    title: `All public posts, page ${page} of ${pages} | Riftn`,
    description,
    heading: `All public posts, page ${page} of ${pages}`,
    jsonLdType: 'CollectionPage',
    noindex: true,
    cta: 'Open Explore on Riftn',
    bodyHtml: `<p>${escHtml(description)} See <a href="${APP_URL}/explore">Explore</a> for the latest.</p>
<section class="dh-list"><ul>${rows.map((row) => `<li><a href="${escHtml(row.url)}">${escHtml(truncate(row.title, 90))}</a> · ${row.day}</li>`).join('')}</ul></section>
${archiveNav('All posts', pages, postArchiveUrl, page)}`,
  });
}

/** Requests filed just before this one, so the older ones stay in reach. */
async function earlierRequestsHtml(feature) {
  const rows = await supabaseRows(
    `feature_requests?status=neq.declined&is_private=not.is.true&created_at=lt.${encodeURIComponent(feature.created_at)}` +
    '&select=id,title,description,status,vote_count,comment_count&order=created_at.desc&limit=80',
  );
  return directoryListHtml('build', rows, { heading: 'Earlier requests', limit: 5 });
}

/**
 * One entity sitemap from its rows, one array per part. Exported for its
 * tests: the indexability rules are the point of the file and invisible in
 * any single response.
 */
export function entitySitemapXml(kind, partRows) {
  const parts = ENTITY_SITEMAPS[kind];
  if (!parts) return null;
  const seen = new Set();
  const urls = [];
  parts.forEach((part, i) => {
    for (const row of (partRows && partRows[i]) || []) {
      const entry = row && part.entry(row);
      if (!entry || seen.has(entry.loc)) continue;
      seen.add(entry.loc);
      urls.push(sitemapUrl(entry));
    }
  });
  return urlsetXml(urls);
}

/** An entity sitemap, or null when any of its selects failed — never a partial one. */
async function buildEntitySitemap(kind) {
  const parts = ENTITY_SITEMAPS[kind];
  const partRows = await Promise.all(parts.map((p) => (p.offered === false ? [] : supabaseAllRows(p.query()))));
  if (partRows.some((rows) => rows === null)) return null;
  return sitemapResponse(entitySitemapXml(kind, partRows));
}

/**
 * The newest minted post's id, from one row of the feed, or null. Post ids
 * are sequential, so this is what says how many sitemap-posts-N pages exist.
 */
async function newestPostId() {
  try {
    const res = await fetch(
      `https://api.dehub.io/api/feed?limit=1&page=1&sortBy=createdAt&sortOrder=desc&status=minted`,
      { signal: AbortSignal.timeout(8000) },
    );
    if (!res.ok) return null;
    const json = await res.json();
    const id = Number(json && Array.isArray(json.result) && json.result[0] && json.result[0].tokenId);
    return Number.isFinite(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}

/** The <lastmod> a cached sitemap earns: its newest row, else when it was built. '' when not cached. */
async function cachedSitemapLastmod(url) {
  const hit = await caches.default.match(new Request(url, { method: 'GET' }));
  if (!hit) return '';
  const { lastmod } = sitemapSummary(await hit.text());
  if (lastmod) return lastmod;
  const built = Number(hit.headers.get(SITEMAP_BUILT_HEADER));
  return Number.isFinite(built) ? new Date(built).toISOString().slice(0, 10) : '';
}

/**
 * The sitemap index, built here rather than by the sitemap-index function.
 *
 * That function stamped every child with the day of the request, so Google
 * saw every sitemap on the site "change" daily and learned to ignore the
 * dates; it never knew about bounties or any of the entity sitemaps either.
 * Each child here carries a real date: sitemap-static.xml its newest row;
 * posts the newest row of the cached copy (the index never pays for a posts
 * walk); profiles the newest profile from the API; each entity sitemap its
 * newest row, and an entity sitemap with no rows is left out altogether.
 *
 * Exported for its tests. `children` is [{ loc, lastmod }] in index order.
 */
export function sitemapIndexXml(children) {
  const rows = children.map(({ loc, lastmod }) => {
    const day = sitemapDay(lastmod);
    return `  <sitemap><loc>${xmlText(loc)}</loc>${day ? `<lastmod>${day}</lastmod>` : ''}</sitemap>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join('\n')}\n</sitemapindex>`;
}

async function buildSitemapIndex(request, env, ctx) {
  const staticXml = await env.ASSETS.fetch(new URL('/sitemap-static.xml', request.url))
    .then((res) => (res.ok ? res.text() : ''))
    .catch(() => '');
  // The static file is the one child that must exist; without it this is not
  // an index worth caching, and the caller falls back to the old one.
  if (!staticXml.includes('</urlset>')) return null;

  const [newestId, profileMeta, entities] = await Promise.all([
    newestPostId(),
    dehubProfileSitemap(1, 1),
    Promise.all(Object.keys(ENTITY_SITEMAPS).map(async (kind) => {
      const res = await cachedSitemap(new Request(`${APP_URL}/sitemap-${kind}.xml`), ctx, () => buildEntitySitemap(kind));
      return { kind, summary: res ? sitemapSummary(await res.clone().text()) : null };
    })),
  ]);

  const children = [{ loc: `${APP_URL}/sitemap-static.xml`, lastmod: sitemapSummary(staticXml).lastmod }];
  const postPages = newestId ? Math.ceil(newestId / POST_SITEMAP_CHUNK_SIZE) : 1;
  for (let page = 1; page <= postPages; page++) {
    const loc = `${APP_URL}/sitemap-posts-${page}.xml`;
    children.push({ loc, lastmod: await cachedSitemapLastmod(loc) });
  }
  const profileTotal = Number(profileMeta && profileMeta.total);
  const profilePages = Number.isFinite(profileTotal) && profileTotal > 0 ? Math.ceil(profileTotal / PROFILE_SITEMAP_PAGE_SIZE) : 1;
  for (let page = 1; page <= profilePages; page++) {
    children.push({
      loc: `${APP_URL}/sitemap-profiles-${page}.xml`,
      lastmod: page === 1 && profileMeta ? profileMeta.lastmod : '',
    });
  }
  for (const { kind, summary } of entities) {
    // Unknown (the select failed and nothing is cached) stays listed; known
    // empty is left out until there is something to submit.
    if (summary && summary.count === 0) continue;
    children.push({ loc: `${APP_URL}/sitemap-${kind}.xml`, lastmod: summary ? summary.lastmod : '' });
  }
  return sitemapResponse(sitemapIndexXml(children));
}

// The page tables, for src/test/sitemap-static.test.ts: every indexable page
// the worker renders has to be in sitemap-static.xml, and that is only
// checkable against the tables themselves.
export { MARKETING_PAGES, SECTION_PAGES, DOCS_PAGES, GUIDE_PAGES };

/**
 * Crawler renders proxied through the ssr-seo function, held for five minutes.
 *
 * Every bot hit on a post, profile or community page paid a round trip to the
 * function plus the enrichment reads below it (post record, author feed), and
 * nothing kept the result: `s-maxage` on a Worker's own generated response
 * does nothing unless the Worker puts it in the cache itself (see
 * cachedSitemap). Social unfurlers and search bots re-fetch the same URLs in
 * bursts, so a short hold removes most of that load without letting a card
 * go stale for long.
 *
 * The key is the full request URL (host, path and query, so ?hl= variants and
 * mirror hosts stay separate) plus a marker param, so a bot render can never
 * be confused with anything cached for browsers under the bare URL. Only the
 * finished 200 is stored; 404s and fallbacks are not.
 */
const SSR_CACHE_SECONDS = 300;

function ssrCacheKey(requestUrl) {
  const u = new URL(requestUrl);
  u.searchParams.set('__dh_ssr', '4');
  return new Request(u.toString(), { method: 'GET' });
}

async function ssrCacheGet(key) {
  try {
    if (typeof caches === 'undefined' || !caches.default) return null;
    return (await caches.default.match(key)) || null;
  } catch {
    return null;
  }
}

function ssrCachePut(ctx, key, resp) {
  try {
    if (typeof caches === 'undefined' || !caches.default) return;
    const copy = new Response(resp.clone().body, resp);
    copy.headers.set('Cache-Control', `public, s-maxage=${SSR_CACHE_SECONDS}`);
    const put = caches.default.put(key, copy).catch((e) => console.error('[Edge] SSR cache put failed:', e));
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(put);
  } catch (e) {
    console.error('[Edge] SSR cache put failed:', e);
  }
}

/**
 * /app/post/<number> -> /app/post/<slug>, remembered at the edge.
 *
 * Every share, notification and push links a post by number, and the 301 to
 * its slug was worked out by rendering the whole page first (the SSR fn plus
 * a post read): 300-600 ms of worker time before the browser was even told
 * where to go, then a second request for the real page. Measured Dec 21 on a
 * Pixel 7 profile: 1.5 s to first byte on a post link vs 0.25 s for /app.
 * The answer only changes when an article's slug does, so it is held for six
 * hours per colo and answered before any rendering.
 */
const POST_SLUG_CACHE_SECONDS = 6 * 60 * 60;

function postSlugCacheKey(tokenId) {
  return new Request(`https://riftn.com/__dh_post_slug/${encodeURIComponent(tokenId)}`, { method: 'GET' });
}

export async function postSlugCacheGet(tokenId) {
  try {
    if (typeof caches === 'undefined' || !caches.default) return null;
    const hit = await caches.default.match(postSlugCacheKey(tokenId));
    const slug = hit ? (await hit.text()).trim() : '';
    return /^[a-z0-9-]{1,140}$/.test(slug) && /[a-z]/.test(slug) ? slug : null;
  } catch {
    return null;
  }
}

export function postSlugCachePut(ctx, tokenId, slug) {
  try {
    if (typeof caches === 'undefined' || !caches.default) return;
    const put = caches.default
      .put(postSlugCacheKey(tokenId), new Response(slug, { headers: { 'Content-Type': 'text/plain', 'Cache-Control': `public, s-maxage=${POST_SLUG_CACHE_SECONDS}` } }))
      .catch((e) => console.error('[Edge] post slug cache put failed:', e));
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(put);
  } catch (e) {
    console.error('[Edge] post slug cache put failed:', e);
  }
}

/**
 * API reads a browser's page waits on, held at the edge.
 *
 * /explore, /videos and /shorts list the feed, and a profile or article link
 * is checked for existing, and each of those asked api.dehub.io before the
 * first byte of the page left, on every visit, from every colo. Measured Nov
 * 2026 with a browser's headers: /shorts sent nothing for 4 to 6 seconds
 * anywhere in the world, /explore for 1 to 2, and a profile link for 0.4 s in
 * London, 1.3 s in Mumbai and 2.8 s in Sydney, because the one API box is in
 * London.
 *
 * So the answer is kept in `caches.default`. A fresh copy answers without
 * asking; a stale one answers at once while the read is repeated behind it;
 * and with nothing held a browser waits `waitMs` at most, then gets its page
 * without the answer while the read finishes behind it for the next visitor.
 *
 * `load` resolves to the value, or `undefined` when it could not be read,
 * which is never stored. `freshSeconds` and `keepSeconds` may be functions of
 * the value, so an answer that can flip (a handle nobody has taken yet) is
 * held only briefly. A copy past `keepSeconds` is not an answer any more, but
 * for `lastSeconds` in all `onLast` still gets to see it, unless a read said
 * `null` since: what it was about is gone, and so is the copy.
 */
const EDGE_READ_FRESH_SECONDS = 300;
const EDGE_READ_KEEP_SECONDS = 86400;
const EDGE_READ_AT_HEADER = 'x-dh-read-at';
/** Longest a browser's page is held for a list it can do without. */
const BROWSER_LIST_WAIT_MS = 300;
/** Longest a browser's page is held for an "is it there?" check. */
const BROWSER_CHECK_WAIT_MS = 500;
const secondsFor = (setting, value) => (typeof setting === 'function' ? setting(value) : setting);
/** An answer that says "not there" is rechecked within a minute and never served stale. */
const NOT_THERE_SECONDS = 60;

/**
 * @template T
 * @param {{ waitUntil?: (p: Promise<unknown>) => void } | undefined} ctx
 * @param {string} name
 * @param {() => Promise<T | undefined>} load
 * @param {{ freshSeconds?: number | ((value: T) => number), keepSeconds?: number | ((value: T) => number), waitMs?: number, lastSeconds?: number, onLast?: (value: T) => void }} [hold]
 * @returns {Promise<T | undefined>}
 */
export async function edgeHeldRead(ctx, name, load, hold = {}) {
  const { freshSeconds = EDGE_READ_FRESH_SECONDS, keepSeconds = EDGE_READ_KEEP_SECONDS, waitMs = 0, lastSeconds = 0, onLast } = hold;
  const cache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
  const key = new Request(`${APP_URL}/__edge-read/${encodeURIComponent(name)}`, { method: 'GET' });
  let held;
  let ageSeconds = Infinity;
  let hit = false;
  if (cache) {
    try {
      const stored = await cache.match(key);
      if (stored) {
        held = (await stored.json()).value;
        ageSeconds = (Date.now() - Number(stored.headers.get(EDGE_READ_AT_HEADER))) / 1000;
        hit = Number.isFinite(ageSeconds);
        if (hit && lastSeconds && ageSeconds >= secondsFor(keepSeconds, held)) {
          hit = false;
          onLast(held);
        }
      }
    } catch {
      hit = false;
    }
  }
  if (hit && ageSeconds < secondsFor(freshSeconds, held)) return held;

  const read = (async () => {
    const value = await load();
    const gone = value === null && lastSeconds > 0;
    if (cache && gone) await cache.delete(key);
    const keep = value === undefined || gone ? 0 : secondsFor(keepSeconds, value);
    if (cache && keep > 0) {
      await cache.put(key, new Response(JSON.stringify({ value }), {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': `public, s-maxage=${Math.max(keep, lastSeconds)}`,
          [EDGE_READ_AT_HEADER]: String(Date.now()),
        },
      }));
    }
    return value;
  })().catch((e) => {
    console.error(`[Edge] held read ${name} failed:`, e);
    return undefined;
  });
  if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(read);

  if (hit) return held;
  if (!(waitMs > 0)) return read;
  return Promise.race([read, new Promise((resolve) => setTimeout(() => resolve(undefined), waitMs))]);
}

/**
 * The first answers of a page, sent along with it.
 *
 * A page came from around the corner and then stood empty while the phone
 * looked up api.dehub.io, connected to it and asked: four trips to London
 * before the first post, over a second from Sydney. The edge asks the moment
 * the page is asked for, over a line that is already open, and writes the
 * answer into the same document: at the top when one is held, else at the very
 * end as soon as it is there, so nothing of the page ever waits for it.
 *
 * What is sent is what everybody gets without signing in. `__firstAnswer`
 * keeps it from anyone who is signed in or in kids mode, and answers null for
 * whatever did not come, so the page asks by itself as it always did
 * (index.html, src/boot/). With a second argument members get it as well: only
 * to draw the first cards from, while their own answer is on its way.
 *
 * With nothing held, Home gets the posts that were sent some hours ago at the
 * top instead, as `__lastAnswers`: something to draw from when the API is slow.
 * A post or a profile gets its older copy only at the end, once the API gave
 * no answer at all, and never when it said that the thing is gone. The app
 * itself takes neither for an answer.
 */
const HOME_FEED_PATH = 'feed?page=1&limit=10&sortBy=createdAt&sortOrder=desc&status=all';
const HOME_BOOSTS_PATH = 'superpowers/slots';
const FIRST_ANSWER_FRESH_SECONDS = 10;
const FIRST_ANSWER_KEEP_SECONDS = 60;
const FIRST_ANSWER_LAST_SECONDS = 6 * 3600;
/** Posts of an older list that go along: enough for a screen, with some left out. */
const FIRST_ANSWER_LAST_ROWS = 4;
/** The end of the document stays open this long at most. */
const FIRST_ANSWER_TAIL_MS = 2500;
/** Back to a page from longer ago can show it from the browser's own store: then it asks anew. */
const FIRST_ANSWER_OLD_MS = 5 * 60_000;

async function publicAnswer(path) {
  const answer = await fetch(`${DEHUB_API}/${path}`, {
    headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(FIRST_ANSWER_TAIL_MS),
  });
  if (answer.ok) return answer.json();
  answer.body?.cancel().catch(() => {});
  // Gone, or not for everybody. Anything else says nothing about it.
  return [401, 403, 404, 410].includes(answer.status) ? null : undefined;
}

/** Home's posts, and the boosted post that stands on top of them. */
async function homeAnswers(ctx) {
  const [feed, boosts] = await Promise.all([publicAnswer(HOME_FEED_PATH), publicAnswer(HOME_BOOSTS_PATH).catch(() => undefined)]);
  if (!feed) return undefined;
  const top = Array.isArray(boosts?.result) && boosts.result.find((boost) => !(Date.parse(boost.endsAt) <= Date.now()));
  const boosted = top && await answerOf(`nft_info/${top.tokenId}`).catch(() => undefined);
  const rows = Array.isArray(feed.result) ? feed.result.slice(0, 3) : [];
  return {
    [HOME_FEED_PATH]: feed,
    ...(boosts && { [HOME_BOOSTS_PATH]: boosts }),
    ...boosted,
    ...await firstLinks(ctx, [...Object.values(boosted || {}).map((post) => post.result || post), ...rows]),
  };
}

/** Sites whose links get a card of their own in the app, made from more than the page's own tags. */
const OWN_CARD_HOSTS = /(?:^|\.)(?:riftn\.com|dehub\.io|x\.com|twitter\.com|youtube\.com|youtu\.be|spotify\.com|spotify\.link|polymarket\.com|kalshi\.com|snapshot\.org|snapshot\.box|defillama\.com|audius\.co|ens\.domains|ipfs\.io|dweb\.link)$|\.eth$/;
const FIRST_LINK_FRESH_SECONDS = 6 * 3600;
const FIRST_LINK_KEEP_SECONDS = 24 * 3600;

/** The link whose card stands under a post's words, picked as the app does (extractShareUrls). */
export function firstLinkOf(post) {
  if (!post || post.postType !== 'feed-simple' || post.articleBody || post.isQuotePost) return undefined;
  for (const token of String(post.description || '').split(/[\s<>]+/)) {
    const link = token.replace(/^[("'\[]+/, '').replace(/[.,;:!?)}\]"']+$/, '');
    if (!/^https?:\/\/(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:[/?#][^\s<>\u0080-\uffff]*)?$/i.test(link) || link.includes('@')) continue;
    if (Array.isArray(post.hiddenLinkPreviews) && post.hiddenLinkPreviews.includes(link)) continue;
    return OWN_CARD_HOSTS.test(new URL(link).hostname) ? undefined : link;
  }
  return undefined;
}

async function linkFound(link) {
  const answer = await fetch(`${SUPABASE_FN_BASE}/fetch-link-preview`, {
    method: 'POST', body: JSON.stringify({ url: link }), signal: AbortSignal.timeout(12000),
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
  });
  if (!answer.ok) return undefined;
  const { title, description, image, siteName, error } = await answer.json();
  return error ? undefined : { title, description, image, siteName };
}

/**
 * What the links of the first posts are about, so their cards stand there from
 * the start instead of pushing the posts below them down. Never waited for: a
 * link nobody asked about yet is there for the next visitor.
 */
async function firstLinks(ctx, posts) {
  const links = [...new Set(posts.map(firstLinkOf).filter(Boolean))];
  const found = await Promise.all(links.map((link) => edgeHeldRead(ctx, `link:${link}`, () => linkFound(link), {
    freshSeconds: FIRST_LINK_FRESH_SECONDS, keepSeconds: FIRST_LINK_KEEP_SECONDS, waitMs: 1,
  })));
  const known = links.flatMap((link, i) => (found[i] ? [[link, found[i]]] : []));
  return known.length ? { links: Object.fromEntries(known) } : {};
}

/** Nothing on it is locked, hidden or for some people only. */
export function openToAll(post) {
  const gate = post?.streamInfo || {};
  const safe = (rated) => !rated?.contentRating || rated.contentRating === 'safe' || rated.contentRating === 'general';
  return !(gate.isLockContent || gate.isPayPerView || gate.isAddBounty || post?.plansDetails?.length || post?.spoilerText || post?.isHidden
    || post?.stream?.privateLive || (post?.visibility && post.visibility !== 'public')) && safe(post) && safe(post?.stream) && safe(post?.quotedPost);
}

/** What may still be drawn of older answers: the first posts that everybody could see. */
const olderOf = (answers) => Object.fromEntries(Object.entries(answers).flatMap(([path, answer]) => {
  if (path.startsWith('nft_info/')) return openToAll(answer.result || answer) ? [[path, answer]] : [];
  // By now it can be over.
  if (path.startsWith('live/')) return [];
  if (!path.startsWith('feed?')) return [[path, answer]];
  return [[path, { ...answer, result: (answer.result || []).filter(openToAll).slice(0, FIRST_ANSWER_LAST_ROWS) }]];
}));

async function answerOf(path, read = publicAnswer(path)) {
  const value = await read;
  return value ? { [path]: value } : value;
}

/**
 * @param {{ waitUntil?: (p: Promise<unknown>) => void } | undefined} ctx
 * @param {string} name
 * @param {string[]} paths what the page is going to ask for
 * @param {() => Promise<Record<string, unknown> | null | undefined>} load `null` when it is gone, `undefined` when there was no answer
 * @returns {Promise<{ head: string, tail: Promise<string> | null }>} for the start of `<head>`, and for the end of the document.
 */
export async function firstAnswers(ctx, name, paths, load) {
  let running;
  let older = '';
  const from = Date.now();
  const held = await edgeHeldRead(ctx, `first:${name}`, () => (running = load()), {
    freshSeconds: FIRST_ANSWER_FRESH_SECONDS, keepSeconds: FIRST_ANSWER_KEEP_SECONDS, waitMs: 1,
    lastSeconds: FIRST_ANSWER_LAST_SECONDS, onLast: (answers) => { older = `__olderAnswers(${jsonLdScript(olderOf(answers))});`; },
  });
  const put = (answers) => `__firstAnswers(${jsonLdScript(answers || {})},${held ? 0 : Date.now() - from})`;
  const atOnce = held ? put(held) : name === 'home' ? older : '';
  return {
    head: `<script>(function(w,a,r){var n=w.performance.getEntriesByType("navigation")[0],old=n&&n.type==="back_forward"&&Math.abs(Date.now()-${from})>${FIRST_ANSWER_OLD_MS};`
      + `w.__firstAnswer=function(p,m){try{var s=w.localStorage;return old||!m&&s.getItem("dehub_token")||s.getItem("dhb_kids_mode")==="1"?null:a[p]||null}catch(e){return null}};`
      + `w.__firstAnswers=function(v,ms){if(ms)w.__firstAnswerWait=ms;if(v.links)w.__firstLinks=v.links;for(var p in v)r[p]?r[p](v[p]):a[p]=Promise.resolve(v[p]);for(p in r)r[p](null)};`
      + `w.__olderAnswers=function(v){if(!old)w.__lastAnswers=v};`
      + `${jsonLdScript(paths)}.forEach(function(p){a[p]=new Promise(function(f){r[p]=f})});`
      + `document.addEventListener("DOMContentLoaded",function(){w.__firstAnswers({})})})(window,{},{});${atOnce}</script>`,
    tail: held ? null : Promise.race([
      Promise.resolve(running).catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, FIRST_ANSWER_TAIL_MS)),
    ]).then((answers) => `<script>${answers === undefined && !atOnce ? older : ''}${put(answers)}</script>`),
  };
}

const postAnswers = (ctx, id) => firstAnswers(ctx, `post:${id}`, [`nft_info/${id}`], async () => {
  const answers = await answerOf(`nft_info/${id}`);
  const post = answers?.[`nft_info/${id}`];
  return post ? { ...answers, ...await firstLinks(ctx, [post.result || post]) } : answers;
});

/**
 * A live has an address of its own, the id of its stream, and that is the one in
 * the address bar while people watch. Its post has the readable one, which
 * search engines and link cards get.
 */
const LIVE_LINK = /^\/(?:app\/)?(?:post|video)\/((?=\d*[a-f])[a-f\d]{24})\/?$/i;
/** Without what happened in the room, which is hundreds of KB on a busy live. */
const livePath = (id) => `live/${id}?activities=0`;

async function liveAnswer(id) {
  const answer = await publicAnswer(livePath(id));
  if (!answer) return answer;
  const { activities: _activities, ...live } = answer.result || answer;
  return live;
}

const liveAnswers = (ctx, id) => firstAnswers(ctx, `live:${id}`, [livePath(id)], async () => {
  const live = await liveAnswer(id);
  if (!live) return live;
  const post = live.tokenId && await answerOf(`nft_info/${live.tokenId}`).catch(() => undefined);
  return { [livePath(id)]: live, ...post };
});

/** The number of a live's post: null when there is no such live or no post, undefined when there was no answer. */
const livePostNumber = (ctx, id) => edgeHeldRead(ctx, `live-post:${id}`, async () => {
  const live = await liveAnswer(id);
  return live ? (/^[1-9]\d{0,14}$/.test(String(live.tokenId)) ? String(live.tokenId) : null) : live;
}, {
  freshSeconds: (found) => (found ? POST_ID_KEEP_SECONDS : NOT_THERE_SECONDS),
  keepSeconds: (found) => (found ? POST_ID_KEEP_SECONDS : NOT_THERE_SECONDS),
});

const CODE_BY_NAME = /^\/assets\/by-name\/([\w-]{8})\/([\w~.-]+)$/;

/**
 * A code file for a browser without import maps (before 2023). Files name each
 * other without the part that changes, and everyone else's browser fills that
 * in from a list in the page (src/boot/code-names.ts). Here the same list, by
 * its id, does it: an address stands for one build and can be kept for good.
 */
async function codeByName(env, request, id, name) {
  const at = (file) => new URL(`/assets/${file}`, request.url);
  const list = await env.ASSETS.fetch(at(`names-${id}.json`));
  // A list from a build that is gone comes back as the page itself.
  const names = await list.json().catch(() => null);
  if (!names) return new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  return env.ASSETS.fetch(new Request(at(Object.hasOwn(names, name) ? names[name] : name), request));
}

/** `shell`, with its first answers in it. */
export async function withFirstAnswers(ctx, shell, first) {
  if (!first || !shell.ok || !shell.body) return shell;
  const { head, tail } = await first;
  const headers = new Headers(shell.headers);
  for (const name of ['Content-Length', 'Content-Encoding', 'ETag']) headers.delete(name);
  const { readable, writable } = new TransformStream();
  const send = (async () => {
    const writer = writable.getWriter();
    const bytes = new TextEncoder();
    const text = new TextDecoder('latin1');
    const joined = (...parts) => {
      const all = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
      parts.reduce((at, part) => { all.set(part, at); return at + part.length; }, 0);
      return all;
    };
    let start = new Uint8Array(0);
    let placed = false;
    const reader = shell.body.getReader();
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      if (!start) { await writer.write(part.value); continue; }
      start = joined(start, part.value);
      const end = text.decode(start.subarray(0, 4096)).indexOf('<head>') + 6;
      placed = end > 5;
      if (!placed && start.length < 4096) continue;
      await writer.write(placed ? joined(start.subarray(0, end), bytes.encode(head), start.subarray(end)) : start);
      start = null;
    }
    if (start) await writer.write(start);
    if (placed && tail) await writer.write(bytes.encode(await tail));
    await writer.close();
  })().catch(() => { /* The visitor left. */ });
  if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(send);
  return new Response(readable, { status: shell.status, headers });
}

// The standby copy of riftn.com on the DigitalOcean server (ops/STANDBY.md)
// needs its own certificate so it can take over if Cloudflare goes down.
// Let's Encrypt checks riftn.com/.well-known/acme-challenge/<token>, which
// lands here while riftn.com runs on this Worker, so pass those requests to
// the server's challenge folder (dehub.io port 80 is that same server).
function standbyAcmeChallenge(request) {
  const url = new URL(request.url);
  if (url.hostname !== 'riftn.com' && url.hostname !== 'www.riftn.com') return null;
  const match = /^\/\.well-known\/acme-challenge\/([A-Za-z0-9_-]{16,128})$/.exec(url.pathname);
  if (!match || request.method !== 'GET') return null;
  return fetch(`http://dehub.io/.well-known/acme-challenge/${match[1]}`, { redirect: 'manual' });
}

/**
 * /stream/<id> was a video's address on the old site. Google and old links
 * still arrive on it, and it was answering as an empty noindex page, so
 * everything those links had earned stopped there. The id is the post's
 * number, so it moves to the post for good.
 */
export function legacyStreamRedirect(request) {
  const url = new URL(request.url);
  if (url.hostname !== 'riftn.com' && url.hostname !== 'www.riftn.com') return null;
  const match = /^\/stream\/(\d{1,9})\/?$/.exec(url.pathname);
  if (!match || (request.method !== 'GET' && request.method !== 'HEAD')) return null;
  return new Response(null, { status: 301, headers: { Location: `${APP_URL}/app/post/${match[1]}` } });
}

const INITIAL_PUBLIC_ROUTES = new Set([
  '/feedback',
  '/buy', '/compare', '/creators', '/dehub-app', '/docs', '/explore', '/pricing', '/shorts', '/stream', '/tv', '/videos',
]);

const PAGE_META_TAGS = /<title>[^<]*<\/title>|<meta\b[^>]*(?:name|property)="(?:description|robots|og:[^"]+|twitter:[^"]+)"[^>]*>|<link\b[^>]*(?:rel="canonical"|hreflang="[^"]+")[^>]*>/gi;

const NO_SCRIPT_STYLE = '<noscript><style>#root>.bskel,#root+noscript{display:none}</style></noscript>';

/** The public slug the edge already resolved, for the app to ask for the post
 *  at once. Viewer permissions and media still come from the normal
 *  authenticated request. */
function postHint(post) {
  return post && /^[a-z0-9-]{1,121}$/.test(post.slug) && /^[1-9]\d{0,14}$/.test(post.id)
    ? '<meta name="riftn-post" content="' + post.slug + ':' + post.id + '">' : '';
}

/** What a prerendered page adds to the app's own document. */
function publicContentParts(page, showThread) {
  const head = page.match(/<head>([\s\S]*?)<\/head>/i)?.[1] || '';
  const metadata = (head.match(PAGE_META_TAGS) || []).join('\n');
  const graph = [...head.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)]
    .flatMap(([, source]) => {
      try { const node = JSON.parse(source); return node['@graph'] || [node]; } catch { return []; }
    });
  const jsonLd = graph.length
    ? '<script id="seo-jsonld" type="application/ld+json">' +
      jsonLdScript({ '@context': 'https://schema.org', '@graph': graph }) + '</script>'
    : '';
  const content = page.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1] || '';
  const style = `<style>#root .edge-public-content{box-sizing:border-box;max-width:74ch;margin:0 auto;padding:2rem 1rem;color:var(--boot-fg,CanvasText);background:var(--boot-bg,Canvas);line-height:1.55;overflow-wrap:anywhere}#root .edge-public-content img{max-width:100%;height:auto}#root .edge-public-content .dh-cta{display:none}
#root .edge-public-content .dh-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}
#root .edge-public-content .dh-head img{width:auto;height:26px}
#root .edge-public-content .dh-watch-player{display:block;width:100%;aspect-ratio:16/9;max-height:70vh;object-fit:contain;background:#000;border-radius:16px}
#root .edge-public-content h1{font-size:1.25rem;line-height:1.25;margin:8px 0}
</style>` + watchPlayerStyle(content);
  // The app paints its own first screen on every one of these pages. Drawn
  // in the open, the readable page sat there as plain text until the app
  // started and then swapped for a different layout. It stays as the
  // fallback for browsers without JavaScript, with its metadata in the head.
  const readable = showThread ? content.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '') : content;
  const body = '<noscript><div class="edge-public-content">' + readable + '</div></noscript>';
  return { graph, metadata, jsonLd, body, style };
}

async function withInitialPublicContent(shell, page, pageStatus, showThread = false, pageHeaders, resolvedPost = null) {
  if (!shell.ok || !shell.headers.get('Content-Type')?.includes('text/html')) return shell;
  const html = await shell.text();
  const root = '<div id="root">';
  if (!html.includes(root)) return new Response(html, shell);
  const { graph, metadata, jsonLd, body, style } = publicContentParts(page, showThread);
  const hint = pageStatus === 200 && showThread ? postHint(resolvedPost) : '';
  // Start the same fetch as BlogPost during HTML parsing, before the app boots.
  const article = graph.find(node => node?.['@type'] === 'BlogPosting');
  const slug = !/<html\b[^>]*lang="(?!en")/i.test(page) &&
    article?.['@id']?.match(/^https:\/\/riftn\.com\/guides\/([a-z0-9-]+)#article$/)?.[1];
  const preload = slug ? '<link rel="preload" as="fetch" crossorigin href="/blog-content/' + slug + '.json">' : '';
  // Match BlogPostBody's candidates. Insert after the viewport so mobile
  // browsers choose the same file when the banner mounts.
  const hero = slug && article.image?.[1]?.url?.match(/^https:\/\/riftn\.com(\/media\/[a-z0-9_./-]+\.(?:jpe?g|png))$/i)?.[1];
  const candidates = hero && [480, 736, 1100, 1440].map(width =>
    'https://origin.dehub.io/cdn-cgi/image/format=auto,quality=80,width=' + width + '/https://dehub.io' + hero + ' ' + width + 'w'
  ).join(', ');
  const heroHint = candidates ? '<link rel="preload" as="image" fetchpriority="high" imagesrcset="' +
    candidates + '" imagesizes="(min-width: 896px) 896px, 100vw">' : '';
  const meta = hint + preload + metadata + jsonLd;
  const language = page.match(/<html\b[^>]*\blang="([^"]+)"/i)?.[1];
  const result = html.replace(PAGE_META_TAGS, '')
    .replace(/<meta\b[^>]*\bname=["']viewport["'][^>]*>/i, tag => tag + heroHint)
    .replace('<head>', () => '<head>' + meta + style + NO_SCRIPT_STYLE)
    .replace(/<html\b[^>]*>/i, tag => language ? tag.replace(/\blang="[^"]*"/i, 'lang="' + language + '"') : tag)
    .replace(root, () => root + body);
  const response = new Response(result, { status: pageStatus, headers: shell.headers });
  for (const name of ['Content-Length', 'Content-Encoding', 'ETag']) response.headers.delete(name);
  response.headers.append('Vary', 'User-Agent');
  for (const name of ['X-Robots-Tag', 'tdm-reservation', 'Content-Signal']) {
    if (pageHeaders?.has(name)) response.headers.set(name, pageHeaders.get(name));
  }
  if (pageStatus === 404 || pageStatus === 410) response.headers.set('X-Robots-Tag', 'noindex');
  return response;
}

/**
 * A post's readable page for someone in a browser, held at the edge.
 *
 * The app draws the post itself. What this page adds is the title, the share
 * card and the words for readers without JavaScript, and every visit waited
 * for all of it before the first byte left: 0.6 to 1.3 s on a post's address
 * against 0.05 s on Home (Dec 25 2026). So it is held for five minutes, then
 * served while it is built again. With nothing held the app leaves at once,
 * and the page follows at the end of the same answer.
 */
const POST_ID_FRESH_SECONDS = 6 * 60 * 60;
const POST_ID_KEEP_SECONDS = 7 * 86400;
const POST_PAGE_FRESH_SECONDS = 300;
/** Kept no longer than this, so a post taken down doesn't linger. */
const POST_PAGE_KEEP_SECONDS = 3600;
/** The app starts when its document ends, so a slow page gives up its place. */
const POST_PAGE_TAIL_MS = 1500;
const POST_PAGE_HEADER = 'x-dh-post-page';

/** The finished page as data, for `heldPostDocument` to keep. */
function postPageData(html, status, headers, post) {
  const kept = {};
  for (const name of ['X-Robots-Tag', 'tdm-reservation', 'Content-Signal']) {
    if (headers.has(name)) kept[name] = headers.get(name);
  }
  return Response.json({ html, status, headers: kept, post, live: headers.get(POST_PAGE_HEADER) === 'live' }, { headers: { [POST_PAGE_HEADER]: '1' } });
}

/**
 * @param {{ waitUntil?: (p: Promise<unknown>) => void } | undefined} ctx
 * @param {{ url: URL, slug?: string, number?: string, shell: () => Promise<Response>, render: () => Promise<Response> }} post
 * @returns {Promise<Response | null>} null when the slug has no known post, for the caller to answer.
 */
export async function heldPostDocument(ctx, { url, slug, number, shell, render }) {
  const id = number || await edgeHeldRead(ctx, `post-id:${slug}`, () => resolveArticleSlugTokenId(slug, 1500), {
    freshSeconds: (found) => (found ? POST_ID_FRESH_SECONDS : NOT_THERE_SECONDS),
    keepSeconds: (found) => (found ? POST_ID_KEEP_SECONDS : NOT_THERE_SECONDS),
    waitMs: BROWSER_CHECK_WAIT_MS,
  });
  if (!id) return null;
  const first = postAnswers(ctx, id);
  let building;
  const page = await edgeHeldRead(ctx, `post-page:${url.host}/${slug || '#' + number}?${requestedLocale(url) || ''}`, () => {
    building = render().then(async (answer) => {
      if (answer.headers.get(POST_PAGE_HEADER)) return answer.json();
      if (answer.status === 301) return { status: 301, location: answer.headers.get('Location') };
      // The app without a page beside it: a post that is not for everyone.
      return answer.status === 200 ? { status: 200 } : undefined;
    });
    return building;
  }, {
    freshSeconds: (held) => (held.status === 200 ? POST_PAGE_FRESH_SECONDS : NOT_THERE_SECONDS),
    keepSeconds: (held) => (held.live ? 0 : held.status === 200 ? POST_PAGE_KEEP_SECONDS : NOT_THERE_SECONDS),
    waitMs: 1,
  });
  if (page?.location) {
    const to = new URL(page.location);
    to.search = url.search;
    return new Response(null, { status: 301, headers: { Location: to.href } });
  }
  if (page?.html) return withFirstAnswers(ctx, await withInitialPublicContent(await shell(), page.html, page.status, true, new Headers(page.headers), page.post), first);
  const answer = await shell();
  if (page || !answer.ok || !answer.body) return answer;
  return withPublicContentAfter(ctx, answer, building, { slug, id }, await first);
}

/** The app now, its readable page at the end of the same document. */
async function withPublicContentAfter(ctx, shell, building, post, first) {
  const html = await shell.text();
  const headers = new Headers(shell.headers);
  for (const name of ['Content-Length', 'Content-Encoding', 'ETag']) headers.delete(name);
  headers.append('Vary', 'User-Agent');
  const end = html.lastIndexOf('</body>');
  if (end < 0) return new Response(html, { status: shell.status, headers });
  // The site's own title and card would be read first, so they wait with the
  // page and only go in when it doesn't come. The boot script reads robots.
  const own = [];
  const start = html.slice(0, end)
    .replace(PAGE_META_TAGS, (tag) => (/["']robots["']/i.test(tag) ? tag : (own.push(tag), '')))
    .replace('<head>', () => '<head>' + first.head + postHint(post) + NO_SCRIPT_STYLE);
  const { readable, writable } = new TransformStream();
  const send = (async () => {
    const writer = writable.getWriter();
    const bytes = new TextEncoder();
    await writer.write(bytes.encode(start));
    // Whichever is there first goes first.
    const answered = first.tail?.then((script) => writer.write(bytes.encode(script)));
    const page = await Promise.race([
      Promise.resolve(building).catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, POST_PAGE_TAIL_MS)),
    ]);
    const parts = page?.html && publicContentParts(page.html, true);
    // It stands beside #root here, not in it.
    const after = parts ? parts.metadata + parts.jsonLd + parts.style.replaceAll('#root ', 'body ') + parts.body : own.join('\n');
    await answered;
    await writer.write(bytes.encode(after + html.slice(end)));
    await writer.close();
  })().catch(() => { /* The visitor left. */ });
  if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(send);
  return new Response(readable, { status: shell.status, headers });
}

async function handleRequest(request, env, ctx, postPageOnly = false) {
  const acme = standbyAcmeChallenge(request);
  if (acme) return acme;
  const aiRefusal = aiTrainingBotRefusal(request);
  if (aiRefusal) return aiRefusal;
  const legacyStream = legacyStreamRedirect(request);
  if (legacyStream) return legacyStream;
  const visitorIp = edgeVisitorIp(request);
  const maintenance = await edgeMaintenanceResponse(request, env);
  if (maintenance) return maintenance;
  const cardUrl = new URL(request.url);
  if (cardUrl.origin === APP_URL && /^\/_og\/x-card\/v[12]\.jpg$/.test(cardUrl.pathname) && ['GET', 'HEAD'].includes(request.method)) {
    return xCardAsset(cardUrl, env);
  }
  if (isAccountMcpRoute(new URL(request.url).pathname)) return handleAccountMcp(canonicalOriginRequest(request), env, ctx);
  if (new URL(request.url).pathname.startsWith('/api/editor/presence/')) {
    return handleEditorPresence(canonicalOriginRequest(request), env);
  }
  if (new URL(request.url).pathname === '/api/work/receipt') {
    return handleWorkReceipt(request, env);
  }
  // Scripts reading pages, relays and feeds: 120 requests a minute per address.
  if (isScriptedClientUa(request.headers.get('User-Agent')) && !new URL(request.url).pathname.startsWith('/assets/')) {
    const limited = await edgeRateLimited(env, 'RL_SCRIPTED_CLIENTS', visitorIp, 'script');
    if (limited) return limited;
  }
  request = canonicalOriginRequest(request);
  const url = new URL(request.url);
  const pathname = url.pathname;
  if (url.origin === APP_URL && pathname.startsWith('/explore/archive/') && ['GET', 'HEAD'].includes(request.method)) {
    return publicArchive(url, request.method, profileListed);
  }
  let replyPreview = null;
  let thinPost = false;
  // Detail and remix pages use numeric IDs, even when shared from a readable post URL.
  const child = pathname.match(/^\/(?:app\/)?post\/([a-z0-9-]+)\/(info|duets|reactions)\/?$/i);
  if (child && articleSlugOf('/app/post/' + child[1]) && ['GET', 'HEAD'].includes(request.method)) {
    const token = await resolveArticleSlugTokenId(child[1].toLowerCase());
    if (token) return new Response(null, { status: 302, headers: {
      Location: `${APP_URL}/app/post/${token}/${child[2].toLowerCase()}${url.search}`, 'Cache-Control': 'no-store',
    } });
    return new Response(null, { status: token === null ? 404 : 503, headers: { 'Cache-Control': 'no-store' } });
  }
  // A creator's own address for a post, riftn.com/<handle>/<title>. The API
  // finds that creator's post with the title (theirs may carry a number when
  // someone used the title first), follows old usernames after a rename, and
  // falls back to the title alone. It answers with a 301 to the one canonical
  // /app/post/<slug>, so search engines never see two copies. Anything it does
  // not know falls through to the profile handling below.
  const handlePost = pathname.match(/^\/@?([a-z0-9_.-]{1,40})\/([a-z0-9][a-z0-9-]{0,120})\/?$/i);
  // Our own files in a folder (Binary Metal's renderer, the light TV page) are
  // nobody's post, and must open while the API is slow or down.
  if (handlePost && !/^(?:binary-metal|tv-lite)$/i.test(handlePost[1])
    && ['GET', 'HEAD'].includes(request.method) && /[a-z]/i.test(handlePost[2])
    && couldBeProfileSegment(handlePost[1].toLowerCase(), SYSTEM_ROUTES) && handlePost[2].toLowerCase() !== 'live' && !YEAR_PAGE.test(pathname)) {
    const target = await resolveHandlePostLink(handlePost[1], handlePost[2].toLowerCase());
    if (target) return new Response(null, { status: 301, headers: {
      Location: `${APP_URL}/app/post/${encodeURIComponent(target)}${url.search}`, 'Cache-Control': 'public, max-age=300',
    } });
  }
  const liveHandle = pathname.match(/^\/@([a-z0-9_.-]{1,64})\/live\/?$/i);
  if (liveHandle && ['GET', 'HEAD'].includes(request.method)) {
    const account = await fetchAccountInfo(liveHandle[1]);
    const rows = account && await fetchFeedRows('minter=' + encodeURIComponent(account.address), 24);
    const current = rows?.find(row => publicThreadAllowed(row) && liveShareState(row) === 'live' &&
      String(row.minter).toLowerCase() === account.address.toLowerCase());
    const key = current && (/^[a-z0-9-]+$/i.test(current.articleSlug || '') ? current.articleSlug : current.tokenId);
    const target = key ? '/app/post/' + encodeURIComponent(key) : '/@' + liveHandle[1];
    return new Response(null, { status: 302, headers: { Location: APP_URL + target + url.search, 'Cache-Control': 'no-store' } });
  }
  const broadcastDashboard = await serveBroadcastDashboard(request, env, url);
  if (broadcastDashboard) return broadcastDashboard;
  const handoff = handleDomainHandoff(url);
  if (handoff) return handoff;
  // Video and audio files need byte ranges or Safari will not play them.
  if ((request.method === 'GET' || request.method === 'HEAD') && isMediaPath(pathname)) {
    return serveMediaWithRanges(request, env, pathname);
  }
  if (pathname.startsWith('/locale-pages/')) {
    const asset = await serveLocaleAsset(request, env);
    if (asset) return asset;
  }

  // Mirror hosts (staging, previews, aliases) serve identical content and
  // must not index as duplicates of dehub.io.
  const isCanonicalHost = url.hostname === 'riftn.com';
  const initialPath = canonicalizePath(pathname).replace(/\/+$/, '') || '/';
  const isDocsDocument = initialPath === '/docs' || /^\/(?:docs|guides)\//.test(initialPath);
  const postDocument = /^\/app\/post\/[a-z0-9-]+\/?$/i.test(pathname);
  // Link readers commonly send */* or omit Accept. Keep explicit API requests
  // and the separate post visibility path out of this document fallback.
  const accept = request.headers.get('Accept')?.trim();
  const publicReadingPage = isDocsDocument || ['/pricing', '/stream', '/compare', '/tv'].includes(initialPath);
  const browserPublicDocument = request.method === 'GET' &&
    (accept?.includes('text/html') || (publicReadingPage && (!accept || accept === '*/*'))) &&
    !isCrawlerUa(request.headers.get('User-Agent') || '') && url.searchParams.get(APP_ESCAPE_PARAM) !== '1' &&
    !url.searchParams.has('q') && (INITIAL_PUBLIC_ROUTES.has(initialPath) || isDocsDocument || postDocument);
  // Every prerendered response passes through here, which makes it the one
  // place that can put the site's own look on all of them — the pages built
  // in this file and the ones proxied from the ssr-seo function alike.
  // guardNext() (the React SPA, which already has the look) deliberately
  // does not.
  const guard = async (resp, searchPost = '', searchHandle = '', stream = false) => {
    if (!isCanonicalHost) resp.headers.set('X-Robots-Tag', 'noindex');
    if (!(resp.headers.get('Content-Type') || '').includes('text/html')) return resp;
    let html = stylePrerendered(await resp.text());
    // The proxied pages still carry the request board's old address in the
    // nav on every post and profile, one redirect short of the page.
    html = html.replaceAll(`<a href="${APP_URL}/app/features">Features</a>`, `<a href="${APP_URL}/build">Build</a>`);
    const route = canonicalizePath(pathname).replace(/^\/docs\/blog\//, '/guides/');
    let catalogPage = false;
    // A canonical with a query of its own is one item under the route, such as
    // a single request on /build. The route's translations are not of it.
    const itemPage = /<link rel="canonical" href="[^"]*\?/i.test(html);
    if (resp.status === 200) {
      const table = await seoI18nTable(env, request.url);
      if (table[route]) catalogPage = true;
      if (table[route] && !itemPage) {
        const redirect = unservedLocaleRedirect(url, route, table);
        if (redirect) return new Response(null, { status: 301, headers: { Location: redirect } });
        const lang = requestedLocale(url);
        const row = lang && table[route][lang];
        if (row?.asset) {
          const asset = await env.ASSETS.fetch(new URL(row.asset, request.url), { headers: { Accept: 'application/json' } });
          if (!asset.ok) return new Response('Translated page temporarily unavailable', { status: 503, headers: { 'Retry-After': '60', 'Cache-Control': 'no-store' } });
          const page = { ...row, ...await asset.json() };
          if (typeof page.body === 'string') page.body = renderLocaleBody(route, page.body);
          html = localizePage(html, route, lang, { ...table, [route]: { ...table[route], [lang]: page } });
        } else html = localizePage(html, route, lang, table);
      }
    }
    const pageHeaders = new Headers(resp.headers);
    if (resp.status === 200 && !NOINDEX_META.test(html) && !pageHeaders.get('X-Robots-Tag')?.includes('noindex')) {
      const language = html.match(/<html[^>]* lang="([^"]+)"/i)?.[1] || 'en';
      html = searchDocument(html, route, language, searchPost, searchHandle, stream, catalogPage);
      if (route === '/tv') {
        html = html.replace('</h1>', () => '</h1>' + tvViewingHelp(language));
      }
      if (route === DEHUB_APP_PAGE.path) {
        const guide = riftnStoreGuide(language);
        html = html
          .replace('</h1>', () => `</h1><p>${escHtml(guide.lookup)}</p>`)
          .replace('</ul>', () => `</ul><h2>${escHtml(guide.question)}</h2><p>${escHtml(guide.answer)}</p>`);
      }
      if (replyPreview) {
        html = html.replace(/<title>[^<]*<\/title>/i, () => '<title>' + escHtml(replyPreview.title) + '</title>');
        html = html.replace(/(<meta (?:property|name)="(?:og|twitter):(title|description|url)" content=")[^"]*"/gi,
          (_, before, key) => before + escFnAttr(replyPreview[key.toLowerCase()]) + '"');
      }
      // Bing reports nonstandard fields in robots.txt as syntax errors.
      // Keep the signal local to public pages and respect creator reservations.
      if (!pageHeaders.has('Content-Signal') && pageHeaders.get('tdm-reservation') !== '1' &&
          !/noai|noimageai/i.test(pageHeaders.get('X-Robots-Tag') || '') &&
          !/<meta\b[^>]*\bcontent=["'][^"']*(?:noai|noimageai)/i.test(html)) {
        pageHeaders.set('Content-Signal', 'search=yes, ai-input=yes, ai-train=yes');
      }
      // After the share cards above, which a withheld page does without.
      if (thinPost) html = noindexPage(html);
    }
    // The translated TV pages also carry the original download in their
    // saved HTML. Resolve both the page link and structured data here.
    if (route === '/tv-app') {
      html = html.replaceAll(MARKETING_PAGES['tv-app'].jsonLdExtra.significantLink, TV_APK_URL);
    }
    if (route === '/compare' && !requestedLocale(url)) {
      html = englishComparePage(html);
    }
    const proposal = '/app/governance/1';
    const guide = '/guides/is-riftn-the-same-as-dehub';
    const arcadeDiscussion = '/build?feature=953dd3bf-a34c-4ad6-b466-fd0c30ac7b12';
    const tr = requestedLocale(url) === 'tr';
    let related;
    if (route === '/docs/contact' && !requestedLocale(url)) related = ['/feedback', feedbackPage.heading];
    if (route === '/tv') {
      const path = '/guides/how-to-watch-free-live-tv-online-2026';
      const lang = requestedLocale(url) || 'en';
      const catalog = await seoI18nTable(env, request.url);
      const label = catalog[path]?.[lang]?.h1;
      if (label || lang === 'en') {
        related = [localizedUrl(path, lang).slice(APP_URL.length), label || 'How to watch free live TV online'];
      }
    }
    if ([guide, '/app/communities/dehub'].includes(route)) related = [proposal, 'Why did the community vote to rename DeHub?'];
    if (route === proposal) related = [guide, 'What changed when DeHub became Riftn?'];
    if (route === '/arcade/gods-eye') related = ['/build?feature=4c8cc200-e8a9-4b4e-a7e8-a7cadb4309f7', tr ? 'C\u00fczdan bakiyemi nas\u0131l gizlerim?' : 'How can I hide my wallet balance?'];
    if (route === '/arcade') related = [arcadeDiscussion, tr ? 'Topluluk oyun salonunda hangi yar\u0131\u015fmalar\u0131 istedi?' : 'Which daily arcade competitions did the community request?'];
    if (route === '/build' && url.searchParams.get('feature') === '4c8cc200-e8a9-4b4e-a7e8-a7cadb4309f7') related = ['/arcade/gods-eye', "View the privacy controls in God's Eye"];
    if (route === '/build' && url.searchParams.get('feature') === arcadeDiscussion.split('=')[1]) related = ['/arcade', 'Play the community arcade games'];
    if (related && resp.status === 200) {
      const link = '<p class="dh-related"><a href="' + APP_URL + related[0] + '">' + escHtml(related[1]) + '</a></p>';
      html = html.replace(/<\/(main|article|body)>/i, match => link + match);
    }
    if (resp.status === 200 && !url.searchParams.has('feature')) {
      const table = await seoI18nTable(env, request.url);
      const lang = requestedLocale(url);
      const guides = sectionGuidesHtml(route, lang, table);
      const languages = catalogPage && !itemPage && !NOINDEX_META.test(html)
        ? servedLocales(route, table).filter(code => !table[route][code].readerOnly)
        : [];
      const links = guides + discoveryLinks(route) + languageLinks(route, languages, lang);
      if (links) html = html.replace(/<\/(main|body)>/i, match => links + match);
    }
    if (browserPublicDocument && (resp.status === 200 || resp.status === 404 || resp.status === 410)) {
      if (!(postDocument && Number(url.searchParams.get('replies')) > 0)) {
        const post = searchPost && articleSlugOf(pathname) ? { slug: articleSlugOf(pathname), id: searchPost } : null;
        if (postPageOnly) return postPageData(html, resp.status, pageHeaders, post);
        return withInitialPublicContent(await guardNext(), html, resp.status, postDocument, pageHeaders, post);
      }
      html = html.replace(/<script\b(?![^>]*application\/ld\+json)[^>]*>[\s\S]*?<\/script>/gi, '');
    }
    return new Response(html, {
      status: resp.status,
      headers: pageHeaders,
    });
  };
  // Response.redirect() headers are immutable — build redirects by hand so
  // guard() can still stamp mirror hosts.
  const redirect301 = (to) => guard(new Response(null, { status: 301, headers: { Location: to } }));

  // Supabase relay, ahead of the www → apex 301: a redirected POST would lose
  // its method and body, and the client uses whichever app host it is on.
  if (url.protocol === 'https:' && isSupabaseRelayRequest(url)) {
    return proxySupabaseRequest(request);
  }

  // Alias hosts → apex, path + query preserved; wrangler.jsonc routes bind
  // these hosts to this worker so the 301 is served at the edge with no
  // origin behind it. Covers www.dehub.io and every dehub.net host — the
  // dehub.net zone moved into this Cloudflare account in July 2026, and
  // these are the SEO domain-move redirects.
  // Retired dehub.net subdomains. Each was a separate site with its own URL
  // space, so carrying the path across lands on a dehub.io path that does not
  // exist — and because /:username is the SPA's catch-all, every one of them
  // resolved 200 on a "no such user" screen. That is a soft 404: Google passes
  // no equity through it. Send each subdomain to its nearest live successor
  // instead. A blanket redirect to "/" would be read as a soft 404 too, so the
  // targets are real pages, checked against the SEO tables above.
  //
  // dapps, beta-stream and raffle are mapped here for the day their DNS comes
  // back: all three are in the Wayback index and none of them resolves today,
  // and the *.dehub.net route cannot fire without a proxied record on the zone.
  // The mapping is the cheap half; the DNS record is the other half.
  const RETIRED_SUBDOMAIN_TARGETS = {
    arcade: '/arcade',
    games: '/arcade',
    staking: '/stake',
    bridge: '/buy',
    stream: '/videos',
    'beta-stream': '/videos',
    dapps: '/build',
    raffle: '/arcade',
  };
  // Apex paths from the pre-Angular dehub.net site with no dehub.io twin. The
  // path-preserving 301 dropped each one on the /:username catch-all: six of
  // them 404, and /staking and /ppv did something worse — they resolved as
  // indexable, self-canonical "@staking" / "@ppv" profile pages, a soft 404
  // Google keeps in the index and shows for brand queries. Every target below
  // is a real page that renders its own meta.
  const LEGACY_NET_PATHS = {
    '/t.me/dehubofficial': SPA_REDIRECTS['/t.me/dehubofficial'],
    '/staking': '/stake',
    '/claim': '/stake',
    '/buy': '/docs/token/where-to-buy',
    '/swap': '/docs/token/where-to-buy',
    '/careers': '/jobs',
    '/tournaments': '/arcade',
    '/prize-draw': '/arcade',
    '/ppv': '/videos',
    // Old dApp landers still linked from third-party listings. /stream goes
    // where the stream subdomain and /web/stream already go; /prediction was
    // a price-prediction game, so it lands with the other games.
    '/games': '/arcade',
    '/stream': '/videos',
    '/prediction': '/arcade',
    '/ad-free': '/premium',
  };
  // /web/* is the pre-Angular site chrome, still in Google's index. Flattening
  // the lot onto "/" reads as a soft 404 and throws away the best links the old
  // domain ever earned: /web/news/* are the GQ, Yahoo Finance, Entrepreneur and
  // Investing.com write-ups, and /docs/featured-in is precisely that page.
  // Ordered longest-prefix-first — /web/legal/careers must beat /web/legal.
  const LEGACY_WEB_PREFIXES = [
    ['/web/legal/privacy', '/docs/privacy'],
    ['/web/legal/terms', '/docs/terms'],
    ['/web/legal/careers', '/jobs'],
    ['/web/news', '/docs/featured-in'],
    ['/web/learn', '/docs'],
    ['/web/shop', '/stores'],
    ['/web/stream', '/videos'],
    ['/web/game', '/arcade'],
  ];
  // stream-api is not retired in the same sense: the v1 stream contracts carry
  // https://stream-api.dehub.net/nfts/nft_metadata/<id> on-chain as their
  // tokenURIPrefix across four chains, changeable only with a per-chain
  // setTokenURIPrefix tx. The origin behind that DNS record is dead, so the
  // catch-all 301 was handing wallets and marketplaces the SPA shell — 200
  // text/html where JSON was promised, and nothing 404s so nothing flagged it.
  // Re-point it at the live route: costs no on-chain transaction, and it starts
  // serving real metadata the moment the backend's nft_metadata handler stops
  // throwing (it currently answers {} or 500 — separate repo, separate fix).
  const NFT_METADATA_PATH = /^\/nfts\/nft_metadata\/([^/]+)$/;
  // SendGrid's link-branding, click-tracking and unsubscribe hosts are CNAMEs
  // on this zone and they are proxied, so *.dehub.net/* swallowed them too:
  // every tracked link in an outbound email 301'd to the homepage, which kills
  // the CTA and every campaign's attribution with it. Pass them through to
  // their own origin untouched — this is the one class of alias host on the
  // zone that is not part of the domain move.
  const MAIL_HOSTS = /^(?:\d+|em\d+|url\d+|s\d+\._domainkey)$/;
  // legacy.dehub.io is the pre-2026 app, and its DNS record has been deleted —
  // the host is NXDOMAIN. Google still holds ~300 of its URLs and now records a
  // fetch failure against each one; because this is a sc-domain: property they
  // are counted against dehub.io itself, which is where the 42 "Server error
  // (5xx)" and all 219 "Duplicate without user-selected canonical" pages in the
  // 2026-09-16 index report came from. Exactly the dapps/beta-stream/raffle
  // situation on dehub.net: the mapping is the cheap half, the proxied DNS
  // record is the other half, and the route cannot fire without it.
  //
  // Usernames carried across the rebuild unchanged — all twelve in the indexed
  // sample resolve as real dehub.io profiles — so the default is the
  // path-preserving 301 that makes a domain move work, and /stream/<id> has a
  // live twin too. Only /live/<objectid> has no successor.
  const LEGACY_IO_PREFIXES = [['/live', '/videos']];
  const aliasHost = url.hostname;
  // Chat embeds are anonymous and may be loaded inside a third-party frame,
  // where the login handoff document cannot run.
  if (aliasHost === 'dehub.io' && (request.method === 'GET' || request.method === 'HEAD') && chatEmbedRoute(url.pathname)) {
    return new Response(null, { status: 301, headers: { Location: `https://riftn.com${url.pathname}${url.search}`, 'Cache-Control': 'public, max-age=3600' } });
  }
  if (aliasHost === 'legacy.dehub.io') {
    const cleanPath = url.pathname.replace(/\/+$/, '') || '/';
    const p = cleanPath.toLowerCase();
    const mapped = LEGACY_IO_PREFIXES.find(([from]) => p === from || p.startsWith(`${from}/`));
    // The query is dropped on purpose. ?tab=user-activity, ?tab=video and
    // ?type=latest are legacy view state with no meaning on dehub.io, and
    // carrying them through would mint one duplicate URL per tab out of a
    // redirect whose whole job is to collapse them onto one page.
    const target = `https://riftn.com${mapped ? mapped[1] : cleanPath}`;
    // Raw 301, deliberately not through guard() — see the block below: noindex
    // on a domain-move redirect risks suppressing the equity transfer.
    return new Response(null, { status: 301, headers: { Location: target } });
  }
  // dehub.io moved to riftn.com (November 2026). A browser navigation goes
  // through dehub.io/_handoff-out, which carries this browser's login,
  // settings and any unsecured wallet across before continuing to the same
  // path on riftn.com (server/domain-handoff.js). Crawlers and apps, which
  // send no Sec-Fetch-Mode, get a plain path-preserving 301. Machine-facing
  // paths and in-page fetches keep answering here: installed apps, app-link
  // verifiers and tabs still open on dehub.io call them.
  if (aliasHost === 'dehub.io' && (request.method === 'GET' || request.method === 'HEAD') && !isEmbeddedWebView(request)) {
    const fetchMode = request.headers.get('Sec-Fetch-Mode');
    const keep = DEHUB_IO_KEEP_PATHS.some((re) => re.test(url.pathname));
    // Sitemaps answer here with the old addresses (see oldAddressSitemap).
    if (!keep && OLD_ADDRESS_SITEMAP_PATH.test(url.pathname)) {
      return oldAddressSitemap(request, env, ctx, url.pathname);
    }
    // A search crawler always gets the permanent 301, whatever fetch headers
    // it sends. Crawlers that start sending browser-style Sec-Fetch-Mode would
    // otherwise land on the noindex hand-off page through a 302, and the
    // ranking would never move to riftn.com.
    if (!keep && isSearchBotUa(request.headers.get('User-Agent'))) {
      return new Response(null, { status: 301, headers: { Location: `https://riftn.com${url.pathname}${url.search}`, 'Cache-Control': 'public, max-age=3600' } });
    }
    if (!keep && fetchMode === 'navigate') {
      return new Response(null, {
        status: 302,
        headers: { Location: `/_handoff-out?next=${encodeURIComponent(`${url.pathname}${url.search}`)}`, 'Cache-Control': 'no-store' },
      });
    }
    if (!keep && fetchMode === null) {
      return new Response(null, { status: 301, headers: { Location: `https://riftn.com${url.pathname}${url.search}`, 'Cache-Control': 'public, max-age=3600' } });
    }
  }

  // "Copy code" in our sign-in emails. Ahead of the www redirect because the
  // emails link to www: the Android app claims every riftn.com link and would
  // open instead. The code sits after the #, so it never reaches us, and the
  // policy lets the page run its own script and contact nobody.
  const copyCodePage = /^\/auth\/copy-code(\.html|\.js)?$/.exec(url.pathname);
  if (copyCodePage) {
    const file = copyCodePage[1] === '.js' ? '/auth/copy-code.js' : '/auth/copy-code';
    const resp = await env.ASSETS.fetch(new Request(new URL(file, url), request));
    const out = new Response(resp.body, resp);
    out.headers.set('X-Robots-Tag', 'noindex, nofollow');
    out.headers.set('Referrer-Policy', 'no-referrer');
    out.headers.set('X-Frame-Options', 'DENY');
    out.headers.delete('Content-Security-Policy-Report-Only');
    out.headers.set('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    return out;
  }

  if (aliasHost === 'www.dehub.io' || aliasHost === 'www.riftn.com' || aliasHost === 'dehub.net' || aliasHost.endsWith('.dehub.net')) {
    // Plain 301 WITHOUT guard(): X-Robots-Tag noindex is for mirror hosts
    // serving duplicate content, not for domain-move redirects — mixing
    // noindex with an equity-passing 301 risks suppressing the transfer.
    let target = `https://riftn.com${url.pathname}${url.search}`;
    if (aliasHost !== 'www.dehub.io' && aliasHost !== 'www.riftn.com') {
      const p = (url.pathname.replace(/\/+$/, '') || '/').toLowerCase();
      // The apex and its www keep the path-preserving redirect —
      // dehub.net/<username> → dehub.io/<username> is the point of the domain
      // move, and /guides/* etc. map one-to-one. Only the other subdomains,
      // which never shared this URL space, get remapped.
      const sub = (aliasHost === 'dehub.net' || aliasHost === 'www.dehub.net')
        ? null
        : aliasHost.slice(0, -'.dehub.net'.length);
      // Mail hosts are not part of the domain move — hand them to their origin.
      if (sub !== null && MAIL_HOSTS.test(sub)) return fetch(request);
      const nft = sub === 'stream-api' ? url.pathname.replace(/\/+$/, '').match(NFT_METADATA_PATH) : null;
      if (nft) {
        const id = encodeURIComponent(nft[1].replace(/\.json$/i, ''));
        target = `https://api.dehub.io/api/nft_metadata/${id}.json`;
      } else if (sub !== null) {
        target = `https://riftn.com${RETIRED_SUBDOMAIN_TARGETS[sub] || '/'}`;
      } else {
        // Legacy dehub.net URL spaces with no dehub.io equivalent, each mapped
        // to a real destination. Anything not named here (/guides/*, and every
        // /<username>) keeps the path-preserving redirect.
        const web = LEGACY_WEB_PREFIXES.find(([from]) => p === from || p.startsWith(`${from}/`));
        if (web) {
          target = `https://riftn.com${web[1]}`;
        } else if (p === '/web' || p.startsWith('/web/')) {
          target = 'https://riftn.com/';
        } else if (p === '/learn' || p.startsWith('/learn/')) {
          target = 'https://riftn.com/docs';
        } else if (LEGACY_NET_PATHS[p]) {
          target = `https://riftn.com${LEGACY_NET_PATHS[p]}`;
        } else if (p === '/streams' || p.startsWith('/streams/')) {
          target = 'https://riftn.com/videos';
        }
      }
    }
    return new Response(null, { status: 301, headers: { Location: target } });
  }

  // Plain http:// served 200 at the apex instead of upgrading — the Workers
  // custom domain answers on both schemes and the zone has no Always Use HTTPS
  // rule. Checkers that probe http:// first (Google's OAuth verification among
  // them) were reading an insecure origin. Placed AFTER the alias block on
  // purpose: those hosts already 301 straight to an absolute https://riftn.com
  // target, so upgrading first would cost them a second hop.
  if (url.protocol === 'http:') {
    return redirect301(`https://${url.host}${url.pathname}${url.search}`);
  }

  // TV browsers get the light TV screen at /tv (see tvScreenDecision).
  const tvScreen = tvScreenDecision(request, url, initialPath);
  if (tvScreen?.redirect) {
    return new Response(null, { status: 302, headers: { Location: tvScreen.redirect, 'Cache-Control': 'private, no-store', Vary: 'User-Agent, Cookie' } });
  }
  if (tvScreen?.serve) {
    const asset = await env.ASSETS.fetch(new Request(new URL('/tv-lite/screen', url), request));
    if (asset.ok) {
      const out = new Response(asset.body, asset);
      out.headers.set('Cache-Control', 'private, no-cache');
      out.headers.set('Vary', 'User-Agent, Cookie');
      if (tvScreen.clearFull) out.headers.append('Set-Cookie', 'riftn_tv_full=; Path=/; Max-Age=0; Secure; SameSite=Lax');
      return out;
    }
  }

  // Same-origin API relay for clients that reached the site but cannot open a
  // separate connection to api.dehub.io. Restrict it to the canonical host and
  // the real /api namespace so this cannot become a general-purpose proxy.
  if (
    isCanonicalHost &&
    (pathname === `${API_RELAY_PREFIX}/api` || pathname.startsWith(`${API_RELAY_PREFIX}/api/`))
  ) {
    return proxyApiRequest(request);
  }

  // Live visitor stats for the /stats page. Answered here at the edge, ahead
  // of every SEO/SSR branch below — none of that applies to a JSON endpoint,
  // and shouldServeSSR() would otherwise have to reason about it.
  if (pathname === '/api/finance-stats') return handleFinanceRequest(request, env);
  if (isCanonicalHost && pathname === '/api/creator-motion-source') return handleCreatorMotionSource(request, env);

  if (pathname === '/api/stats/sources') return handleTrafficSources(request, env);
  if (pathname === '/api/stats' || pathname === '/api/stats/raw') {
    return handleStatsRequest(request, env, pathname.endsWith('/raw'));
  }

  // ActivityPub (server/activitypub-relay.js): WebFinger, NodeInfo, /ap/*, and
  // profile/post pages asked for activity+json. Every UA, ahead of the SSR
  // branches — a federating server wants JSON, not the HTML shell. dehub.io
  // too: old @name@dehub.io handles, followers' deliveries to the old inboxes
  // and Mastodon apps signed in there before the move. The API answers those
  // with the riftn.com address (it sees the host in x-ap-host).
  if (isCanonicalHost || aliasHost === 'dehub.io') {
    const apTarget = apRelayTarget(pathname, request.headers.get('accept'), (segment) =>
      couldBeProfileSegment(segment, SYSTEM_ROUTES),
    );
    if (apTarget) {
      // Federation reads (actors, outboxes, posts as JSON): 300 a minute per
      // address, well above what a server following Riftn accounts needs.
      if (request.method === 'GET' || request.method === 'HEAD') {
        const limited = await edgeRateLimited(env, 'RL_FEDERATION_READS', visitorIp, 'ap');
        if (limited) return limited;
      }
      return handleApRelay(request, apTarget, 'https://api.dehub.io');
    }

    // Mastodon apps signed in to riftn.com (server/mastodon-relay.js): the
    // client API and the OAuth token endpoints. The approval page itself,
    // /oauth/authorize, falls through to the SPA.
    const mastodonTarget = mastodonRelayTarget(pathname);
    if (mastodonTarget) {
      // Signed-out Mastodon API reads (public timelines, accounts, posts):
      // 60 a minute per address, Mastodon's own 300 per 5 minutes. Apps with
      // a token are limited per token by the API instead.
      if ((request.method === 'GET' || request.method === 'HEAD') && !request.headers.get('Authorization')) {
        const limited = await edgeRateLimited(env, 'RL_MASTODON_ANON', visitorIp, 'masto');
        if (limited) return limited;
      }
      return handleMastodonRelay(request, mastodonTarget, 'https://api.dehub.io');
    }
  }

  // RSS for every profile and hashtag (server/rss-feeds.js). Every UA, and
  // ahead of the file-path 404 further down, which would otherwise claim the
  // `.rss` extension.
  const rssRoute = rssFeedRoute(pathname, (segment) => couldBeProfileSegment(segment, SYSTEM_ROUTES));
  if (rssRoute) {
    return handleRssFeed(request, ctx, rssRoute, {
      appUrl: APP_URL,
      fetchAccount: fetchAccountInfo,
      fetchRows: fetchFeedRowsOrNull,
      labelOf: postLabel,
      imageOf: postSitemapImage,
      mediaUrl: (raw) => (/^https?:\/\//i.test(raw) ? raw : `${CDN_ORIGIN}/${String(raw).replace(/^\/+/, '')}`),
    });
  }

  const chatEmbed = isCanonicalHost && chatEmbedRoute(pathname);
  if (chatEmbed) return handleChatEmbed(request, chatEmbed, { lookup: supabaseLookup, rpc: supabaseRpc });

  // Embeddable posts (server/post-embed.js): the iframe page and oEmbed.
  const embedPostId = embedRoute(pathname);
  if (embedPostId || pathname === '/api/oembed') {
    const embedDeps = {
      appUrl: APP_URL,
      fetchPost: fetchPostRecord,
      resolveSlug: resolveArticleSlugTokenId,
      resolveNewPost: resolveNewPostTokenId,
      labelOf: postLabel,
      imageOf: postSitemapImage,
      mediaUrl: (raw) => (/^https?:\/\//i.test(raw) ? raw : `${CDN_ORIGIN}/${String(raw).replace(/^\/+/, '')}`),
    };
    return embedPostId ? handleEmbedPage(request, embedPostId, embedDeps) : handleOembed(request, embedDeps);
  }

  // URL-space hygiene (all UAs — these paths have no content in the SPA
  // either): bare /guides has no route, /app twins of the blog duplicate it.
  const trimmedPath = pathname.replace(/\/+$/, '') || '/';
  if (trimmedPath === '/guides') return redirect301(`${APP_URL}/docs/blog`);

  // Docs and blog paths are all lowercase, but /Docs, /DOCS/FAQ and
  // /Guides/What-Is-Dehub answered 200 (the SPA shell, under a noindex): a
  // dead end for whoever typed or linked them. One hop to the real page.
  // Only these two spaces — profile handles and entity ids are case-sensitive.
  const docsCase = pathname.match(/^\/(docs|guides)(\/.*)?$/i);
  if (docsCase && pathname !== pathname.toLowerCase()) {
    const lower = pathname.toLowerCase();
    return redirect301(lower.replace(/\/+$/, '') === '/guides'
      ? `${APP_URL}/docs/blog`
      : `${APP_URL}${lower}${url.search}`);
  }

  // The asset layer answers /index.html with a 307 to /, which tells a
  // crawler to keep the old URL. It is permanent.
  if (pathname === '/index.html') return redirect301(`${APP_URL}/${url.search}`);

  // Whitepaper PDFs from the dehub.net era (/uploads/DeHub-English-Whitepaper.pdf
  // and the like) still rank for brand queries, and dehub.net's path-preserving
  // 301 lands them here. There is no PDF any more; the docs are its successor.
  if (/^\/uploads\/[^/]*(?:white|lite)(?:[-_ ]|%20)?paper[^/]*\.pdf$/i.test(pathname)) {
    return redirect301(`${APP_URL}/docs`);
  }

  // The legal pages live at /docs/privacy and /docs/terms — the bare paths were
  // never React routes. Browsers got the SPA catch-all (a soft 404 that looked
  // like 200); crawlers got a hard 404, because SYSTEM_ROUTES doesn't list them
  // so shouldServeSSR() classified /privacy as a *username* and the profile
  // renderer 404'd on the missing user. Any reviewer checking the policy URL —
  // Google OAuth verification included — saw a dead link. 301 to the real page.
  const LEGAL_REDIRECTS = {
    '/privacy': '/docs/privacy',
    '/privacy-policy': '/docs/privacy',
    '/terms': '/docs/terms',
    '/terms-of-service': '/docs/terms',
    '/legal': '/docs/terms',
  };
  const legalTarget = LEGAL_REDIRECTS[trimmedPath.toLowerCase()];
  if (legalTarget) return redirect301(`${APP_URL}${legalTarget}`);

  // Milestone-archive posts superseded by a hand-written article on the same
  // event. They were hidden from the blog index by `excludedTitles`, but the
  // manifest generator never consulted that list — so each stayed in
  // sitemap-static.xml and kept answering at its own URL: an orphan page,
  // submitted to Google, reachable by no link on the site, duplicating the
  // post that replaced it.
  //
  // See src/lib/blog-redirects.js. The generator reads the same map and drops
  // these from the manifest, blog-content/, sitemap and rss, so we never
  // submit a URL we redirect.
  //
  // Ahead of the SSR branches on purpose: these have to 301 for crawlers as
  // well as browsers, or the duplicate simply stays in the index.
  if (trimmedPath.startsWith('/guides/')) {
    const localizedGuide = localizedGuideRedirect(trimmedPath.slice('/guides/'.length), url.search);
    if (localizedGuide) return redirect301(APP_URL + localizedGuide);
    const supersededBy = MILESTONE_REDIRECTS[trimmedPath.slice('/guides/'.length)];
    if (supersededBy) return redirect301(`${APP_URL}/guides/${supersededBy}`);
    // Retired guides have no counterpart under /guides/, so their target is an
    // absolute app path — see RETIRED_GUIDES in src/lib/blog-redirects.js.
    const retiredTo = RETIRED_GUIDES[trimmedPath.slice('/guides/'.length)];
    if (retiredTo) return redirect301(`${APP_URL}${retiredTo}`);
    // Thin standalone guides folded into the flagship post on the same query.
    const consolidatedInto = CONSOLIDATED_GUIDES[trimmedPath.slice('/guides/'.length)];
    if (consolidatedInto) return redirect301(`${APP_URL}/guides/${consolidatedInto}${requestedLocale(url) ? `?hl=${requestedLocale(url)}` : ''}`);
    // Long generated slugs now publish under a clean one; the old URL keeps
    // working and passes on what it earned. See cleanBlogSlug.
    const guideSlug = trimmedPath.slice('/guides/'.length);
    const cleanGuideSlug = cleanBlogSlug(guideSlug);
    if (cleanGuideSlug && cleanGuideSlug !== guideSlug && !guideSlug.includes('/')) {
      return redirect301(`${APP_URL}/guides/${cleanGuideSlug}`);
    }
  }

  // /docs/blog/<slug> is a second address for every post: the SPA mounts it
  // for the blog list's sake, but every link, the sitemap and the RSS use
  // /guides/<slug>. It answered crawlers 200 with a canonical to the /guides
  // twin, which still costs a crawl per post and splits links between the two.
  const docsBlogPost = trimmedPath.match(/^\/docs\/blog\/([^/]+)$/);
  // One hop, straight to the address the post lives at now.
  if (docsBlogPost) {
    const localizedGuide = localizedGuideRedirect(docsBlogPost[1], url.search);
    if (localizedGuide) return redirect301(APP_URL + localizedGuide);
    const target = MILESTONE_REDIRECTS[docsBlogPost[1]] || CONSOLIDATED_GUIDES[docsBlogPost[1]] || cleanBlogSlug(docsBlogPost[1]) || docsBlogPost[1];
    return redirect301(`${APP_URL}/guides/${target}`);
  }

  // Routes the SPA answers with <Navigate> (App.tsx). Bots never run that JS,
  // so both resolved somewhere a human can never land: /radio is in
  // SSR_STATIC_ROUTES, so it was proxied to the Supabase fn and served an
  // indexable "Riftn Radio — 24/7 Web3 Stations" page that no browser ever
  // sees, and /mcp isn't in SYSTEM_ROUTES, so it was read as a username and
  // 404'd. 301 both to where a human actually ends up; the /app twins go too,
  // since canonicalizePath collapses /app/radio onto /radio.
  const spaTarget = SPA_REDIRECTS[trimmedPath.toLowerCase()];
  if (spaTarget) return redirect301(`${APP_URL}${spaTarget}`);

  // Short links typed into the Downloader app on a TV, straight to the newest
  // TV APK. 302, not 301: the target is "latest", so nothing may cache it.
  if (TV_APK_SHORT_LINKS.has(trimmedPath.toLowerCase())) {
    return guard(new Response(null, { status: 302, headers: { Location: TV_APK_URL, 'Cache-Control': 'no-store' } }));
  }

  // The Build board has lived at /features and /requests (and their /app
  // twins). It is /build now; every older address 301s there with its query
  // intact, so ?feature= / ?request= / ?comment= / ?tab= / ?hl= still land on
  // the same request. App.tsx BuildRedirect does the same in the SPA.
  if (/^\/(?:app\/)?(?:features|requests)$|^\/app\/build$/i.test(trimmedPath)) {
    return redirect301(`${APP_URL}/build${url.search}`);
  }

  // The Feed Builder lived at /prompt. Old links 301 to /feedbuilder with their
  // query intact. App.tsx FeedBuilderRedirect does the same in the SPA.
  if (/^\/(?:app\/)?prompt$|^\/app\/feedbuilder$/i.test(trimmedPath)) {
    return redirect301(`${APP_URL}/feedbuilder${url.search}`);
  }

  // The Requests board shared its cards as /app/post/<request id>, which no
  // post route can answer (posts are numbers or slugs, never UUIDs), so every
  // one of those links showed Not Found. Send them to the request on the board,
  // keeping ?ref= and anything else the link carried.
  const requestAsPost = trimmedPath.match(/^\/(?:app\/)?posts?\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);
  if (requestAsPost) {
    const featureId = requestAsPost[1].toLowerCase();
    const feature = await supabaseLookup('feature_requests?id=eq.' + featureId + '&select=id&limit=1');
    if (feature === undefined) return new Response('Temporarily unavailable', {
      status: 503, headers: { 'Retry-After': '120', 'Cache-Control': 'no-store' },
    });
    if (!feature) return new Response('Not found', { status: 404 });
    const q = new URLSearchParams(url.search);
    q.delete('feature');
    const rest = q.toString();
    return redirect301(`${APP_URL}/build?feature=${requestAsPost[1].toLowerCase()}${rest ? `&${rest}` : ''}`);
  }

  if (trimmedPath === '/guides/what-is-riftn') {
    return redirect301(APP_URL + '/guides/what-is-dehub' + url.search);
  }

  if (/^\/(?:app\/)?search$/i.test(trimmedPath) && url.searchParams.has('q')) {
    return redirect301(APP_URL + '/explore' + url.search);
  }

  // The NFT market moved into the Fractions page as its NFTs tab (App.tsx
  // NftsRedirect does the same in the SPA). Keep the query: shared NFT links
  // carry ?chain=&contract=&token=, and the old ?tab= becomes ?view=.
  if (/^\/(?:app\/)?nfts$/i.test(trimmedPath)) {
    const q = new URLSearchParams(url.search);
    const view = q.get('tab');
    q.delete('tab');
    if (view && view !== 'browse') q.set('view', view);
    const rest = q.toString();
    return redirect301(`${APP_URL}/fractions?tab=nfts${rest ? `&${rest}` : ''}`);
  }

  // /radio is `<Navigate to="/music" replace />` in the SPA, but crawlers were
  // handed a standalone "Riftn Radio" page by the Supabase fn — a URL that only
  // exists for bots, describing a page no human can land on. Match the router.
  if (trimmedPath.toLowerCase() === '/radio') return redirect301(`${APP_URL}/music`);

  // Builder moved from /app/builder to the top-level /builder and took that URL
  // for itself (`builder` is reserved in src/lib/reserved-usernames.js, so no
  // account can claim the handle and shadow it). 301 the whole old space rather
  // than only the landing page: every app the Builder has published so far was
  // shared as /app/builder/preview/<id>, and those links have to keep resolving.
  const builderLegacy = trimmedPath.match(/^\/app\/builder((?:\/.*)?)$/i);
  if (builderLegacy) return redirect301(`${APP_URL}/builder${builderLegacy[1] || ''}`);

  const appTwin = trimmedPath.match(/^\/app\/(guides|docs\/blog)((?:\/.*)?)$/);
  if (appTwin) return redirect301(`${APP_URL}/${appTwin[1]}${appTwin[2] || ''}`);

  // Bounties moved from /work/<uuid> to /bounty/<job_number>. Links to the old
  // shape are already out in the wild — in chats, in X posts, in the Turkish
  // community threads the first bounties came from — so the uuid space keeps
  // resolving forever: look the row up, 301 onto its number. Both the bare and
  // /app-prefixed forms, and the /edit child, because all three were reachable.
  //
  // Ahead of the bot branch on purpose. A 301 is what consolidates the ranking
  // signal, and it has to reach browsers too, or a human sharing from the
  // address bar keeps minting uuid links after the switch. The SPA runs the
  // same lookup for in-app navigation (BountyLegacyRedirect), where no request
  // gets this far.
  //
  // On a miss — deleted row, PostgREST unreachable — fall through rather than
  // redirect: the SPA's own /work/:jobKey route answers, and a guessed target
  // would be a lie cached for a year.
  // /app/bounty/<n> is a real SPA route (the board lives inside the app shell),
  // and left alone it would self-canonicalize into a duplicate of every bounty.
  // Nothing links it — bountyPath() always emits the bare form — but a route
  // that answers is a route Google will eventually find.
  const appBounty = trimmedPath.match(/^\/app\/bounty\/(\d+)(\/edit)?$/);
  if (appBounty) return redirect301(`${APP_URL}/bounty/${appBounty[1]}${appBounty[2] || ''}`);

  const legacyBounty = trimmedPath.match(/^(?:\/app)?\/work\/([0-9a-fA-F-]{16,})(\/edit)?$/);
  if (legacyBounty) {
    const job = await supabaseRow(
      `work_jobs?id=eq.${encodeURIComponent(legacyBounty[1])}&select=job_number&limit=1`,
    );
    if (job && job.job_number != null) {
      return redirect301(`${APP_URL}/bounty/${job.job_number}${legacyBounty[2] || ''}`);
    }
  }
  const guardNext = async () => {
    if (postPageOnly) return new Response(null, { status: 200 });
    const resp = await env.ASSETS.fetch(request);
    const isHtml = (resp.headers.get('Content-Type') || '').toLowerCase().startsWith('text/html');
    if (isHtml) {
      // The SPA shell names this deployment's chunks. Reusing an older shell
      // after a deploy can leave the editor importing files that no longer exist.
      // So it is asked for on every visit, whole: without a name for this copy
      // (ETag) the browser can't be told to use the one it has. `no-store` would
      // go further than that: the browser may then not even keep the page for
      // Back, and coming back from another site loaded everything again.
      // Hidden images still load during HTML parsing. Strip the homepage
      // welcome panel from chat, Docs and posts before its art loads.
      const stripHomeIntro = (initialPath === '/chat' || isDocsDocument || postDocument) && resp.ok && resp.body;
      const fresh = new Response(stripHomeIntro
        ? (await resp.text()).replace(/<!--home-intro-start-->[\s\S]*?<!--home-intro-end-->/, '')
        : resp.body, resp);
      if (stripHomeIntro) {
        for (const name of ['Content-Length', 'Content-Encoding']) fresh.headers.delete(name);
      }
      for (const name of ['ETag', 'Last-Modified']) fresh.headers.delete(name);
      fresh.headers.set('Cache-Control', 'private, no-cache');
      fresh.headers.set('CDN-Cache-Control', 'no-store');
      fresh.headers.set('Cloudflare-CDN-Cache-Control', 'no-store');
      if (!isCanonicalHost) fresh.headers.set('X-Robots-Tag', 'noindex');
      return fresh;
    }
    if (!isCanonicalHost) {
      const r = new Response(resp.body, resp);
      r.headers.set('X-Robots-Tag', 'noindex');
      return r;
    }
    return resp;
  };

  // One uncached status document is shared by web and native clients.
  if (pathname === '/maintenance.json') {
    const resp = await env.ASSETS.fetch(request);
    const out = new Response(resp.body, resp);
    out.headers.set('Content-Type', 'application/json; charset=utf-8');
    out.headers.set('Cache-Control', 'no-store');
    out.headers.set('CDN-Cache-Control', 'no-store');
    out.headers.set('Cloudflare-CDN-Cache-Control', 'no-store');
    out.headers.set('Access-Control-Allow-Origin', '*');
    out.headers.set('X-Robots-Tag', 'noindex');
    return out;
  }

  if (pathname === '/maintenance' || pathname === '/maintenance/') {
    const resp = await guardNext();
    const out = new Response(resp.body, resp);
    out.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return out;
  }

  // Cloudflare canonicalizes index.html to the directory URL. Both entry
  // responses must revalidate while fingerprinted assets remain immutable.
  // The 3D preview page the Creator studio (iframe) and the app (WebView) load
  // to draw mesh thumbnails and record turntables. Assets answer the .html
  // path with a 307 to the bare path, and the bare path is not an app route,
  // so both spellings are served the file straight from assets.
  if (pathname === '/creator-mesh-preview.html' || pathname === '/creator-mesh-preview') {
    return env.ASSETS.fetch(new Request(new URL('/creator-mesh-preview', url), request));
  }

  // Phone sign-in security check: the app (WebView) and web load this page to
  // get a Turnstile token before a text code is sent. Assets 307 the .html
  // path to a bare path that is not an app route (404), so serve both
  // spellings straight from assets.
  if (pathname === '/phone-check.html' || pathname === '/phone-check') {
    const resp = await env.ASSETS.fetch(new Request(new URL('/phone-check', url), request));
    const out = new Response(resp.body, resp);
    out.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return out;
  }

  // Binary Metal's renderer: the app draws riffs in a hidden WebView on this
  // page. Same story as above, the .html path 307s to a bare path that is not
  // an app route, so both spellings get the file straight from assets.
  if (pathname === '/binary-metal/render.html' || pathname === '/binary-metal/render') {
    const resp = await env.ASSETS.fetch(new Request(new URL('/binary-metal/render', url), request));
    const out = new Response(resp.body, resp);
    out.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return out;
  }

  if (pathname === '/gods-eye-game/index.html' || pathname === '/gods-eye-game/') {
    const resp = await guardNext();
    const out = new Response(resp.body, resp);
    out.headers.set('Access-Control-Allow-Origin', '*');
    out.headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
    return out;
  }

  // The mini app SDK, loaded by third-party pages on their own domains. An ES
  // module import of it is a CORS fetch, so the allow-origin is pinned here
  // for the same reason as the entry above. A missing file must 404 rather
  // than fall through to the SPA shell, which a <script> tag would try to run.
  if (pathname.startsWith('/sdk/')) {
    const resp = await env.ASSETS.fetch(request);
    const isScript = resp.ok && !(resp.headers.get('Content-Type') || '').includes('text/html');
    if (!isScript) return new Response('Not found', { status: 404 });
    const out = new Response(resp.body, resp);
    out.headers.set('Access-Control-Allow-Origin', '*');
    out.headers.set('Content-Type', 'text/javascript; charset=utf-8');
    out.headers.set('Cache-Control', 'public, max-age=300');
    return out;
  }

  // Android App Links and Apple Universal Links association files. Three
  // separate things go wrong if these are left to the default asset path, and
  // all three fail silently — which is how the app links shipped broken and
  // stayed broken with nothing anywhere returning an error.
  //
  //  1. `not_found_handling: "single-page-application"` (wrangler.jsonc) answers
  //     a MISSING file with index.html at HTTP 200. Android's verifier read
  //     21,996 bytes of the SPA shell as the statement list and rejected it,
  //     and every probe of the URL came back 200 looking healthy.
  //  2. apple-app-site-association has NO file extension, which iOS requires.
  //     Wrangler's MIME lookup therefore returns null and uploads it as
  //     "application/null" — wrangler's own signal for "send no Content-Type at
  //     all". Google's Digital Asset Links checker and Apple's swcd both demand
  //     application/json and reject anything else.
  //  3. The bare /apple-app-site-association twin that older iOS probes has no
  //     dot in it, so the static-asset skip further down never catches it and
  //     shouldServeSSR() reads it as a USERNAME. It currently renders a profile
  //     page to browsers and a "Not Found — Riftn" page to crawlers.
  //
  // Pinned in code rather than only in public/_headers because Cloudflare
  // documents _headers as not applying when `assets.run_worker_first` is set,
  // which wrangler.jsonc does set. The rules are in fact applied today
  // (/version.json comes back no-store, /assets/* immutable), but an app-link
  // contract should not rest on undocumented behaviour. The _headers stanza is
  // kept as a second layer.
  const APP_LINK_FILES = new Set([
    '/.well-known/assetlinks.json',
    '/.well-known/apple-app-site-association',
    '/apple-app-site-association',
    // WebAuthn related origins: lets riftn.com use passkeys made for dehub.io.
    '/.well-known/webauthn',
  ]);
  // Profiles (/mal, /mal.eth) open in the iOS app too, but a one-segment
  // catch-all can only be said to iOS as "everything else": exclude each
  // system route, then claim what is left. That exclusion list IS
  // SYSTEM_ROUTES — the set this worker already uses to decide /docs is a page
  // and /mal a person — so it is appended here rather than copied into the
  // static file, where it would drift the first time a route was added. iOS
  // takes the first component that matches, so the static, specific entries
  // stay ahead of all of this. Any surprise in the file serves it unchanged.
  const withProfileAppLinks = (text) => {
    try {
      const aasa = JSON.parse(text);
      const details = aasa?.applinks?.details;
      if (!Array.isArray(details) || !details.every((d) => Array.isArray(d.components))) return text;
      const tail = [
        ...[...SYSTEM_ROUTES].map((seg) => ({ '/': `/${seg}`, exclude: true, caseSensitive: false })),
        { '/': '/', exclude: true, comment: 'Home stays on the web' },
        { '/': '/*/*', exclude: true, comment: 'Deeper paths not claimed above' },
        { '/': '/*.eth', caseSensitive: false, comment: 'Profile at a verified ENS name' },
        { '/': '/*.*', exclude: true, comment: 'Files' },
        { '/': '/*', comment: 'Profile, bare or @handle' },
      ];
      for (const d of details) d.components.push(...tail);
      return JSON.stringify(aasa);
    } catch {
      return text;
    }
  };
  if (APP_LINK_FILES.has(pathname)) {
    const asset = await env.ASSETS.fetch(new Request(new URL('/.well-known/' + pathname.split('/').pop(), url), request));
    // Parse the BODY. Checking the Content-Type header cannot work here: the
    // public/_headers rule below pins application/json on these exact paths,
    // and Workers Assets applies it to the SPA fallback response too — so a
    // missing file came back as the 22 KB index.html labelled application/json,
    // sailing past a text/html check. Measured on prod, not reasoned about.
    //
    // These files are a few hundred bytes, so buffering them is free, and
    // parsing catches the whole failure class rather than one symptom of it:
    // the SPA shell, a half-written file, a stray BOM, an editor's smart
    // quotes. A file a verifier cannot parse is a file that is not there.
    const body = asset.ok ? await asset.text() : null;
    let valid = false;
    if (body) { try { JSON.parse(body); valid = true; } catch { valid = false; } }
    if (!valid) {
      return new Response('Not Found', {
        status: 404,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
    const out = new Response(pathname.endsWith('apple-app-site-association') ? withProfileAppLinks(body) : body, { status: 200 });
    out.headers.set('Content-Type', 'application/json');
    // Short, unlike the year-long caches above: a certificate fingerprint or
    // Team ID change has to reach Google's and Apple's fetchers quickly, and
    // these files are a few hundred bytes.
    out.headers.set('Cache-Control', 'public, max-age=300');
    // Deliberately no X-Robots-Tag and no Vary — these are machine-read files
    // and both verifiers are strict about what they will accept.
    return out;
  }

  // Sitemaps must be proxied HERE, not via redirect rules: redirect files and
  // rules are processed ahead of static-asset fallbacks, so a broad catch-all
  // would serve these paths as SPA HTML — Google then reads the sitemap as an
  // HTML page. This proxy runs first at the edge and cannot be shadowed.
  // (/sitemap-static.xml is a real file in public/ and intentionally falls
  // through.)

  // Every sitemap below is cached under its bare URL: a query string would
  // otherwise mint a fresh cache key, and with it a fresh build, per request.
  const sitemapRequest = new Request(`${url.origin}${pathname}`);

  // Names other sites use for a sitemap, asked for by crawlers that never read
  // robots.txt. They answered 404.
  if (/^\/(?:sitemap_index\.xml|sitemaps\.xml|sitemap-index\.xml|sitemap\.txt|sitemap\.xml\.gz)$/.test(pathname)) {
    return redirect301(`${APP_URL}/sitemap.xml`);
  }

  // The index, built here with a real date on every child (see
  // buildSitemapIndex). Falls through to the sitemap-index function below
  // only when there is no cached copy and the build failed.
  if (pathname === '/sitemap.xml') {
    const cached = await cachedSitemap(sitemapRequest, ctx, () => buildSitemapIndex(request, env, ctx));
    if (cached) return cached;
    console.error('[Edge] sitemap index build failed, falling back');
  }

  // Bounties (/sitemap-bounties.xml), communities, stores, events, packs,
  // creator flows, proposals and feature requests, straight from PostgREST —
  // see ENTITY_SITEMAPS for what each one admits. Built here rather than as
  // more sitemap-* Supabase functions for the usual reason: those only move on
  // a manual `supabase functions deploy` that nobody runs, and this ships with
  // the Cloudflare build. A failed select with nothing cached is a 503, never
  // an empty file: an empty sitemap tells Google every URL it held is gone.
  const entitySitemapMatch = pathname.match(/^\/sitemap-([a-z]+)\.xml$/);
  if (entitySitemapMatch && Object.hasOwn(ENTITY_SITEMAPS, entitySitemapMatch[1])) {
    const kind = entitySitemapMatch[1];
    const cached = await cachedSitemap(sitemapRequest, ctx, () => buildEntitySitemap(kind));
    if (cached) return cached;
    return new Response('sitemap temporarily unavailable', {
      status: 503,
      headers: { 'Retry-After': '600' },
    });
  }

  // Profiles, from the API that actually holds them. The Supabase function
  // this replaces read `suggested_profiles_cache` — the fifty rows behind the
  // "who to follow" rail — so the sitemap offered Google fifty profile URLs
  // against several thousand accounts, and the rest were crawlable only where
  // something happened to link to them. That table was never a census; it was
  // reused as one because profiles live in Mongo and nothing on the Supabase
  // side could see them.
  //
  // Falls through to the proxy below on any failure, so a slow or broken API
  // degrades to the fifty-URL sitemap rather than to a 503.
  const profileSitemapMatch = pathname.match(/^\/sitemap-profiles-(\d+)\.xml$/);
  if (profileSitemapMatch) {
    const page = Number(profileSitemapMatch[1]) || 1;
    const cached = await cachedSitemap(sitemapRequest, ctx, async () => {
      const meta = await dehubProfileSitemap(page, PROFILE_SITEMAP_PAGE_SIZE);
      return meta ? sitemapResponse(profileSitemapXml(meta.profiles, PROFILE_SITEMAP_SKIP)) : null;
    });
    if (cached) return cached;
    console.error(`[Edge] profile sitemap unavailable for ${pathname}, falling back`);
  }

  // Posts, enumerated and filtered here. The Supabase function this replaces
  // offered Google every minted post — 3,299 of them — and Google declined
  // 4,441 post URLs as not worth indexing. postQualifiesForSitemap explains
  // the bar. Falls through to that function only when the feed fails partway
  // and nothing is cached.
  const postSitemapMatch = pathname.match(/^\/sitemap-posts-(\d+)\.xml$/);
  if (postSitemapMatch) {
    const page = Number(postSitemapMatch[1]);
    // Only the pages the index lists. Any other number used to start the
    // whole feed walk (posts-2 took ten seconds to answer an empty urlset),
    // which made every made-up page number a free way to burn the API.
    const unlisted = await unlistedPostSitemapResponse(postSitemapMatch[1]);
    if (unlisted) return unlisted;
    const cached = await cachedSitemap(sitemapRequest, ctx, async () => {
      const posts = await dehubPostSitemap(page);
      return posts ? sitemapResponse(postSitemapXml(posts)) : null;
    });
    if (cached) return cached;
    console.error(`[Edge] post sitemap enumeration incomplete for ${pathname}, falling back`);
  }

  const sitemapMatch = pathname.match(/^\/sitemap(?:-(posts|profiles)-(\d+))?\.xml$/);
  if (sitemapMatch) {
    const [, kind, page] = sitemapMatch;
    const target = kind
      ? `${SUPABASE_FN_BASE}/sitemap-${kind}?page=${page}`
      : `${SUPABASE_FN_BASE}/sitemap-index`;
    try {
      const res = await fetch(target);
      if (res.ok) {
        let body = await res.text();
        // Reached for the index only when the edge build above failed with
        // nothing cached. The (undeployable) sitemap-index function that
        // answers instead will never learn about bounties. Splice the entry in
        // on the way past — same trick the homepage branch uses to swap that
        // function's stale og:image. Guarded on the closing tag so a changed
        // upstream shape degrades to "no bounties listed", not to broken XML.
        if (!kind && body.includes('</sitemapindex>') && !body.includes('sitemap-bounties.xml')) {
          body = body.replace(
            '</sitemapindex>',
            `  <sitemap><loc>${APP_URL}/sitemap-bounties.xml</loc></sitemap>\n</sitemapindex>`,
          );
        }
        // The same function counts profile chunks from that 50-row suggestion
        // cache and dates them by when the cache was rebuilt, so it advertises
        // exactly one chunk however many profiles exist, stamped with a date
        // that moves for no reason. Correct both from the real list. Costs one
        // small request on a path Google reads rarely and the edge holds for an
        // hour; a null answer leaves the index exactly as the function built it.
        if (!kind) {
          body = patchProfileChunks(body, await dehubProfileSitemap(1, 1));
        }
        return new Response(body, {
          status: 200,
          headers: {
            // Deployed Supabase fns return text/plain; browsers/crawlers need XML.
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
          },
        });
      }
      console.error(`[Edge] sitemap upstream ${res.status} for ${pathname}`);
    } catch (e) {
      console.error('[Edge] sitemap proxy error:', e);
    }
    // 503, never the SPA fallback: crawlers treat 5xx as transient and retry,
    // but cache an HTML body as a permanently unreadable sitemap.
    return new Response('sitemap temporarily unavailable', {
      status: 503,
      headers: { 'Retry-After': '600' },
    });
  }

  // Build output must 404 when it is genuinely missing. `not_found_handling:
  // "single-page-application"` (wrangler.jsonc) answers a chunk from a
  // superseded deploy with index.html at 200 — and the assets layer stamps it
  // `immutable, max-age=31536000`, because as far as it knows it just served a
  // hashed asset. Three things go wrong downstream, none of which look like a
  // missing file:
  //
  //   - The browser rejects the HTML at the module MIME check, so a routine
  //     stale-deploy miss surfaces as "Failed to fetch dynamically imported
  //     module" — an app crash, not a 404.
  //   - That HTML is then cached under the chunk's URL for a year, so retrying
  //     the import re-reads it and cannot recover.
  //   - sw.js stores it too (CacheFirst treats 200 as truth), which outlives
  //     the HTTP cache entirely.
  //
  // A hard 404 keeps every one of those caches clean and lets the app's
  // stale-deploy reload path (lib/lazy-with-retry) do the job it was written
  // for. Nothing under /assets/ is ever an HTML document, so content-type is a
  // safe tell that the SPA fallback answered instead of a real file.
  if (pathname.startsWith('/assets/')) {
    const named = CODE_BY_NAME.exec(pathname);
    const resp = await (named ? codeByName(env, request, named[1], named[2]) : guardNext());
    const contentType = (resp.headers.get('Content-Type') || '').toLowerCase();
    if (contentType.startsWith('text/html')) {
      return new Response('Not Found', {
        status: 404,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      });
    }
    return resp;
  }

  // Legacy upload prefix. Those files now live under /media/, but the old URLs
  // are baked into shared links, OG cards Google and the social crawlers have
  // already cached, and every post body written before the move. Served as a
  // rewrite rather than a 301 so a cached card keeps resolving to a 200 image.
  if (pathname.startsWith('/lovable-uploads/')) {
    const aliased = new URL(request.url);
    aliased.pathname = pathname.replace('/lovable-uploads/', '/media/');
    const resp = await env.ASSETS.fetch(new Request(aliased, request));
    if (!isCanonicalHost) {
      const r = new Response(resp.body, resp);
      r.headers.set('X-Robots-Tag', 'noindex');
      return r;
    }
    return resp;
  }

  // Share-card sources for the image transform (see shareCardImage). Ahead of
  // the `/_` static-asset skip below, which would hand these to ASSETS.
  // Older installed apps and already-shared URLs continue to receive the current card.
  const guestPass = pathname.match(/^\/_og\/invite\/v1\/([a-z0-9_-]{3,40})\/(wide|square|story|welcome)\.png$/i);
  if (guestPass) {
    const { handleInviteImage } = await import('./server/invite-share-image.js');
    return handleInviteImage(request, env, ctx, guestPass[1].toUpperCase(), guestPass[2].toLowerCase(), supabaseRows, fetchAccountInfo, fetchShareBadgePrice);
  }
  const textPostCard = pathname.match(/^\/_og\/post\/v\d{1,2}\/([1-9]\d{0,14})\.png$/);
  if (textPostCard) {
    const { handlePostShareImage } = await import('./server/post-share-image.js');
    return handlePostShareImage(request, env, ctx, textPostCard[1], fetchPostRecord, {
      rows: supabaseRows,
      price: fetchShareBadgePrice,
    });
  }
  // What "Screenshot post" draws, for the site and the app (server/post-shot.js).
  const postShot = pathname.match(/^\/_shot\/([1-9]\d{0,14})\.json$/);
  if (postShot) {
    const { handlePostShot } = await import('./server/post-shot.js');
    const comment = url.searchParams.get('comment');
    return handlePostShot(request, postShot[1], /^[1-9]\d{0,14}$/.test(comment || '') ? comment : '', fetchPostRecord, {
      rows: supabaseRows, price: fetchShareBadgePrice,
    });
  }
  const profileCard = pathname.match(/^\/_og\/profile\/v\d{1,2}\/([A-Za-z0-9_][A-Za-z0-9_.-]{0,63})\.png$/);
  if (profileCard) {
    const { handleProfileShareImage } = await import('./server/post-share-image.js');
    return handleProfileShareImage(request, env, ctx, profileCard[1], fetchAccountInfo, { rows: supabaseRows, price: fetchShareBadgePrice });
  }
  const yearCard = pathname.match(/^\/_og\/year\/v\d{1,2}\/([A-Za-z0-9_][A-Za-z0-9_.-]{0,63})\/(2026)\.png$/);
  if (yearCard) {
    const { handleYearShareImage } = await import('./server/year-share-image.js');
    return handleYearShareImage(request, env, ctx, yearCard[1], yearCard[2], fetchYearOwner, fetchAccountInfo, fetchShareBadgePrice);
  }
  const stageCard = pathname.match(/^\/_og\/stage\/v[1-8]\/([0-9a-fA-F-]{16,64})\.png$/);
  if (stageCard) {
    const { handleStageShareImage } = await import('./server/stage-share-image.js');
    return handleStageShareImage(request, env, ctx, stageCard[1], supabaseLookup);
  }
  // Monolith cards for events, communities, clips, DEX tokens and co-stream
  // invites that have no picture of their own (server/entity-share-card.js).
  const entityCard = pathname.match(/^\/_og\/(event|community|clip|dex|costream|pack)\/v[1-3]\/([A-Za-z0-9_~%-]{1,120})\.png$/);
  if (entityCard) {
    const { handleEntityShareImage } = await import('./server/entity-share-image.js');
    let id = entityCard[2];
    try { id = decodeURIComponent(id); } catch { /* keep raw; the query check rejects it */ }
    return handleEntityShareImage(request, env, ctx, entityCard[1], id, supabaseLookup);
  }
  const jobCard = pathname.match(/^\/_og\/job\/v1\/([a-z0-9-]{1,80})~([a-z0-9-]{1,80})\.png$/);
  if (jobCard) {
    const { handleJobShareImage } = await import('./server/job-share-image.js');
    return handleJobShareImage(request, env, ctx, jobCard[1], jobCard[2], (slug) => careersRead(`/companies/${slug}`));
  }
  const blogCardMatch = pathname.match(/^\/_og\/blog-card\/([a-z0-9-]+)\.jpg$/);
  if (blogCardMatch) {
    const post = (await getBlogManifest(request, env)).get(blogCardMatch[1]);
    if (!post) return new Response('Not found', { status: 404 });
    return blogCardResponse(request, env, post);
  }
  if (pathname.startsWith(OG_SOURCE_PREFIX)) return ogSourceResponse(request, env, pathname);

  // Skip static assets immediately.
  //
  // This is the gate that actually decided `dehub.io/mal.eth` was a file: it
  // runs before shouldServeSSR, so a dotted path never reached the profile
  // branch at all. A `.eth` first segment is exempted here and nowhere deeper,
  // so every other extension still short-circuits exactly as it did.
  if (pathname.startsWith('/_') ||
      (pathname.includes('.') && !pathname.includes('/post/') && !isEnsHandle(firstSegmentOf(pathname)))) {
    const resp = await guardNext();
    // …but a file that is not there must say so. The SPA fallback answers a
    // miss with index.html at 200, so /x.pdf, /.env, /ads.txt and every legacy
    // dehub.net upload became an indexable copy of the homepage. Same tell as
    // /assets/ above: none of these extensions is ever an HTML document, so
    // text/html means the asset lookup missed. Real files keep their own type
    // and pass straight through.
    if (isFilePath(pathname) &&
        (resp.headers.get('Content-Type') || '').toLowerCase().startsWith('text/html')) {
      return new Response('Not Found', {
        status: 404,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex',
        },
      });
    }
    return resp;
  }

  // Everything reaching here without a per-route SSR handler gets the raw SPA
  // shell — i.e. the HOMEPAGE title/description/og with `robots: index, follow`
  // and no canonical. Google indexed that cluster (/app, /app/messages,
  // /notifications, /settings, /app/wallet …) as near-duplicates of the
  // homepage, and because the homepage is by far the strongest URL on the
  // domain for the token "dehub", those clones outranked /docs for the query
  // "dehub docs". Every genuinely indexable route already returns true from
  // shouldServeSSR() (SECTION_PAGES, SSR_STATIC_ROUTES, posts, communities,
  // profiles, blog, docs), so the residue is exactly the logged-in app chrome.
  //
  // noindex, FOLLOW — not Disallow. A robots.txt block would stop the recrawl
  // that Google needs in order to *see* the noindex, freezing the clones in the
  // index; and `follow` keeps internal link equity flowing to /docs.
  // Static assets already returned above, so they never reach this branch.
  // A copied chat message link, as a link previewer sees it.
  const chatLink = chatMessageLinkOf(url);
  if (chatLink && url.searchParams.get(APP_ESCAPE_PARAM) !== '1' && isCrawlerUa(request.headers.get('User-Agent') || '')) {
    const line = chatLink.kind === 'public' ? await fetchPublicChatLine(chatLink.room, chatLink.msg) : null;
    return guard(new Response(buildChatMessageLinkHtml(chatLink, line), {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=3600',
        'Vary': 'User-Agent',
        'X-Robots-Tag': 'noindex, follow',
      },
    }));
  }

  const appScreen = async () => {
    const shell = await noindexShell(await guardNext());
    const isPage = shell.status === 200 && (shell.headers.get('Content-Type') || '').toLowerCase().startsWith('text/html');
    if (!isPage) return shell;
    if (!isSearchBotUa(request.headers.get('User-Agent') || '')) {
      shell.headers.append('Vary', 'User-Agent');
      return shell;
    }
    return guard(new Response(appScreenHtml(pathname), {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache',
        'Vary': 'User-Agent',
        'X-Robots-Tag': 'noindex, follow',
      },
    }));
  };
  if (!shouldServeSSR(pathname)) return appScreen();

  // A profile deep path, /<user>/<anything>. The SPA has no such route (it
  // renders Not Found) and crawlers were served the profile under a canonical,
  // so every handle carried an unbounded space of 200 URLs. Send all of them
  // to the profile itself. Posts and communities have their own shapes and
  // are left alone.
  const pathSegments = pathname.split('/').filter(Boolean);
  if (
    pathSegments.length > 1 &&
    !pathname.includes('/post/') &&
    !pathname.includes('/communities/') &&
    !YEAR_PAGE.test(pathname) &&
    couldBeProfileSegment(firstSegmentOf(pathname), SYSTEM_ROUTES)
  ) {
    return redirect301(`${APP_URL}/${pathSegments[0].replace(/^(?:@|%40)/i, '')}`);
  }

  const userAgent = request.headers.get('User-Agent') || '';
  const forceApp = url.searchParams.get(APP_ESCAPE_PARAM) === '1';
  const isBot = !forceApp && isCrawlerUa(userAgent);
  const liveLink = ['GET', 'HEAD'].includes(request.method) && pathname.match(LIVE_LINK);
  if (liveLink && isBot) {
    const number = await livePostNumber(ctx, liveLink[1].toLowerCase());
    if (number) return redirect301(`${APP_URL}/app/post/${number}${url.search}`);
  } else if (liveLink && !forceApp && request.headers.get('Accept')?.includes('text/html')) {
    const first = request.method === 'GET' && liveAnswers(ctx, liveLink[1].toLowerCase());
    const page = await guardNext();
    page.headers.set('X-Robots-Tag', 'noindex, follow');
    page.headers.append('Vary', 'User-Agent');
    return withFirstAnswers(ctx, page, first);
  }
  // The page itself only opens for its owner. A preview names nobody until that
  // person switches their link picture on, and never says what is in the year.
  const yearPage = pathname.match(YEAR_PAGE);
  if (yearPage && ['GET', 'HEAD'].includes(request.method) && couldBeProfileSegment(yearPage[1].toLowerCase(), SYSTEM_ROUTES)) {
    if (!isBot) return noindexShell(await guardNext());
    const [, link, year] = yearPage;
    const handle = (await fetchYearOwner(link, year))?.username;
    const shared = !!handle;
    const title = shared ? `@${handle}'s ${year} on Riftn` : `Your ${year} on Riftn`;
    const description = `A look back at ${year} on Riftn: hours watched, favourite people, the biggest post and more.`;
    return guard(new Response(entityHtml({
      canonicalUrl: `${APP_URL}/${link}/${year}wrapup`,
      title,
      description,
      image: shared ? yearShareImageUrl(link, year) : shareImage('fallback'),
      jsonLd: { '@context': 'https://schema.org', '@type': 'WebPage', name: title, url: `${APP_URL}/${link}/${year}wrapup` },
      breadcrumb: `<a href="${APP_URL}">Riftn</a>${shared ? ` › <a href="${APP_URL}/${encodeURIComponent(handle)}">@${escHtml(handle)}</a>` : ''}`,
      heading: title,
      bodyHtml: `<p>${description}</p>${shared ? `<p><a href="${APP_URL}/${encodeURIComponent(handle)}">@${escHtml(handle)} on Riftn</a></p>` : ''}`,
      noindex: true,
    }), { status: 200, headers: {
      'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=60', 'Vary': 'User-Agent', 'X-Robots-Tag': 'noindex, follow',
    } }));
  }
  // Consolidate only the public landing pages. Preserve TV mode, deep links,
  // checkout state and explicit app-mode URLs.
  if (isCanonicalHost && !url.search && ['GET', 'HEAD'].includes(request.method) &&
      ['/app/tv', '/app/buy', '/app/stores', '/app/leaderboard', '/app/fractions', '/app/feedback'].includes(pathname)) {
    return redirect301(APP_URL + initialPath);
  }
  // These /app twins already canonical to their bare page and the bare path
  // serves the same page, so fold them in with one 301 instead of leaving
  // Search Console a pile of "alternate page with proper canonical" URLs.
  if (isCanonicalHost && !url.search && ['GET', 'HEAD'].includes(request.method) &&
      ['/app/music', '/app/explore', '/app/top-100', '/app/stages', '/app/jobs', '/app/agents',
        '/app/governance', '/app/glossary', '/app/stake', '/app/communities',
        '/app/affiliate', '/app/migrate-youtube'].includes(pathname)) {
    return redirect301(APP_URL + pathname.replace(/^\/app/, ''));
  }
  // The feed rows a section page lists. Held at the edge, and a browser's
  // page never waits long for them: a miss costs the list, never the page.
  const heldFeedRows = async (query, limit = 12) => (await edgeHeldRead(
    ctx,
    `feed:${limit}:${query}`,
    async () => (await fetchFeedRowsOrNull(query, limit)) ?? undefined,
    { waitMs: isBot ? 0 : BROWSER_LIST_WAIT_MS },
  )) || [];

  // The two ways an entity page can come up empty. A row that does not exist
  // is a 404 — answering 200 with the generic card minted an indexable
  // homepage-titled page at every deleted or made-up id. A row we could not
  // read is not a 404 either: a search engine is told to come back (503 +
  // Retry-After), a link previewer still gets the generic card so the unfurl
  // does not fail, and neither version asks to be indexed.
  const entityNotFound = () => guard(new Response(buildFallbackHtml(pathname, request.url), {
    status: 404,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, s-maxage=300',
      'Vary': 'User-Agent',
      'X-Robots-Tag': 'noindex',
    },
  }));
  // The same miss, opened by a person: the app answers it better than a bare
  // page can (a free username is offered to them there), so they get the app
  // under the same 404.
  const missingInApp = async () => {
    const shell = await noindexShell(await guardNext());
    if (shell.status !== 200) return shell;
    const response = new Response(shell.body, { status: 404, headers: shell.headers });
    response.headers.set('X-Robots-Tag', 'noindex');
    response.headers.append('Vary', 'User-Agent');
    return response;
  };
  // A post the API confirms is gone answers 410, so search engines drop it
  // on the first visit instead of re-checking a 404 for weeks.
  const entityGone = () => guard(new Response(buildFallbackHtml(pathname, request.url), {
    status: 410,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, s-maxage=300',
      'Vary': 'User-Agent',
      'X-Robots-Tag': 'noindex',
    },
  }));
  const entityUnavailable = () => (postPageOnly ? new Response(null, { status: 503 }) : isSearchBotUa(userAgent)
    ? guard(new Response('Temporarily unavailable', {
      status: 503,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'Retry-After': '120',
        'Vary': 'User-Agent',
        'X-Robots-Tag': 'noindex',
      },
    }))
    : guard(new Response(buildFallbackHtml(pathname, request.url), {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120',
        'Vary': 'User-Agent',
        'X-Robots-Tag': 'noindex',
      },
    })));
  /** `undefined` from supabaseLookup is the unreadable case, `null` the missing one. */
  const entityMiss = (row) => (row === undefined ? entityUnavailable() : entityNotFound());

  // Non-bots (regular browsers) always get the React SPA directly.
  // The SSR HTML contains `window.location.href = '<same-url>'` for non-bots,
  // which causes an infinite reload loop on every route (/, /app/communities/x,
  // /app/post/x, /username, etc.). The React SPA handles all routing itself.
  if (!isBot && !browserPublicDocument) {
    let first;
    if (!forceApp && request.method === 'GET' && request.headers.get('Accept')?.includes('text/html')) {
      const numbered = pathname.match(/^\/(?:app\/)?(?:post|video|posts)\/([1-9]\d{0,14})\/?$/);
      if (pathname === '/') first = firstAnswers(ctx, 'home', [HOME_FEED_PATH, HOME_BOOSTS_PATH], () => homeAnswers(ctx));
      else if (numbered) first = postAnswers(ctx, numbered[1]);
      // Both checks are held at the edge (see edgeHeldRead): asked fresh on
      // every visit, they put a round trip to the API in front of every
      // profile and article link.
      const checkHold = {
        freshSeconds: (there) => (there ? 600 : NOT_THERE_SECONDS),
        keepSeconds: (there) => (there ? EDGE_READ_KEEP_SECONDS : NOT_THERE_SECONDS),
        waitMs: BROWSER_CHECK_WAIT_MS,
      };
      const slug = articleSlugOf(pathname);
      if (slug) {
        const there = await edgeHeldRead(ctx, `article:${slug.toLowerCase()}`, async () => {
          const id = await resolveArticleSlugTokenId(slug, 1200);
          return id === undefined ? undefined : id !== null;
        }, checkHold);
        if (there === false) return missingInApp();
      }
      const segment = pathname.split('/').filter(Boolean);
      if (segment.length === 1 && couldBeProfileSegment(segment[0], SYSTEM_ROUTES)) {
        const handle = segment[0].replace(/^(?:@|%40)/i, '');
        // Asked once, for the check and for the page's first answer alike.
        let asked;
        const ask = () => (asked ??= fetch(DEHUB_API + '/account_info/' + encodeURIComponent(handle), {
          signal: AbortSignal.timeout(FIRST_ANSWER_TAIL_MS),
        }).then(async (result) => {
          if (result.ok) return { there: true, account: await result.json() };
          result.body?.cancel().catch(() => {});
          return { there: result.status === 404 ? false : undefined };
        }).catch(() => ({})));
        if (/^[\w.-]+$/.test(handle)) {
          const path = 'account_info/' + handle;
          first = firstAnswers(ctx, path, [path], async () => answerOf(path, ask().then(({ there, account }) => (there === false ? null : account))));
        }
        const there = await edgeHeldRead(ctx, `profile:${handle.toLowerCase()}`, async () => (await ask()).there, checkHold);
        if (there === false) return missingInApp();
      }
    }
    // These URLs serve different bodies per UA; without Vary a fronting CDN
    // (e.g. Cloudflare) could cache bot HTML by URL and serve it to browsers —
    // which triggers the infinite-reload loop documented above.
    let resp = await guardNext();
    // Article pages: previewers that send a full browser UA (opengraph.xyz,
    // Notion, some chat apps) get the shell too, so the shell itself carries
    // the article's title, description and banner instead of the homepage's.
    resp = await withArticleShareMeta(resp, pathname, request, env);
    const varied = new Response(resp.body, resp);
    varied.headers.append('Vary', 'User-Agent');
    // ?app=1 is a duplicate of the canonical URL: keep it out of the index,
    // while still letting a crawler follow the links on the page it lands on.
    if (forceApp) return noindexShell(varied);
    return withFirstAnswers(ctx, varied, first);
  }

  // Blog (edge-built, no Supabase SSR involved). Canonical URL for every post
  // is /guides/<slug> — the SPA's share links, internal links, sitemap and RSS
  // all point there; /docs/blog/<slug> serves identical HTML canonicalized to
  // the /guides twin.
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const blogHeaders = {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    'Vary': 'User-Agent',
    'X-Powered-By': 'DeHub-Edge-SEO-Blog',
  };

  // Legacy /blog URL space: a user registered the handle "blog", so these
  // resolved as indexable "Join @blog" profile pages — and dehub.net's
  // catch-all 301 funnels its old blog paths here. Redirect to the real blog.
  if (cleanPath === '/blog') {
    return redirect301(`${APP_URL}/docs/blog`);
  }
  const legacyBlog = cleanPath.match(/^\/blog\/([^/?#]+)/);
  if (legacyBlog) {
    let legacySlug = legacyBlog[1];
    try { legacySlug = decodeURIComponent(legacySlug); } catch { /* keep raw */ }
    const manifest = await getBlogManifest(request, env);
    legacySlug = MILESTONE_REDIRECTS[legacySlug] || cleanBlogSlug(legacySlug);
    const target = manifest.has(legacySlug)
      ? `${APP_URL}/guides/${encodeURIComponent(legacySlug)}`
      : `${APP_URL}/docs/blog`;
    return redirect301(target);
  }

  // Blog index: bots got the empty SPA shell before, making every post
  // undiscoverable by crawling. Serve a real list of post links.
  if (cleanPath === '/docs/blog') {
    const manifest = await getBlogManifest(request, env);
    if (manifest.size) {
      const listed = listedPosts(manifest, requestedLocale(url));
      return guard(new Response(buildBlogIndexHtml(listed), { status: 200, headers: blogHeaders }));
    }
    return guardNext();
  }

  const blogMatch = cleanPath.match(/^\/(?:docs\/blog|guides)\/([^/?#]+)$/);
  if (blogMatch) {
    // Malformed percent-encoding must 404, not crash the isolate into a 5xx.
    let slug;
    try {
      slug = decodeURIComponent(blogMatch[1]);
    } catch {
      slug = null;
    }

    // Hand-built standalone guide pages (React components, not manifest posts).
    // Object.hasOwn: a plain [slug] lookup made /guides/constructor et al.
    // return 200 pages via the prototype chain.
    if (slug && cleanPath.startsWith('/guides/') && Object.hasOwn(GUIDE_PAGES, slug)) {
      const guide = await getGuideContent(request, env, slug);
      return guard(new Response(buildGuidePageHtml(slug, GUIDE_PAGES[slug], guide && guide.html), { status: 200, headers: blogHeaders }));
    }
    if (!slug) {
      return guard(new Response(buildFallbackHtml(pathname, request.url), {
        status: 404,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'public, s-maxage=300',
          'Vary': 'User-Agent',
          'X-Robots-Tag': 'noindex',
        },
      }));
    }

    const manifest = await getBlogManifest(request, env);
    const post = manifest.get(slug);
    if (post) {
      const canonical = `${APP_URL}/guides/${encodeURIComponent(slug)}`;
      const content = await getBlogContent(request, env, slug);
      const listed = listedPosts(manifest, requestedLocale(url));
      return guard(new Response(buildBlogHtml(post, canonical, content && content.html, manifest, content && content.wordCount, listed), {
        status: 200,
        headers: blogHeaders,
      }));
    }

    // Unknown slug. If the manifest loaded, this is a real 404 — serving 200
    // minted an indexable thin page for every random URL (soft-404 surface).
    if (manifest.size) {
      return guard(new Response(buildFallbackHtml(pathname, request.url), {
        status: 404,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'public, s-maxage=300',
          'Vary': 'User-Agent',
          'X-Robots-Tag': 'noindex',
        },
      }));
    }
    // Manifest fetch failed — can't distinguish real posts; degrade to 200 stub.
    return guard(new Response(buildFallbackHtml(pathname, request.url), {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120',
        'Vary': 'User-Agent',
      },
    }));
  }

  // Docs section: bots used to get the raw SPA shell (homepage title/meta, no
  // canonical) for every /docs URL — 11 sitemap entries presenting as
  // homepage duplicates. Serve real documentation text extracted at build.
  if (cleanPath === '/docs') {
    const table = await seoI18nTable(env, request.url);
    const localeRedirect = unservedLocaleRedirect(url, '/docs', table);
    if (localeRedirect) return redirect301(localeRedirect);
    const docsHtml = buildDocsIndexHtml();
    return guard(new Response(docsHtml, { status: 200, headers: blogHeaders }));
  }
  const docsMatch = cleanPath.match(/^\/docs\/(.+)$/);
  if (docsMatch) {
    const route = docsMatch[1].toLowerCase();
    if (Object.hasOwn(DOCS_REDIRECTS, route)) {
      return redirect301(`${APP_URL}${DOCS_REDIRECTS[route]}`);
    }
    if (Object.hasOwn(DOCS_PAGES, route)) {
      const content = await getDocsContent(request, env, route);
      return guard(new Response(buildDocsHtml(route, DOCS_PAGES[route], content && content.html), {
        status: 200,
        headers: blogHeaders,
      }));
    }
    if (DOCS_COMING_SOON.has(route)) return appScreen();
    // Unknown docs subpage: previously fell through to the SPA shell, which
    // answered 200 with homepage meta — a soft-404 that let any typo'd URL mint
    // another homepage duplicate (Google indexed /docs/quick-start this way).
    // The SPA renders NotFound for these, so 404 is the honest, matching status.
    return entityNotFound();
  }

  // Feed section pages (/explore, /videos, /shorts). Accept the /app-prefixed
  // twin too and canonicalize both to the bare path so they index as one.
  const sectionKey = cleanPath.replace(/^\/app\//, '/').replace(/^\/+|\/+$/g, '').toLowerCase();
  // An item link should show the public item, not the directory containing it.
  const bookMatch = cleanPath.match(/^\/(?:app\/)?book\/([a-z0-9-]{1,80})(?:\/(\d{1,4}))?$/);
  if (/^\/(?:app\/)?books$/.test(cleanPath) || bookMatch) {
    const html = await booksEntityHtml(cleanPath, bookMatch);
    if (html) return guard(new Response(html.body, { status: html.status, headers: html.status === 404 ? { ...blogHeaders, 'X-Robots-Tag': 'noindex, follow' } : blogHeaders }));
  }
  if (cleanPath === '/app/files' || /^\/f\/[A-Za-z0-9_-]{6,32}$/.test(cleanPath)) {
    const shareLink = cleanPath.startsWith('/f/');
    return guard(new Response(entityHtml({
      canonicalUrl: `${APP_URL}${cleanPath}`,
      title: shareLink ? 'Shared on Riftn | My Files' : 'My Files: keep, share and back up any file | Riftn',
      description: shareLink
        ? 'A file or folder shared from My Files on Riftn. Open the link to view or download it.'
        : 'Keep any file on Riftn, make folders and share a link. Every file is saved on Riftn and backed up by community storage. 5 GB free.',
      image: `${APP_URL}/og/files.jpg?v=${OG_CARD_REV}`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: shareLink ? 'Shared on Riftn' : 'My Files',
        url: `${APP_URL}${cleanPath}`,
        isPartOf: { '@type': 'WebSite', name: 'Riftn', url: APP_URL },
      },
      heading: shareLink ? 'Shared on Riftn' : 'My Files',
      bodyHtml: shareLink
        ? '<p>Someone shared a file or folder with you from My Files on Riftn. Open the link in a browser to see it.</p>'
        : '<p>My Files is your own drive on Riftn. Upload documents, music, video or anything else up to 2 GB a file, sort it into folders and share a link with anyone. Only you can see a file until you share it.</p>\n<h2>Backed up by community storage</h2>\n<p>Every file is saved on Riftn and copied, encrypted, to two community storage nodes. People who run nodes cannot open your files.</p>',
      noindex: shareLink,
    }), { headers: shareLink ? { ...blogHeaders, 'X-Robots-Tag': 'noindex, follow' } : blogHeaders }));
  }
  const preview = await sharedItemPreview(sectionKey, url);
  if (preview) return guard(new Response(preview, {
    headers: { ...blogHeaders, 'Cache-Control': 'public, max-age=60, s-maxage=120', 'X-Robots-Tag': 'noindex, follow' },
  }));
  if (sectionKey === 'feedback') {
    return guard(new Response(buildMarketingHtml(sectionKey, feedbackPage), { headers: blogHeaders }));
  }
  const pageParam = browserPublicDocument ? null : url.searchParams.get('page');
  if (sectionKey === 'explore' && pageParam !== null) {
    if (!/^[1-9]\d{0,3}$/.test(pageParam)) return redirect301(`${APP_URL}/explore`);
    if (url.searchParams.has('hl')) return redirect301(postArchiveUrl(pageParam));
    const posts = await postArchiveRows(ctx, 10000);
    const html = posts && postArchiveHtml(Number(pageParam), posts);
    if (!html) return entityMiss(posts ? null : undefined);
    return guard(new Response(html, { status: 200, headers: blogHeaders }));
  }
  if (Object.hasOwn(SECTION_PAGES, sectionKey)) {
    // The feed page lists what is actually in the feed. Same rows the app
    // shows, one bounded API read, held by the edge for an hour; a miss
    // costs the list, never the page (see sectionLiveHtml).
    const posts = sectionKey === 'explore' && !browserPublicDocument ? await postArchiveRows(ctx, 4000) : null;
    const html = injectBeforeCta(
      buildSectionHtml(sectionKey, SECTION_PAGES[sectionKey]),
      await sectionLiveHtml(sectionKey, heldFeedRows) +
        archiveNav('All posts', Math.ceil((posts || []).length / POST_ARCHIVE_ROWS), postArchiveUrl),
    );
    return guard(new Response(html, {
      status: 200,
      headers: blogHeaders,
    }));
  }

  // A single title, /cinema/<film|series>/<id>. sectionKey is the whole path,
  // so these match no table and would fall through to the generic handling —
  // which means a film link shared to Twitter or Discord unfurls with no card
  // at all, and the share button exists precisely to produce those links.
  //
  // Fall back to the Cinema directory when the catalog has no public details.
  if (
    /^cinema\/(?:film|series|movie|show)\/[A-Za-z0-9_-]{1,64}$/.test(sectionKey) &&
    Object.hasOwn(MARKETING_PAGES, 'cinema')
  ) {
    // noindex, follow: with no way to check the id, every string that fits the
    // pattern answered 200 with the same page as /cinema. The card is what
    // these links exist for, and unfurlers ignore robots.
    return guard(new Response(buildMarketingHtml('cinema', MARKETING_PAGES['cinema']), {
      status: 200,
      headers: { ...blogHeaders, 'X-Robots-Tag': 'noindex, follow' },
    }));
  }

  // Two more sub-paths with no metadata of their own, handled the same way:
  // the section's card beats the homepage's, and a `noindex` keeps them out of
  // the index rather than minting a page per id that says the same thing.
  //
  // A launchpad coin deserves its own card — name, ticker, chart — and
  // launchpad_tokens is anon-readable, so the shape to copy is the stores
  // branch below. Not written yet because the table is empty: there would be
  // no way to check it against a real coin. Revisit at the first launch.
  const SECTION_FALLBACKS = [
    [/^launchpad\/[^/]+$/, 'launchpad'],
    [/^arcade\/kings-gambit\/online$/, 'arcade/kings-gambit'],
  ];
  for (const [re, key] of SECTION_FALLBACKS) {
    if (re.test(sectionKey) && Object.hasOwn(MARKETING_PAGES, key)) {
      return guard(new Response(buildMarketingHtml(key, MARKETING_PAGES[key]), {
        status: 200,
        headers: { ...blogHeaders, 'X-Robots-Tag': 'noindex, follow' },
      }));
    }
  }

  // A single request or bug report, /build?feature=<id>. Same PostgREST-
  // direct shape as stores/events/stages/bounties below — checked ahead of the
  // generic MARKETING_PAGES dispatch two blocks down so a resolvable id gets
  // its own card instead of the board's static one.
  if (sectionKey === 'build') {
    // Share buttons hand out ?feature=<id>; notifications and comment links ?request=<id>.
    const featureId = url.searchParams.get('feature') || url.searchParams.get('request');
    if (featureId && /^[0-9a-fA-F-]{8,}$/.test(featureId)) {
      const feature = await supabaseLookup(
        `feature_requests?id=eq.${encodeURIComponent(featureId)}&select=*&limit=1`,
      );
      if (feature?.is_private) return entityMiss(null);
      if (feature) {
        // Use the same anonymous access as public board readers. Omit markup
        // for empty threads and keep the request readable if replies fail.
        const [replies, earlier] = await Promise.all([
          featureIsIndexable(feature) && Number(feature.comment_count) > 0
            ? supabaseRows('feature_request_comments?feature_request_id=eq.' + encodeURIComponent(featureId) +
                '&select=username,content,created_at&parent_id=is.null&username=not.is.null&order=created_at.asc&limit=5')
            : [],
          featureIsIndexable(feature) ? earlierRequestsHtml(feature) : '',
        ]);
        return guard(new Response(injectBeforeCta(buildFeatureRequestHtml(feature, replies || []), earlier), {
          status: 200,
          headers: { ...blogHeaders, 'X-Robots-Tag': 'noindex, follow' },
        }));
      }
      return entityMiss(feature);
    }
    if (pageParam !== null) {
      if (!/^[1-9]\d{0,3}$/.test(pageParam)) return redirect301(`${APP_URL}/build`);
      if (url.searchParams.has('hl')) return redirect301(buildArchiveUrl(pageParam));
      const archive = await supabasePage(
        'feature_requests?status=neq.declined&is_private=not.is.true&select=id,title,description,status,vote_count,comment_count,created_at' +
          `&order=created_at.desc,id.desc&limit=${BUILD_ARCHIVE_ROWS}&offset=${(pageParam - 1) * BUILD_ARCHIVE_ROWS}`,
      );
      const html = archive && buildArchiveHtml(Number(pageParam), archive);
      if (!html) return entityMiss(archive ? null : undefined);
      return guard(new Response(html, { status: 200, headers: blogHeaders }));
    }
  }

  // Edge-rendered marketing pages — never proxied to the Supabase fn (its
  // STATIC_ROUTES allowlist predates these routes and 404s them).
  if (Object.hasOwn(MARKETING_PAGES, sectionKey)) {
    let html = buildMarketingHtml(sectionKey, MARKETING_PAGES[sectionKey]);
    // The bounty board is the only entry point into /bounty/*, and its bot HTML
    // is a static description that links to no bounty. Without this the whole
    // space is sitemap-only — reachable by no link on the site, which is what
    // Google treats as an orphan and crawls last. The list is the same live
    // rows the browser sees, so the two variants describe the same board.
    if (sectionKey === 'work') {
      const rows = await supabaseRows(
        'work_jobs?status=in.(open,in_progress)&select=job_number,title,total_budget,currency&order=created_at.desc&limit=25',
      );
      if (rows && rows.length) {
        const items = rows.map((j) => `<li style="margin:6px 0"><a href="${APP_URL}/bounty/${j.job_number}">${escHtml(truncate(j.title || `Bounty #${j.job_number}`, 90))}</a>, ${escHtml(Number(j.total_budget).toLocaleString('en-US', { maximumFractionDigits: 4 }))} ${escHtml(j.currency || '')}</li>`).join('');
        html = html.replace('</body>', () => `<section style="max-width:600px;margin:24px auto;text-align:left"><h2 style="font-size:16px">Open bounties</h2><ul style="list-style:none;padding:0">${items}</ul></section></body>`);
      }
    }
    // The TV page's bot HTML described the guide without naming one channel,
    // which reads as a thin page for "free live tv" searches. The list is the
    // same active channels the browser loads, grouped the way the filter is.
    if (sectionKey === 'tv' && !browserPublicDocument) {
      html = injectBeforeCta(html, tvGuideHtml(await supabaseRows(
        'tv_channels_verified?is_active=eq.true&select=name,country&order=name&limit=3000',
      )));
    }
    if (Object.hasOwn(DIRECTORY_LISTS, sectionKey) && !browserPublicDocument) {
      const list = await supabasePage(DIRECTORY_LISTS[sectionKey].query);
      html = injectBeforeCta(html, directoryListHtml(sectionKey, list && list.rows) +
        (sectionKey === 'build' && list ? buildArchiveNav(list.total) : ''));
    }
    // Company pages hang off /jobs, so its bot HTML links to each of them.
    if (sectionKey === 'jobs') {
      html = injectBeforeCta(html, careersListHtml(await careersRead('/companies'), requestedLocale(url)));
    }
    // Same for the music page: the latest tracks, from the same feed the
    // app's music lane reads.
    if (sectionKey === 'music') {
      const events = ENTITY_SITEMAPS.events[0];
      const [tracks, upcoming] = await Promise.all([
        sectionLiveHtml('music', heldFeedRows),
        supabaseRows(events.query(true)),
      ]);
      html = injectBeforeCta(html, tracks + entityLinks('Upcoming events', events, upcoming));
    }
    // The localised variant when ?hl= names a language this page is served
    // in, otherwise the English page with its hreflang cluster (see
    // localizePage). Every other ?hl= — en included — 301s to the bare page.
    const table = await seoI18nTable(env, request.url);
    const localeRedirect = unservedLocaleRedirect(url, `/${sectionKey}`, table);
    if (localeRedirect) return redirect301(localeRedirect);
    return guard(new Response(html, {
      status: 200,
      headers: MARKETING_PAGES[sectionKey].noindex
        ? { ...blogHeaders, 'X-Robots-Tag': 'noindex, follow' }
        : blogHeaders,
    }));
  }

  // A company's own job page, from the API.
  const careersMatch = cleanPath.match(/^\/(?:app\/)?careers\/([a-z0-9-]{1,80})$/i);
  if (careersMatch) {
    const slug = careersMatch[1].toLowerCase();
    const company = slug === 'riftn' ? RIFTN_CAREERS : await careersRead(`/companies/${encodeURIComponent(slug)}`);
    if (!company) return entityMiss(company);
    return guard(new Response(buildCompanyCareersHtml(company), {
      status: 200,
      headers: company.jobs?.length ? blogHeaders : { ...blogHeaders, 'X-Robots-Tag': 'noindex, follow' },
    }));
  }

  // One job. Links it had before a rename move to the current one.
  const jobMatch = cleanPath.match(/^\/(?:app\/)?careers\/([a-z0-9-]{1,80})\/([a-z0-9-]{1,80})$/i);
  if (jobMatch) {
    const slug = jobMatch[1].toLowerCase();
    if (slug === 'riftn') return redirect301(`${APP_URL}/careers/riftn`);
    const company = await careersRead(`/companies/${encodeURIComponent(slug)}`);
    if (!company) return entityMiss(company);
    const job = findJob(company.jobs ?? [], jobMatch[2]);
    if (!job) return entityNotFound();
    const path = jobPath(company.slug, job);
    if (path !== cleanPath.replace(/^\/app/, '')) return redirect301(`${APP_URL}${path}`);
    return guard(new Response(buildJobHtml(company, job), { status: 200, headers: blogHeaders }));
  }

  // Stores and shop items. `?listing=<id>` is the item; the bare path is the
  // store. Read straight from PostgREST rather than through the ssr-seo
  // function, which has never been redeployed and does not know these routes.
  // Short links: /stores/<shop>-a1b2c3 and /stores/<shop>/<item>-a1b2c3, where
  // the last six characters start the row's id (src/lib/store-links.ts).
  const shortShop = cleanPath.match(/^\/(?:app\/)?stores\/(?:[a-z0-9-]{1,60}\/)?(?:[a-z0-9-]{0,60}-)?([0-9a-f]{6})$/i);
  if (shortShop) {
    const item = cleanPath.replace(/^\/app/, '').split('/').length === 4;
    const tail = shortShop[1].toLowerCase();
    const range = `id=gte.${tail}00-0000-0000-0000-000000000000&id=lte.${tail}ff-ffff-ffff-ffff-ffffffffffff`;
    const row = item
      ? await supabaseLookup(`store_listings?${range}&select=*,stores!inner(name,is_active)&stores.is_active=eq.true&limit=1`)
      : await supabaseLookup(`stores?${range}&is_active=eq.true&select=id,name,description,banner_url,avatar_url&limit=1`);
    if (!row) return entityMiss(row);
    const live = !item || row.status === 'active';
    return guard(new Response(item ? buildListingHtml(row) : buildStoreHtml(row), {
      status: 200,
      headers: live ? blogHeaders : { ...blogHeaders, 'X-Robots-Tag': 'noindex, follow' },
    }));
  }
  const storeMatch = cleanPath.match(/^\/(?:app\/)?stores\/([0-9a-fA-F-]{8,})$/);
  if (storeMatch) {
    const listingId = url.searchParams.get('listing');
    if (listingId && /^[0-9a-fA-F-]{8,}$/.test(listingId)) {
      const listing = await supabaseRow(
        `store_listings?id=eq.${encodeURIComponent(listingId)}&store_id=eq.${encodeURIComponent(storeMatch[1])}&select=*,stores!inner(name,is_active)&stores.is_active=eq.true&limit=1`,
      );
      if (listing) {
        return guard(new Response(buildListingHtml(listing), {
          status: 200,
          headers: listing.status === 'active'
            ? blogHeaders
            : { ...blogHeaders, 'X-Robots-Tag': 'noindex, follow' },
        }));
      }
    }
    const store = await supabaseLookup(
      `stores?id=eq.${encodeURIComponent(storeMatch[1])}&is_active=eq.true&select=id,name,description,banner_url,avatar_url&limit=1`,
    );
    if (store) {
      const products = ENTITY_SITEMAPS.stores[1];
      const rows = await supabaseRows(
        `store_listings?store_id=eq.${encodeURIComponent(storeMatch[1])}&status=eq.active` +
        '&select=id,store_id,title,description,status,images&order=created_at.desc&limit=60',
      );
      const listings = entityLinks('Products', products, rows?.filter(row => row.store_id === store.id));
      return guard(new Response(injectBeforeCta(buildStoreHtml(store), listings), { status: 200, headers: blogHeaders }));
    }
    return entityMiss(store);
  }
  // Store ids are uuids, so anything else under /stores/ names no store.
  if (/^\/(?:app\/)?stores\/[^/]+(?:\/[^/]+)?$/.test(cleanPath)) return entityNotFound();

  // A shared Creator Flow. Public rows are readable with the anon key (RLS
  // select policy on is_public), so this reads PostgREST directly like
  // proposals do; a private or missing flow is a 404.
  const flowMatch = cleanPath.match(/^\/creator\/flow\/([a-z0-9]{6,32})$/);
  if (flowMatch) {
    const flow = await supabaseLookup(
      `creator_flows?id=eq.${encodeURIComponent(flowMatch[1])}&is_public=eq.true&select=id,name,cover_url,node_count,created_at,updated_at&limit=1`,
    );
    if (flow) {
      return guard(new Response(buildCreatorFlowHtml(flow), { status: 200, headers: blogHeaders }));
    }
    return entityMiss(flow);
  }

  const packMatch = cleanPath.match(/^\/(?:app\/)?packs\/([a-z0-9][a-z0-9_-]{2,47})$/i);
  if (packMatch) {
    const pack = await supabaseLookup(
      `creator_packs?slug=eq.${encodeURIComponent(packMatch[1].toLowerCase())}&select=slug,name,kind,cover_url,item_count,created_at&limit=1`,
    );
    if (pack) {
      return guard(new Response(buildCreatorPackHtml(pack), { status: 200, headers: blogHeaders }));
    }
    return entityMiss(pack);
  }

  // /app/governance/<n> is the share form; the uuid is the legacy one.
  const proposalMatch = cleanPath.match(/^\/(?:app\/)?governance\/(\d{1,9}|[0-9a-fA-F-]{8,})$/);
  if (proposalMatch) {
    const proposal = await supabaseLookup(
      /^\d+$/.test(proposalMatch[1])
        ? `governance_proposals?proposal_number=eq.${proposalMatch[1]}&select=*&limit=1`
        : `governance_proposals?id=eq.${encodeURIComponent(proposalMatch[1])}&select=*&limit=1`,
    );
    if (proposal) {
      return guard(new Response(buildProposalHtml(proposal), { status: 200, headers: blogHeaders }));
    }
    return entityMiss(proposal);
  }

  const eventMatch = cleanPath.match(/^\/(?:app\/)?events\/(\d+)$/);
  if (eventMatch) {
    const event = await supabaseLookup(
      `community_events?event_number=eq.${eventMatch[1]}&select=*&limit=1`,
    );
    if (event) {
      return guard(new Response(buildEventHtml(event), {
        status: 200,
        headers: event.is_private
          ? { ...blogHeaders, 'X-Robots-Tag': 'noindex, follow' }
          : blogHeaders,
      }));
    }
    return entityMiss(event);
  }

  // A filter someone made: its name, maker and the Filters card.
  const filterMatch = cleanPath.match(FILTER_PATH);
  if (filterMatch) {
    const madeFilter = await fetchMadeFilter(filterMatch[1]);
    if (madeFilter) return guard(new Response(buildFilterHtml(filterMatch[1], madeFilter), { status: 200, headers: blogHeaders }));
    return entityMiss(madeFilter);
  }

  // A moment (24-hour story): who shared it and its poster.
  const momentMatch = cleanPath.match(MOMENT_PATH);
  if (momentMatch) {
    const moment = await fetchMoment(momentMatch[1]);
    if (moment) return guard(new Response(buildMomentHtml(momentMatch[1], moment), { status: 200, headers: { ...blogHeaders, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, follow' } }));
    return entityMiss(moment);
  }

  // A posted live clip: its title, share card and og:video. Only posted rows
  // are readable with the anon key, so a draft or a dismissed highlight is a 404.
  const liveClipMatch = cleanPath.match(LIVE_CLIP_PATH);
  if (liveClipMatch) {
    const clip = await supabaseLookup(`live_clips?short_id=eq.${liveClipMatch[1]}&status=eq.posted&select=${LIVE_CLIP_COLUMNS}&limit=1`);
    if (clip) return guard(new Response(buildClipHtml(clip), { status: 200, headers: blogHeaders }));
    return entityMiss(clip);
  }

  // A video's duets list, with the original's title and share card.
  const duetsMatch = cleanPath.match(DUETS_PATH);
  if (duetsMatch) {
    const post = await fetchPostRecord(duetsMatch[1]);
    if (post && post.postType !== 'live') return guard(new Response(buildDuetsHtml(post, duetsMatch[1]), { status: 200, headers: blogHeaders }));
    return entityNotFound();
  }

  // A video's reactions list, with the original's title and share card.
  const reactionsMatch = cleanPath.match(REACTIONS_PATH);
  if (reactionsMatch) {
    const post = await fetchPostRecord(reactionsMatch[1]);
    if (post && post.postType !== 'live') return guard(new Response(buildReactionsHtml(post, reactionsMatch[1]), { status: 200, headers: blogHeaders }));
    return entityNotFound();
  }

  // Community invite links (/communities/join/<code>, and the /app twin the
  // share button copies). Without this they went to the fn as a community
  // called "join" and unfurled as the homepage.
  const inviteMatch = cleanPath.match(/^\/(?:app\/)?communities\/join\/([A-Za-z0-9_-]{4,64})$/);
  if (inviteMatch) {
    const invite = await supabaseRpc('community_preview_invite', { _code: inviteMatch[1] });
    if (invite && invite.name) {
      const community = invite.slug
        ? await supabaseRow(`communities?slug=eq.${encodeURIComponent(invite.slug)}&select=is_private&limit=1`)
        : null;
      return guard(new Response(buildCommunityInviteHtml(inviteMatch[1], invite, community?.is_private === false), {
        status: 200,
        headers: { ...blogHeaders, 'X-Robots-Tag': 'noindex, follow' },
      }));
    }
    return entityMiss(invite === null ? undefined : null);
  }

  const galleryMatch = cleanPath.match(/^\/creator\/gallery\/([0-9a-fA-F-]{36})$/);
  if (galleryMatch) {
    const item = await supabaseRow(`rpc/creator_gallery_read?p_id=${galleryMatch[1]}&p_limit=1`);
    if (item) return guard(new Response(buildCreatorGalleryHtml(item), { status: 200, headers: blogHeaders }));
    return entityMiss(item);
  }

  // Stage invite links: /stages/<n> is the short share form
  // (audio_spaces.short_id), /stage/<uuid> the original. Same PostgREST path
  // as stores and events — anon-readable row, publishable key. The share image
  // is the stage cover, else the host's profile picture, so every stage link
  // unfurls with its own art rather than the generic card.
  const stageShortMatch = cleanPath.match(/^\/stages\/(\d+)$/);
  const stageIdMatch = cleanPath.match(/^\/stage\/([0-9a-fA-F-]{16,})$/);
  if (stageShortMatch || stageIdMatch) {
    const stage = await supabaseLookup(
      stageShortMatch
        ? `audio_spaces?short_id=eq.${stageShortMatch[1]}&select=*&limit=1`
        : `audio_spaces?id=eq.${encodeURIComponent(stageIdMatch[1])}&select=*&limit=1`,
    );
    if (stage) {
      return guard(new Response(buildStageHtml(stage), {
        status: 200,
        headers: stage.status === 'ended'
          ? { ...blogHeaders, 'X-Robots-Tag': 'noindex, follow' }
          : blogHeaders,
      }));
    }
    return entityMiss(stage);
  }

  const listInviteMatch = cleanPath.match(/^\/(?:app\/)?lists\/join\/([A-Za-z0-9]{12})$/);
  if (listInviteMatch) {
    const answer = await fetch(`https://api.dehub.io/api/lists/invite/${listInviteMatch[1]}`, { signal: AbortSignal.timeout(4000) }).catch(() => null);
    const invite = answer?.ok ? (await answer.json().catch(() => null))?.result : null;
    if (invite?.title) {
      return guard(new Response(buildListInviteHtml(listInviteMatch[1], invite), {
        status: 200,
        headers: { ...blogHeaders, 'X-Robots-Tag': 'noindex, follow' },
      }));
    }
    return entityMiss(answer?.status === 404 ? null : undefined);
  }

  const costreamMatch = cleanPath.match(/^\/app\/live\/join\/([0-9a-fA-F-]{36})$/);
  if (costreamMatch) {
    const room = await supabaseLookup(
      `live_costreams?id=eq.${encodeURIComponent(costreamMatch[1])}&select=id,host_username,status&limit=1`,
    );
    if (room) {
      return guard(new Response(buildCoStreamHtml(room), {
        status: 200,
        headers: { ...blogHeaders, 'X-Robots-Tag': 'noindex, follow' },
      }));
    }
    return entityMiss(room);
  }

  // A community DEX pool, /dex/<chain>/<token>. The share image is the picture
  // the pool's creator chose, so a pasted pool link shows its own token.
  const dexPoolMatch = cleanPath.match(/^\/dex\/(base|ethereum|robinhood|solana)\/(0x[0-9a-fA-F]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})$/);
  if (dexPoolMatch) {
    const address = dexPoolMatch[1] === 'solana' ? dexPoolMatch[2] : dexPoolMatch[2].toLowerCase();
    const pool = await supabaseLookup(`dex_pools?chain=eq.${dexPoolMatch[1]}&token_address=eq.${encodeURIComponent(address)}&select=*&limit=1`);
    if (pool) {
      return guard(new Response(buildDexPoolHtml(pool), { status: 200, headers: blogHeaders }));
    }
    return entityMiss(pool);
  }

  // A single bounty. /work/<uuid> 301s onto this shape further up, so by the
  // time anything reaches here the number is the only address in play.
  const miniAppMatch = cleanPath.match(/^\/apps\/([a-z0-9][a-z0-9-]{1,39})$/);
  if (miniAppMatch && miniAppMatch[1] !== 'dev') {
    const app = await supabaseLookup(
      `miniapp_apps?slug=eq.${miniAppMatch[1]}&select=slug,domain,name,subtitle,description,icon_url,category,tier,manifest&limit=1`,
    );
    if (app) {
      return guard(new Response(buildMiniAppHtml(app), {
        status: 200,
        headers: app.tier === 'unlisted' ? { ...blogHeaders, 'X-Robots-Tag': 'noindex, follow' } : blogHeaders,
      }));
    }
    // A slug with no app fell through to the proxy and unfurled as the
    // homepage, at 200. Answer it like every other missing entity.
    return entityMiss(app);
  }

  // A shared Builder app. Rendered even when its file can't be read (still
  // building, or gone): the link was shared either way, and the Builder card
  // beats the homepage one.
  const builderPreview = cleanPath.match(BUILDER_PREVIEW_ID);
  if (builderPreview) {
    return guard(new Response(buildBuilderPreviewHtml(builderPreview[1], await fetchBuilderAppMeta(builderPreview[1])), {
      status: 200,
      headers: { ...blogHeaders, 'X-Robots-Tag': 'noindex, follow' },
    }));
  }

  const bountyMatch = cleanPath.match(/^\/bounty\/(\d+)$/);
  if (bountyMatch) {
    const job = await supabaseLookup(
      `work_jobs?job_number=eq.${bountyMatch[1]}&select=*&limit=1`,
    );
    if (job) {
      return guard(new Response(buildBountyHtml(job), {
        status: 200,
        headers: isBountyIndexable(job)
          ? blogHeaders
          : { ...blogHeaders, 'X-Robots-Tag': 'noindex, follow' },
      }));
    }
    return entityMiss(job);
  }

  // Every post shape is normalised onto /app/post/<tokenId> before the proxy,
  // because that is the only one the deployed fn renders. Bare /post/<id>
  // predates `post` joining its system-route list, so it reads the segment as
  // a username and answers 404 — the canonical URL of every post page was
  // being handed to crawlers as a dead end. /posts/<n> and /newpost/<n> it has
  // never heard of at all. The fn emits its own canonical at the /app twin, so
  // the alternate shapes consolidate there instead of competing.
  const ssrKey = ssrCacheKey(request.url);
  const ssrHit = isBot ? await ssrCacheGet(ssrKey) : null;
  if (ssrHit) return ssrHit;

  const browserSlug = browserPublicDocument && !postPageOnly && !(Number(url.searchParams.get('replies')) > 0) && articleSlugOf(pathname);
  const heldPost = (post) => {
    // Built from the address alone: what is held here is served to everyone.
    const plain = new URL(url.origin + pathname);
    if (requestedLocale(url)) plain.searchParams.set('hl', url.searchParams.get('hl'));
    return heldPostDocument(ctx, {
      url, ...post, shell: guardNext,
      render: () => handleRequest(new Request(plain, { headers: { Accept: 'text/html', 'User-Agent': userAgent } }), env, ctx, true),
    });
  };
  if (browserSlug) {
    const held = await heldPost({ slug: browserSlug });
    if (held) return held;
  }

  // A post asked for by number whose slug this colo already knows moves
  // there at once (see postSlugCacheGet).
  const numberedPost = pathname.match(/^\/(?:app\/)?post\/(\d+)\/?$/);
  if (numberedPost) {
    const knownSlug = await postSlugCacheGet(numberedPost[1]);
    if (knownSlug) {
      return guard(new Response(null, { status: 301, headers: { Location: `${APP_URL}/app/post/${knownSlug}${new URL(request.url).search}` } }));
    }
    // A post without a title keeps its number for an address.
    if (browserPublicDocument && !postPageOnly && !(Number(url.searchParams.get('replies')) > 0)) return heldPost({ number: numberedPost[1] });
  }

  let ssrPath = pathname;
  const newPostSlug = pathname.match(/^\/(?:app\/)?newpost\/(\d+)\/?$/);
  const shortPostPath = pathname.match(/^\/posts\/(\d+)(?:\/b(?:\/[^/]+)?)?\/?$/);
  const barePostPath = pathname.match(/^\/post\/(\d+)\/?$/);
  const videoPath = pathname.match(/^\/(?:app\/)?video\/(\d+)\/?$/);
  // The bare /communities/<slug> twin has the same problem one level up: the
  // fn's own system-route list has no `communities` entry, so it read the
  // segment as a username, missed, and 404'd every share of that shape.
  const bareCommunity = pathname.match(/^\/communities\/([^/]+)\/?$/);
  const articleSlug = articleSlugOf(pathname);
  if (articleSlug) {
    const tokenId = await resolveArticleSlugTokenId(articleSlug);
    // Lookup failed: ask crawlers to come back instead of calling it gone.
    if (tokenId === undefined) return entityUnavailable();
    // A confirmed missing slug must not fall through to a generic share card.
    if (tokenId === null) return entityGone();
    ssrPath = `/app/post/${tokenId}`;
  } else if (newPostSlug) {
    const tokenId = await resolveNewPostTokenId(newPostSlug[1]);
    // Unresolvable slug: leave the path alone so the fn's miss lands on the
    // 404 below rather than a 200 carrying the homepage card.
    if (tokenId) ssrPath = `/app/post/${tokenId}`;
  } else if (shortPostPath) {
    ssrPath = `/app/post/${shortPostPath[1]}`;
  } else if (barePostPath) {
    ssrPath = `/app/post/${barePostPath[1]}`;
  } else if (videoPath) {
    ssrPath = `/app/post/${videoPath[1]}`;
  } else if (bareCommunity && bareCommunity[1] !== 'join') {
    ssrPath = `/app/communities/${bareCommunity[1]}`;
  } else if (/^\/%40[^/]+\/?$/i.test(pathname)) {
    // Browsers asking for /@user are sent to /%40user by the asset layer, so
    // that is the form that gets copied and shared. The fn only knows the
    // literal @, and looked up a user called "%40user": a 404 for crawlers on
    // a profile that exists. Same page as /@user, canonical at /user.
    ssrPath = `/@${pathname.slice(4).replace(/\/+$/, '')}`;
  }

  const ssrUrl = `${SUPABASE_FUNCTION_URL}?path=${encodeURIComponent(ssrPath)}&original_url=${encodeURIComponent(request.url)}`;


  try {
    const controller = new AbortController();
    // Increased from 8s → 12s: api.dehub.io is slow for new/uncached posts.
    // The 8s limit was causing timeouts → bots fell through to the React SPA
    // (generic OG image) → 2-3 hour re-scrape delay before seeing the real image.
    const timer = setTimeout(() => controller.abort(), 12000);

    const response = await fetch(ssrUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': userAgent,
        'X-Is-Bot': isBot ? '1' : '0',
      },
    });

    clearTimeout(timer);

    if (!response.ok && response.status !== 404) {
      console.error(`[Edge] SSR returned ${response.status} for ${pathname}`);
      return entityUnavailable();
    }

    let html = await response.text();

    // The deployed Supabase fn still references old X handles (@DeHubApp, @dehub_official);
    // rewrite to the real account until the fn is redeployed. Scoped to meta
    // tags and profile URLs so user content quoting the old handle (or a
    // handle like @DeHubApp2) is never rewritten.
    html = html
      .replaceAll('content="@DeHubApp"', 'content="@riftn_com"')
      .replaceAll('x.com/DeHubApp', 'x.com/riftn_com')
      .replaceAll('twitter.com/DeHubApp', 'x.com/riftn_com')
      // Socials moved to riftn_com; the deployed fn may still print the old ones.
      .replaceAll('content="@dehub_official"', 'content="@riftn_com"')
      .replaceAll('x.com/dehub_official"', 'x.com/riftn_com"')
      .replaceAll('twitter.com/dehub_official"', 'x.com/riftn_com"')
      .replaceAll('t.me/dehub_dhb"', 't.me/riftn_com"')
      .replaceAll('instagram.com/dehub_official/"', 'instagram.com/riftn_com/"')
      .replaceAll('tiktok.com/@dehub_official"', 'tiktok.com/@riftn_com"');

    // The site moved to riftn.com. Until the fn is redeployed it still writes
    // dehub.io page URLs into structured data, og:url and links, which tells
    // search engines the old host is the real one. Point page URLs at riftn.com;
    // image transforms, APIs and well-known files really do stay on dehub.io.
    html = html.replace(
      /https:\/\/(?:www\.)?dehub\.io(?=[/"'?#\s<]|$)(?!\/(?:cdn-cgi|api|_sb|_api|\.well-known|assets)\/)/g,
      APP_URL,
    );

    // Nonexistent entities must be real 404s. The deployed Supabase fn
    // answers 200 with a recognizable generic page for missing posts /
    // profiles / communities; without a 404 every random URL becomes an
    // indexable thin page (infinite soft-404 surface).
    // Scope the title-sniff to ENTITY routes only: static marketing routes
    // newer than the deployed fn's allowlist fall to its generic fallback,
    // whose title matches NOT_FOUND_TITLES — title-sniffing those 404'd live
    // pages (this is exactly what killed /guides/best-web3-social-media-dapps).
    // A future fn deploy can signal explicitly via X-DeHub-NotFound: 1.
    const isEntityRoute =
      ssrPath.includes('/post/') ||
      pathname.includes('newpost/') ||
      pathname.includes('/communities/') ||
      couldBeProfileSegment(firstSegmentOf(pathname), SYSTEM_ROUTES);
    const fnSaysNotFound =
      response.status === 404 || response.headers.get('X-DeHub-NotFound') === '1';
    // A 404 is only honored on ENTITY routes (posts / profiles / communities,
    // where a miss really is a missing entity). On static marketing routes a
    // fn 404 just means the deployed fn's allowlist is stale — passing it
    // through is what de-indexed /pricing. Serve the branded fallback instead.
    if (fnSaysNotFound && !isEntityRoute) {
      // noindex: the fallback body carries the generic homepage title, and a
      // 200 without it would mint exactly the homepage-duplicate cluster this
      // worker exists to prevent. Crawlers retry noindexed 200s, so the page
      // recovers as soon as the fn learns the route.
      return guard(new Response(buildFallbackHtml(pathname, request.url), {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120',
          'Vary': 'User-Agent',
          'X-Robots-Tag': 'noindex',
        },
      }));
    }
    const looksNotFound =
      isEntityRoute &&
      (fnSaysNotFound || NOT_FOUND_TITLES.some((t) => html.includes(t)));
    // The fn reads the post from the API under one shared IP for every
    // crawler, so a burst trips the API's per-IP limit and the fn calls a
    // real post missing. A 404 makes Google drop the page; only say it when
    // the API itself answers 404, otherwise ask the crawler to come back.
    const notFoundPostId = (ssrPath.match(/^\/app\/post\/(\d+)\/?$/) || [])[1];
    const postStatus = looksNotFound && notFoundPostId ? await postLookupStatus(notFoundPostId) : null;
    // Hide the existence of private posts. Never reuse the renderer's card.
    if (postStatus === 'private') return entityNotFound();
    // 'found' or 'unknown': the fn missed a post that is there (or may be).
    if (postStatus === 'found' || postStatus === 'unknown') return entityUnavailable();
    if (looksNotFound) {
      // A post the API confirms is gone (deleted or removed) is a 410, so
      // search engines drop it on the first visit instead of re-checking a
      // 404 for weeks. A video still encoding (or failed) and anything we
      // could not confirm stay 404: those can still turn into a page.
      return guard(new Response(riftnFallbackCard(html), {
        status: postStatus === 'missing' ? 410 : 404,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'public, s-maxage=300',
          'Vary': 'User-Agent',
          'X-Robots-Tag': 'noindex',
        },
      }));
    }

    // The prerendered page's only control is a link to its own URL. For a
    // crawler that is harmless; for anything else it is a button that reloads
    // the page it is already on — the reported dead "View on Riftn". Point it
    // at the escape hatch, which forces the SPA for any user agent.
    html = html.replace(
      /<a href="(https:\/\/[^"]+)"([^>]*)>(View on Riftn)<\/a>/g,
      (m, href, attrs, label) => `<a class="dh-cta" href="${appHref(href)}" rel="nofollow">${label}</a>`,
    );

    if (!html.includes('og:locale')) {
      html = html.replace('</head>', () => `${ogLocaleTag()}</head>`);
    }

    // Canonical: SSR pages historically had none, letting ?param URLs and
    // /app-prefixed twins index as duplicates. Referral landings (/r/<code>)
    // get noindex ONLY — Google ignores cross-URL canonicals on noindexed
    // pages, so pairing the two just sends mixed signals.
    //
    // Everything else gets its URL set here rather than trusted from the fn.
    // For the homepage (and any other non-entity route) the fn builds
    // canonical, og:url and twitter:url from original_url — query and mirror
    // host included — so /?utm_source=x, /?fbclid=…, /?ref=… and /?hl=xx each
    // declared themselves the canonical homepage. Entity pages keep the fn's
    // canonical, which is deliberately a different shape from the request
    // (/posts/5 → /app/post/5, /@x → /x), minus any query it picked up.
    // localizePage below swaps in the ?hl= self-canonical only for a locale
    // the page is actually translated into.
    const isReferral = /^\/r\/[A-Za-z0-9]+/.test(pathname);
    const canonicalUrl = `${APP_URL}${canonicalizePath(pathname)}`;
    if (isReferral) {
      html = await refreshReferralCard(html, pathname, request.url);
      if (!html.includes('og:url')) {
        html = html.replace('</head>', () => `<meta property="og:url" content="${request.url}"></head>`);
      }
      html = html.replace(/<link rel="canonical"[^>]*>/gi, '');
    } else {
      let pageUrl = canonicalUrl;
      if (isEntityRoute) {
        const fnCanonical = (html.match(/<link\s+rel="canonical"\s+href="([^"]*)"/i) || [])[1];
        if (fnCanonical && fnCanonical.startsWith(`${APP_URL}/`)) pageUrl = fnCanonical.replace(/[?#].*$/, '');
      }
      html = setPageUrl(html, pageUrl);
    }

    // Profile titles from the deployed fn are CTA-first ("Join @x on Riftn
    // today!") — entity-led titles rank and read better in SERPs.
    html = html.replace(/Join @([A-Za-z0-9_.-]+) on Riftn today!/g, '@$1 on Riftn, posts, videos &amp; profile');

    // …and its titles/descriptions are raw post text and bios: unbounded and
    // full of newlines. Runs after the rewrite above so the profile title it
    // installs is measured, and before the card swap, which matches on
    // og:image only.
    html = normalizeProxiedMeta(html);

    // …and where the fn had no body or bio to describe the page with, it
    // fell back to one sentence per author; build a page-specific one (see
    // enrichPostMeta). The post branch costs one API read, only for a post
    // with no body.
    const proxiedPostId = (ssrPath.match(/^\/app\/post\/([^/?#]+)/) || [])[1];
    const proxiedSegments = cleanPath.split('/').filter(Boolean);
    const proxiedHandle =
      proxiedSegments.length === 1 && couldBeProfileSegment(firstSegmentOf(cleanPath), SYSTEM_ROUTES)
        ? ((html.match(/<link rel="canonical" href="https:\/\/(?:riftn\.com|dehub\.io)\/([^"/?#]+)">/) || [])[1] || proxiedSegments[0])
        : '';
    // An old handle and a wallet address answer with the person's page, whose
    // address is /<handle>. Send crawlers there instead of serving a copy:
    // Search Console listed the copies as alternate pages.
    if (proxiedHandle && proxiedSegments.length === 1) {
      let asked = proxiedSegments[0];
      try { asked = decodeURIComponent(asked); } catch { /* keep raw */ }
      if (asked.replace(/^@/, '').toLowerCase() !== proxiedHandle.toLowerCase() && couldBeProfileSegment(proxiedHandle.toLowerCase(), SYSTEM_ROUTES)) {
        return new Response(null, {
          status: 301,
          headers: {
            Location: `${APP_URL}/${proxiedHandle}`,
            'Cache-Control': 'public, s-maxage=3600',
            'Vary': 'User-Agent',
          },
        });
      }
    }
    let postShareRecord = null;
    let profileShareAccount = null;
    let aiReserved = false;
    if (proxiedPostId) {
      // Every post, not just a bodyless one: the title work in enrichPostMeta
      // has to reach the posts that DO have body text, because those are
      // exactly the ones still carrying whatever the phone named the file.
      // The record is fetched only where its postType and category list are
      // read — the description rewrite — so a post that needs nothing but a
      // title still costs no API call: the author comes off the page's own
      // JSON-LD and the format off the og:video sniff.
      // The record is read for every post now, not only a bodyless one: the
      // comments ride on it, and the comments are the page's content. A post
      // page was 66 words — the caption and the nav — with its whole
      // conversation left on the API. One bounded read, five-second cap, and
      // a miss costs the sections, not the page.
      const record = await fetchPostRecord(proxiedPostId);
      postShareRecord = record;
      if (browserPublicDocument && !publicThreadAllowed(record)) return guardNext();
      // An article lives at its readable slug. Asked for by number (or any
      // other shape), it moves there for good, keeping ?ref and the rest of
      // the query; asked for by slug, every self-link on the page says so.
      const recordSlug = readableSlug(record?.articleSlug);
      if (recordSlug && /^[a-z0-9-]+$/.test(recordSlug)) {
        if (articleSlug !== recordSlug && (articleSlug || /^\/(?:app\/)?(?:post|newpost)\/\d+\/?$/.test(pathname))) {
          const search = new URL(request.url).search;
          if (numberedPost && numberedPost[1] === String(proxiedPostId)) postSlugCachePut(ctx, numberedPost[1], recordSlug);
          return guard(new Response(null, { status: 301, headers: { Location: `${APP_URL}/app/post/${recordSlug}${search}` } }));
        }
        html = html.split(`${APP_URL}/app/post/${proxiedPostId}"`).join(`${APP_URL}/app/post/${recordSlug}"`);
      } else if (!record && articleSlug && articleSlug !== proxiedPostId) {
        // The record read failed (limit or timeout) on a page asked for by its
        // slug. The slug already resolved to this post, so the page still
        // lives at the slug: without this its canonical pointed at
        // /app/post/<id>, which 301s back here, on about a third of crawls.
        html = html.split(`${APP_URL}/app/post/${proxiedPostId}"`).join(`${APP_URL}/app/post/${articleSlug}"`);
      }
      aiReserved = aiTrainingReserved(record && record.minterUser && record.minterUser.customs);
      html = enrichPostMeta(html, proxiedPostId, record);
      const liveCopy = publicThreadAllowed(record) && liveShareCopy(record, postAuthor(html, record, null), { titleMax: 70 });
      if (liveCopy) html = enrichLivePostMeta(html, liveCopy);
      // oEmbed discovery: WordPress, Ghost, Iframely, Embedly and Mastodon's
      // link cards turn a pasted post link into the embedded post.
      const oembedTag = ['c', 'comment', 'replies'].some(key => url.searchParams.has(key)) ? '' : oembedLinkTag(APP_URL, record);
      if (oembedTag) html = html.replace('</head>', () => `${oembedTag}</head>`);
      // The VideoObject is repaired first, while it is still its own node;
      // socialPostingLd then nests it under the post as it stands.
      const postUrl = APP_URL + '/app/post/' + encodeURIComponent(recordSlug || readableSlug(articleSlug) || proxiedPostId);
      html = enrichVideoPost(html, record, postUrl);
      const pageParam = url.searchParams.get('replies') || '0';
      const page = /^\d{1,5}$/.test(pageParam) ? Number(pageParam) : 0;
      const readable = publicThreadAllowed(record);
      const thread = readable && (record.commentCount || record.comments?.length || page || url.searchParams.has('c') || url.searchParams.has('comment'))
        ? await readThreadPage(proxiedPostId, page, url.searchParams.get('c') || url.searchParams.get('comment')) : null;
      if (page && !thread) return entityUnavailable();
      if (page && !thread.items.length) return entityNotFound();
      const threadRecord = readable ? { ...record, comments: thread?.items || record.comments } : null;
      const nodes = threadNodes(threadRecord, postUrl);
      const focus = url.searchParams.get('c') || url.searchParams.get('comment');
      if (readable && focus && /^\d+$/.test(focus) && !NOINDEX_META.test(html)) {
        const replies = [...nodes];
        for (const reply of replies) {
          if (reply.url === postUrl + '?c=' + focus + '#comment-' + focus) {
            const label = reply.author?.name ? `Reply by ${reply.author.name} on Riftn` : 'Reply on Riftn';
            replyPreview = { title: truncate(label, 70), description: truncate(reply.text, 160), url: postUrl + '?c=' + focus };
            break;
          }
          if (reply.comment) replies.push(...reply.comment);
        }
      }
      const pageUrl = page ? postUrl + '?replies=' + page : postUrl;
      if (page) html = html.replace(/<link rel="canonical" href="[^"]*">/, '<link rel="canonical" href="' + pageUrl + '">');
      const body = readable ? cleanComposerText(record.articleBody || record.description) : '';
      // The public byline still links to the author when the thread is
      // withheld. Pass only that handle separately from the gated content.
      const bylineHandle = record?.mintername || record?.username || '';
      html = rewriteJsonLd(html, (ld) => socialPostingLd(ld, readable ? { ...record, description: body } : null, nodes, bylineHandle));
      if (liveCopy && !page && !NOINDEX_META.test(html)) {
        const thumbnail = decodeFnText(html.match(/<meta property="og:image" content="([^"]+)"/i)?.[1] || '');
        const video = broadcastVideo(record, liveCopy, postUrl, thumbnail);
        const replay = video && publicReplayFile(record);
        if (replay) {
          video.contentUrl = replay;
          video.mainEntityOfPage = postUrl;
          video['@id'] = postUrl + '#video';
          if (bylineHandle) video.author = boardAuthor(postAuthor(html, record, null) || bylineHandle, bylineHandle);
          html = enrichVideoPost(html, { postType: 'video', videoUrl: replay }, postUrl);
        }
        if (video) html = html.replace('</head>', () => `<script type="application/ld+json">${jsonLdScript(video)}</script></head>`);
      }
      // Point the button at the post's own address: the numbered one it
      // arrives with redirects here.
      html = html.replace(/(<a class="dh-cta" href=")[^"]*(")/, (_, open, close) => open + appHref(postUrl) + close);
      html = injectPostByline(html, record, (segment) => couldBeProfileSegment(segment, SYSTEM_ROUTES));
      const minter = String((record && record.minter) || '').toLowerCase();
      const byAuthor = minter ? await fetchFeedRows(`minter=${minter}`, 7) : [];
      const others = byAuthor.filter((r) => String(r.tokenId) !== String(proxiedPostId)).slice(0, 6);
      const who = String(
        (record && (record.minterDisplayName || record.displayName || record.mintername || record.username)) || '',
      ).replace(/\s+/g, ' ').trim();
      html = injectBeforeCta(
        html,
        postFactsHtml(record) +
          (body ? '<p class="dh-post-text" style="white-space:pre-wrap">' + escHtml(body) + '</p>' : '') +
          commentsHtml(threadRecord, nodes) +
          (page ? '<a href="' + postUrl + (page > 1 ? '?replies=' + (page - 1) : '') + '">Previous replies</a> ' : '') +
          (thread?.hasMore ? '<a href="' + postUrl + '?replies=' + (page + 1) + '">Next replies</a>' : '') +
          postListHtml(who ? `More from ${who}` : 'More from this creator', others, { author: false }),
      );
      thinPost = readable && !browserPublicDocument && !postHasSubstance(record);
    } else if (proxiedHandle) {
      // The account record is the authority on the wallet and the post count;
      // the avatar URL is only a fallback for the wallet (a profile with no
      // avatar has none, and its posts were never listed).
      const account = await fetchAccountInfo(proxiedHandle);
      profileShareAccount = account;
      aiReserved = aiTrainingReserved(account && account.customs);
      html = enrichProfileMeta(html, proxiedHandle, account && account.displayName);
      // Feed readers find the profile's RSS from the page itself.
      if (account && !account.isPrivate) {
        const feedHandle = String(account.username || proxiedHandle);
        // A function replacer: the display name is user text, and a `$&` or
        // `` $` `` in a plain replacement string would splice the page in.
        html = html.replace(
          '</head>',
          () => `<link rel="alternate" type="application/rss+xml" title="${escHtml(`${account.displayName || feedHandle} on Riftn`)}" href="${escHtml(profileFeedUrl(APP_URL, feedHandle))}"></head>`,
        );
      }
      // rel="me" for each link in the profile fields, so another site — a
      // Mastodon profile, a personal page — can prove this Riftn profile
      // links back to it. Those checks read the HTML and run no script.
      // A verified GitHub joins them; it is proven, so it is also a sameAs below.
      const relMe = [...profileFieldLinks(account), verifiedGithubUrl(account)].filter(Boolean).map((href) => `<link rel="me" href="${escHtml(href)}">`).join('');
      if (relMe) html = html.replace('</head>', () => `${relMe}</head>`);
      const address = String((account && account.address) || '').toLowerCase() || profileAddressOf(html);
      // A hundred is as far back as a signed-out reader gets. Past the first
      // few, only posts search may list: the older ones are here to be found.
      const rows = address ? await fetchFeedRowsOrNull(`minter=${address}`, 100) : null;
      const listed = (rows || []).filter((row, i) => i < 12 || postQualifiesForSitemap(row));
      html = injectBeforeCta(html, postListHtml('Recent posts', listed, { author: false }));
      if (profileHasNoPosts(account, rows)) html = noindexPage(html);
    }

    // Communities: private ones are shareable by link but not for the index,
    // and test or empty ones are thin — the same gate as stores and events.
    // The fn's HTML says neither, so one row read decides. A failed read
    // leaves the page as it was.
    let communityRow = null;
    const communitySlug = (ssrPath.match(/^\/app\/communities\/([^/?#]+)/) || [])[1];
    if (communitySlug) {
      html = fixCommunityPossessive(html);
      let slug = communitySlug;
      try { slug = decodeURIComponent(slug); } catch { /* keep raw */ }
      const community = await supabaseRow(
        `communities?slug=eq.${encodeURIComponent(slug)}&select=name,description,avatar_url,banner_url,is_private&limit=1`,
      );
      communityRow = community;
      if (
        community &&
        (community.is_private ||
          entityLooksThin({
            name: community.name,
            description: community.description,
            image: community.avatar_url || community.banner_url,
          }))
      ) {
        html = noindexPage(html);
      }
    }
    // Share images the fn points at that 403, carry no content type, or
    // redirect to the logo (see repairProxiedImages).
    if (isEntityRoute) {
      html = repairProxiedImages(html);
    }
    if (proxiedHandle) {
      html = profileBannerCard(html);
      html = logoCardDimensions(html);
      // The rendered card when the account read succeeded; the padded avatar
      // above stays as the fallback when it did not.
      html = applyProfileShareImage(html, profileShareAccount);
    }
    // Structured data and cards on the rest of the fn's entity pages: a
    // profile as ProfilePage, a community as a page rather than a rival brand
    // Organization, and post/community images as true 1200x630 cards.
    const proxiedCommunity = !proxiedPostId && /^\/app\/communities\/[^/?#]+/.test(ssrPath);
    if (proxiedPostId) {
      html = applyPostShareImage(dropTwitterPlayer(cardProxiedImage(html)), postShareRecord);
    } else if (proxiedHandle) {
      const verifiedLinks = [verifiedGithubUrl(profileShareAccount)].filter(Boolean);
      html = rewriteJsonLd(html, (ld) => profilePageLd(ld, proxiedHandle, verifiedLinks));
    } else if (proxiedCommunity) {
      // A public community shares its own card: name, size and picture. The bare
      // avatar sat between two black bars, and with none only the logo showed.
      // A private one, or a failed read, keeps the page's own picture.
      const ownSlug = communitySlug || '';
      if (communityRow && !communityRow.is_private && /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(ownSlug)) {
        const card = entityShareImageUrl('community', ownSlug);
        html = html.replace(/(<meta (?:property="og:image(?::secure_url)?"|name="twitter:image") content=")[^"]*(">)/g, (_, a, b) => `${a}${card}${b}`);
      }
      html = cardProxiedImage(rewriteJsonLd(html, communityPageLd));
    }


    // The deployed fn points og:image at the 200-square logo, and for its own
    // static routes at Legacy CDN paths (`/__l5e/assets-v1/...`) that nothing
    // has served since the Cloudflare migration — the SPA catch-all answers
    // those 200 text/html, so crawlers download the React shell where a PNG
    // should be. Swap in the route's card. Entity routes are left alone: a post
    // or profile resolves to its own media, which beats any generic card.
    if (!isEntityRoute) {
      const cardKey = pathname === '/' ? 'home' : canonicalizePath(pathname).replace(/^\/+/, '').toLowerCase();
      const card = shareImage(cardKey);
      if (card !== SHARE_IMAGE) {
        html = html
          .replace(/(<meta property="og:image(?::secure_url)?" content=")[^"]*(">)/g, `$1${card}$2`)
          .replace(/(<meta name="twitter:image" content=")[^"]*(">)/g, `$1${card}$2`)
          .replace(/(<meta property="og:image:width" content=")[^"]*(">)/g, '$11200$2')
          .replace(/(<meta property="og:image:height" content=")[^"]*(">)/g, '$1630$2')
          .replace(/(<meta property="og:image:type" content=")[^"]*(">)/g, '$1image/jpeg$2')
          .replace(/(<meta name="twitter:card" content=")[^"]*(">)/g, '$1summary_large_image$2');
        if (!html.includes('og:image:width')) {
          html = html.replace('</head>', '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"></head>');
        }
      }
    }

    html = riftnFallbackCard(html);

    // Footer nav in the deployed fn's HTML links /app/* twins of canonical
    // pages; route internal link equity straight to the canonical URLs. The
    // edge-rendered sections and marketing pages count too — /app/explore,
    // /app/stages and /app/stake all have a bare canonical twin.
    html = html.replace(/href="(?:https:\/\/(?:riftn\.com|dehub\.io))?\/app\/([a-z0-9-]+)"/g, (m, seg) =>
      SSR_STATIC_ROUTES.has(seg) || Object.hasOwn(SECTION_PAGES, seg) || Object.hasOwn(MARKETING_PAGES, seg)
        ? `href="${APP_URL}/${seg}"`
        : m);
    // Bare /guides is only a 301 to the blog index.
    html = html.replace(/href="(?:https:\/\/(?:riftn\.com|dehub\.io))?\/guides\/?"/g, `href="${APP_URL}/docs/blog"`);

    // Homepage for bots was a ~70-word shell with nav-only links, leaving
    // posts/profiles crawlable solely via sitemap. Inject the latest posts
    // as real links so crawlers get content and crawl paths.
    if (pathname === '/') {
      // Bot and browser titles must not diverge; align to the SPA title.
      html = html.replace(FN_HOME_TITLE, HOME_TITLE);
      html = html.replaceAll(HOME_TITLE_LEGACY, HOME_TITLE);
      html = html.replaceAll(HOME_TITLE_PREVIOUS, HOME_TITLE);
      // …and the description: the fn's is a different sentence from the one
      // in index.html, so the two variants disagreed on what Riftn is.
      html = html.replace(
        /(<meta (?:property|name)="(?:description|og:description|twitter:description)" content=")[^"]*(">)/g,
        (m, a, b) => `${a}${escFnAttr(HOME_DESCRIPTION)}${b}`,
      );
      // The fn's WebSite node carries the old sentence too.
      html = html.replace(
        /("@type":"WebSite"[^}]*?"description":")[^"]*(")/,
        (m, a, b) => `${a}${escJsonText(HOME_DESCRIPTION)}${b}`,
      );
      // Retired SearchAction off, square logo on (see homeJsonLd).
      html = rewriteJsonLd(html, homeJsonLd);
      // Search Console ownership. The tag lives in index.html, which only
      // browsers ever receive — every bot UA gets this rendered HTML instead,
      // and it had no tag at all. Verification survives today purely because
      // Google's checker announces itself as `Google-Site-Verification/1.0`,
      // which matches nothing in BOT_UA_PATTERN and so falls through to the
      // SPA shell. Anything that re-checks as Googlebot sees an unverified
      // site and access to the property goes away quietly — and URL Inspection
      // (Google-InspectionTool) already renders this HTML, so the tag is
      // missing from the one view used to debug indexing.
      if (!html.includes('google-site-verification')) {
        html = html.replace('</head>', () => `<meta name="google-site-verification" content="${GOOGLE_SITE_VERIFICATION}"></head>`);
      }
      // Entity repair on the deployed fn's Organization JSON-LD: its only
      // sameAs pointed at a dead account, so Google couldn't reconcile the
      // brand's real properties into one entity.
      if (html.includes('"sameAs"')) {
        html = html.replace(/"sameAs":\s*\[[^\]]*\]/, JSON.stringify({ sameAs: ORG_SAME_AS }).slice(1, -1));
      } else {
        html = html.replace('</head>', () => `<script type="application/ld+json">${jsonLdScript({ '@context': 'https://schema.org', ...ORG_JSONLD })}</script></head>`);
      }
      // What Riftn IS, in prose. Injected before the nav so it is the first
      // body content a crawler reads — this is the copy the "dehub" brand term
      // has to land on after dehub.net's 301, and it mirrors HomeIntro.tsx in
      // the SPA so the signed-out browser variant says the same thing.
      html = html.replace('</body>', `${HOME_INTRO_HTML}</body>`);
      // Primary section nav: the homepage bot HTML had no links to Explore /
      // Video Feed / Shorts / Music / TV, so crawlers only ever found profiles
      // and posts — which is why Google's sitelinks were random "@user" pages.
      // A consistent nav here makes these sections the strongest sitelink
      // candidates. Injected first so it sits above the blog link + post list.
      html = html.replace('</body>', `<section style="max-width:600px;margin:24px auto;text-align:left">${primaryNavHtml('/')}</section></body>`);
      // The money guides, right under the section nav (see HOME_GUIDE_LINKS).
      html = html.replace('</body>', `<section style="max-width:600px;margin:24px auto;text-align:left">${homeGuidesHtml()}</section></body>`);
      // Blog was linked from nowhere in bot HTML — give crawlers a path in.
      html = html.replace('</body>', `<p style="max-width:600px;margin:16px auto"><a href="${APP_URL}/docs/blog">Riftn Blog | news, guides &amp; product updates</a></p></body>`);
      try {
        const feedRes = await fetch(
          'https://api.dehub.io/api/feed?page=1&limit=10&sortBy=createdAt&sortOrder=desc&status=minted',
          { signal: AbortSignal.timeout(5000) }
        );
        if (feedRes.ok) {
          const feed = await feedRes.json();
          const items = (feed.result || []).filter((p) => p && p.tokenId && p.name).slice(0, 10);
          if (items.length) {
            const links = items.map((p) => {
              const t = escHtml(String(p.name).slice(0, 90));
              const authorName = escHtml(p.minterDisplayName || p.mintername || p.minterUsername || '');
              // Dotted handles other than `.eth` can't be SSR'd (the
              // static-asset skip excludes them) — linking one creates a crawl
              // path that dead-ends at the SPA shell. This field carries a
              // username, which cannot contain a dot at all, so in practice it
              // only ever drops junk; the check tracks couldBeProfileSegment so
              // the two cannot drift into disagreeing.
              const authorUserRaw = String(p.minterUsername || p.mintername || '').replace(/[^A-Za-z0-9_.-]/g, '');
              const authorUser = couldBeProfileSegment(authorUserRaw.toLowerCase(), SYSTEM_ROUTES) ? authorUserRaw : '';
              return `<li style="margin:6px 0"><a href="${APP_URL}/app/post/${postLinkSegment(p)}">${t}</a>${authorUser ? ` by <a href="${APP_URL}/${authorUser}">${authorName}</a>` : ''}</li>`;
            }).join('');
            html = html.replace('</body>', () => `<section style="max-width:600px;margin:24px auto;text-align:left"><h2 style="font-size:16px">Latest on Riftn</h2><ul style="list-style:none;padding:0">${links}</ul></section></body>`);
          }
        }
      } catch (e) {
        console.error('[Edge] latest-posts inject skipped:', e);
      }
    }

    // The localised homepage when ?hl= names one, otherwise the English page
    // carrying its hreflang cluster (see localizePage). The homepage ships 110
    // UI locales and had no cluster at all, so every one of them was a
    // duplicate of the English page rather than a variant of it. A referral
    // landing is noindex and gets no cluster — annotating a page we ask Google
    // to ignore just spends the annotation.
    if (pathname === '/' && !isReferral) {
      const table = await seoI18nTable(env, request.url);
      const localeRedirect = unservedLocaleRedirect(url, '/', table);
      if (localeRedirect) return redirect301(localeRedirect);
    }

    // The fn still writes the old name and long dashes into the head.
    html = plainBrandHead(html);

    // Last, so no later robots rewrite (noindexPage) drops the opt-out.
    if (aiReserved) html = reserveAiTraining(html);
    const robotsHeader = [isReferral ? 'noindex' : '', aiReserved ? 'noai, noimageai' : ''].filter(Boolean).join(', ');
    const rendered = await guard(new Response(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': !isBot ? 'private, no-cache' : liveShareState(postShareRecord) ? 'no-store'
          : 'public, s-maxage=300, stale-while-revalidate=600',
        'Vary': 'User-Agent',
        'X-Powered-By': 'DeHub-Edge-SEO',
        ...(robotsHeader ? { 'X-Robots-Tag': robotsHeader } : {}),
        ...(aiReserved ? { 'tdm-reservation': '1' } : {}),
        ...(postPageOnly && liveShareState(postShareRecord) ? { [POST_PAGE_HEADER]: 'live' } : {}),
      },
    }), publicThreadAllowed(postShareRecord) ? proxiedPostId : '', proxiedHandle, !!liveShareState(postShareRecord));
    if (isBot && rendered.status === 200 && !liveShareState(postShareRecord)) ssrCachePut(ctx, ssrKey, rendered);
    return rendered;
  } catch (e) {
    if (e.name === 'AbortError') {
      console.error(`[Edge] SSR timeout for ${pathname}`);
    } else {
      console.error('[Edge] Error:', e);
    }
    // On timeout/error, previewers get a minimal branded OG page so they don't
    // cache the generic React SPA index.html (which causes the 2-3 hr
    // re-scrape delay). Search engines get a 503 and come back: the stand-in
    // carries a generic title, and at 200 it was indexable at the entity URL.
    return entityUnavailable();
  }
}


// Keep X's image URL on Riftn. Only the existing, fixed card transforms
// may be fetched, never an arbitrary URL supplied by a reader.
const X_CARD_PATH = '/_og/x-card/v2.jpg';
function trustedCardTransform(value) {
  if (!value?.startsWith(IMAGE_TRANSFORM_BASE) || value.length > 2048) return false;
  const rest = value.slice(IMAGE_TRANSFORM_BASE.length);
  const slash = rest.indexOf('/');
  if (![CARD_COVER, CARD_PAD, 'format=jpeg,width=1200,height=630,fit=pad,background=%23000000'].includes(rest.slice(0, slash))) return false;
  const source = rest.slice(slash + 1);
  if (/[\s\\#]|\.\.|%2e/i.test(source)) return false;
  return onMedia(source) || source.startsWith(TRANSFORM_SOURCE_ORIGIN + '/_og/storage/');
}

/** A picture X can show, or null. `manual`: Workers has no redirect: 'error', and asking for it threw on every call. */
async function xCardPicture(href, cf) {
  try {
    const response = await fetch(href, { redirect: 'manual', signal: AbortSignal.timeout(4500), ...(cf ? { cf } : {}) });
    if (response.status !== 200 || Number(response.headers.get('content-length')) >= 5000000) {
      await response.body?.cancel();
      return null;
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    const type = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 ? 'image/jpeg'
      : bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71 ? 'image/png'
        : bytes[0] === 82 && bytes[1] === 73 && bytes[8] === 87 && bytes[9] === 69 ? 'image/webp' : '';
    return type && bytes.length < 5000000 ? { bytes, type } : null;
  } catch { return null; }
}

async function xCardAsset(url, env) {
  const source = url.searchParams.get('image');
  if (!trustedCardTransform(source)) return new Response(null, { status: 404 });
  // The worker cannot load its own zone's /cdn-cgi/image/ URL, so the resize is
  // asked for on the fetch of the picture itself; the file as uploaded is next.
  const rest = source.slice(IMAGE_TRANSFORM_BASE.length);
  // Stored pictures are read where they live: /_og/storage/ is this worker again.
  const picture = rest.slice(rest.indexOf('/') + 1)
    .replace(TRANSFORM_SOURCE_ORIGIN + OG_SOURCE_PREFIX + 'storage/', SUPABASE_STORAGE_PUBLIC + '/');
  const image = rest.startsWith('fit=pad')
    ? { fit: 'pad', width: 1200, height: 630, background: '#000000', format: 'jpeg', quality: 80 }
    : { fit: 'cover', width: 1200, height: 630, format: 'jpeg', quality: 80 };
  for (const cf of [{ image }, null]) {
    const card = await xCardPicture(picture, cf);
    if (card) {
      return new Response(card.bytes, { headers: {
        'Content-Type': card.type, 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff',
      } });
    }
  }
  const fallback = await env.ASSETS.fetch(new Request(shareImage('fallback')));
  return new Response(fallback.body, { status: fallback.status, headers: {
    'Content-Type': fallback.headers.get('content-type') || 'image/jpeg', 'Cache-Control': 'no-store',
  } });
}

function xCardHead(html, url) {
  return html.replace(/<head\b[^>]*>[\s\S]*?<\/head>/i, head => {
    const tags = [];
    const rest = head.replace(/<meta\s+(?:name|property)="(?:twitter:|og:)[^"]+"[^>]*>/gi, tag => {
      tags.push(tag);
      return '';
    });
    const value = key => tags.find(t => t.includes('="' + key + '"'))?.match(/content="([^"]*)"/)?.[1];
    const path = url.pathname.replace(/^\/(?:app\/)?|\/$/g, '');
    const original = value('og:image') || value('twitter:image');
    let image = original;
    if (!image || (path && image.startsWith(APP_URL + '/og/home.jpg'))) {
      image = shareImage(OG_CARD_ROUTES.has(path) ? path : 'fallback');
    }
    if (trustedCardTransform(image)) image = APP_URL + X_CARD_PATH + '?image=' + encodeURIComponent(image.replace(/&amp;/g, '&'));
    if (image.startsWith(APP_URL + '/og/')) image = image.replace(/\?v=\d+$/, '?v=' + (Number(OG_CARD_REV) + 1));
    const keep = tags.filter(t => !/="(?:twitter:card|twitter:image|og:image|og:image:secure_url)"/i.test(t));
    const safe = escHtml(image.replace(/&amp;/g, '&'));
    const card = '<meta name="twitter:card" content="summary_large_image">\n' +
      '<meta name="twitter:image" content="' + safe + '">\n<meta property="og:image" content="' + safe + '">';
    return rest.replace(/^(<head\b[^>]*>(?:\s*<meta charset=[^>]+>)?)/i, prefix => prefix + '\n' + card + '\n' + keep.join('\n') + '\n');
  });
}

export default {
  async fetch(request, env, ctx) {
    const target = new URL(request.url);
    const publicRead = target.origin === APP_URL && ['GET', 'HEAD'].includes(request.method);
    const twitter = publicRead && /\bTwitterbot\b/i.test(request.headers.get('User-Agent') || '');
    if (twitter && target.searchParams.get(APP_ESCAPE_PARAM) === '1' && !/^\/(?:api|_api|_sb|auth)\//.test(target.pathname)) {
      target.searchParams.delete(APP_ESCAPE_PARAM);
      request = new Request(target, request);
    }
    const response = await handleRequest(request, env, ctx);
    if (!response.headers.get('content-type')?.toLowerCase().startsWith('text/html')) return response;
    const url = new URL(request.url);
    if (url.hostname !== 'riftn.com' || url.protocol !== 'https:') return response;
    // Apply the same policy after cache hits and rendering. Embeds and relay
    // responses have their own framing contracts.
    if (embedRoute(url.pathname) || chatEmbedRoute(url.pathname) || url.pathname.startsWith('/_sb/')) return response;
    const headers = new Headers(response.headers);
    if (!headers.has('Strict-Transport-Security')) headers.set('Strict-Transport-Security', 'max-age=31536000');
    if (!headers.has('Content-Security-Policy')) {
      headers.set('Content-Security-Policy', "base-uri 'self'; object-src 'none'; frame-ancestors 'self'");
      if (!headers.has('X-Frame-Options')) headers.set('X-Frame-Options', 'SAMEORIGIN');
    }
    const searchBot = isSearchBotUa(request.headers.get('User-Agent') || '');
    if ((twitter || searchBot) && request.method === 'GET' && response.status === 200 && !/^\/(?:api|_api|_sb|auth)\//.test(url.pathname)) {
      headers.delete('content-length');
      headers.delete('content-encoding');
      headers.delete('etag');
      if (!/user-agent/i.test(headers.get('vary') || '')) headers.append('Vary', 'User-Agent');
      const html = await response.text();
      return new Response(twitter ? xCardHead(html, url) : withoutAppEscape(html), { headers });
    }
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  },
};
