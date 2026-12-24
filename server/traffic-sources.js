/**
 * Who a day's page views came from: /api/stats/sources?date=YYYY-MM-DD
 *
 * /api/stats counts every page the edge serves, crawlers and scripts included.
 * This splits one day of that count into named sources, so a rise can be
 * explained instead of guessed at. Totals only: no addresses, no paths and no
 * raw browser strings leave here. `guideViews` is the part of a source's views
 * that went to riftn.com/guides, which shows whether new guides brought it in.
 *
 * Cloudflare samples this dataset, so the split is an estimate and its sum can
 * differ a little from the exact daily total, which is returned next to it.
 */

/** Raise this when sources are named differently, so saved days are read again. */
export const TRAFFIC_SPLIT = 2;
export const TRAFFIC_LOOKBACK_DAYS = 30;
const ROW_LIMIT = 10000;
const COUNTRY_LIMIT = 12;

/** Crawlers and fetchers that say who they are. First match wins. */
const NAMED = [
  [/gptbot/i, "ChatGPT's crawler (GPTBot)", 'ai'],
  [/oai-searchbot|oai-adsbot/i, 'ChatGPT search', 'ai'],
  [/chatgpt-user/i, 'ChatGPT opening links for its users', 'ai'],
  [/claude-user/i, 'Claude opening links for its users', 'ai'],
  [/claudebot|claude-searchbot|claude-web|anthropic-ai/i, "Claude's crawler", 'ai'],
  [/perplexity/i, 'Perplexity', 'ai'],
  [/google-notebooklm|gemini-deep-research|google-cloudvertexbot|google-agent/i, "Google's AI tools", 'ai'],
  [/meta-externalagent|meta-externalfetcher|meta-webindexer|facebookbot/i, "Meta's AI crawler", 'ai'],
  [/bytespider|tiktokspider/i, "ByteDance's crawler", 'ai'],
  [/amazonbot|amzn-/i, "Amazon's crawler", 'ai'],
  [/ccbot/i, 'Common Crawl', 'ai'],
  [/keenable/i, 'Keenable', 'ai'],
  [/linkup/i, 'Linkup', 'ai'],
  [/mistralai|cohere|diffbot|youbot|exabot|tavily|firecrawl|ai2bot/i, 'Other AI crawlers', 'ai'],
  [/googlebot|google-inspectiontool|googleother|storebot-google|adsbot-google|mediapartners-google|apis-google|feedfetcher|google-read-aloud|google-site-verification/i, "Google's search crawler", 'search'],
  [/bingbot|bingpreview|msnbot|adidxbot/i, "Bing's search crawler", 'search'],
  [/applebot/i, "Apple's crawler", 'search'],
  [/yandex/i, 'Yandex', 'search'],
  [/baiduspider/i, 'Baidu', 'search'],
  [/petalbot/i, 'Petal (Huawei)', 'search'],
  [/duckduckbot|duckassistbot/i, 'DuckDuckGo', 'search'],
  [/seznambot|qwant|yeti\/|sogou|slurp|bravebot|mojeek/i, 'Other search engines', 'search'],
  [/ahrefs|semrush|mj12bot|dotbot|dataforseo|barkrowler|serpstat|seokicks|blexbot|screaming frog|siteaudit/i, 'SEO tools', 'seo'],
  [/facebookexternalhit|facebookcatalog|facebot|whatsapp|instagram.*bot/i, 'Facebook, Instagram and WhatsApp link previews', 'preview'],
  [/twitterbot/i, 'X link previews', 'preview'],
  [/telegrambot/i, 'Telegram link previews', 'preview'],
  [/discordbot/i, 'Discord link previews', 'preview'],
  [/slackbot|slack-img|linkedinbot|skypeuripreview|embedly|iframely|pinterest|redditbot|cardyb|bluesky|mastodon|vkshare|snapchat|viber|line-poker/i, 'Other link previews', 'preview'],
  [/riftn|dehub/i, "Riftn's own services", 'own'],
  [/headlesschrome|phantomjs|puppeteer|playwright|selenium|electron\//i, "Automated browsers, Riftn's own testing included", 'script'],
  [/uptime|pingdom|statuscake|monitor|lighthouse|pagespeed|gtmetrix/i, 'Uptime and speed checkers', 'script'],
];
const SCRIPT = /^\s*$|curl\/|wget|python|aiohttp|httpx|axios|node-fetch|undici|^node$|got \(|go-http-client|java\/|libwww|ruby|postman|insomnia|httpie|scrapy|colly|guzzle|reqwest|okhttp|apache-httpclient|php\//i;
const VERIFIED_NAME = /\b([A-Za-z][A-Za-z-]{1,22}(?:bot|crawler|spider))\b/i;
const OTHER_BOT = /bot\b|bot\/|crawl|spider|scrape|fetcher|archiver|preview|\+https?:\/\//i;

/** Sites people click through from. Any other site is only counted, never named. */
const REFERRERS = [
  [/(^|\.)google\.[a-z.]+$|^com\.google\./i, 'Google'],
  [/(^|\.)bing\.com$/i, 'Bing'],
  [/(^|\.)duckduckgo\.com$/i, 'DuckDuckGo'],
  [/(^|\.)(yandex\.[a-z.]+|yahoo\.com|ecosia\.org|search\.brave\.com|qwant\.com|baidu\.com)$/i, 'Other search engines'],
  [/(^|\.)(chatgpt\.com|chat\.openai\.com)$/i, 'ChatGPT'],
  [/(^|\.)(claude\.ai|perplexity\.ai|gemini\.google\.com|copilot\.microsoft\.com|grok\.com)$/i, 'Other AI assistants'],
  [/(^|\.)(x\.com|twitter\.com|t\.co)$/i, 'X'],
  [/(^|\.)(facebook\.com|instagram\.com|threads\.(net|com))$/i, 'Facebook, Instagram and Threads'],
  [/(^|\.)(t\.me|telegram\.org)$|^org\.telegram\./i, 'Telegram'],
  [/(^|\.)reddit\.com$/i, 'Reddit'],
  [/(^|\.)(youtube\.com|youtu\.be)$/i, 'YouTube'],
  [/(^|\.)(discord\.com|discordapp\.com)$/i, 'Discord'],
  [/(^|\.)github\.com$/i, 'GitHub'],
];
const OWN_SITE = /(^|\.)(riftn\.(com|app)|dehub\.(io|app|net))$/i;

/** Where a click came from, or null for Riftn itself and for no referrer. */
export function referrerName(host) {
  if (!host || OWN_SITE.test(host)) return null;
  // Gemini lives under google.com, so the assistants are looked at first.
  if (/^gemini\.google\.com$/i.test(host)) return 'Other AI assistants';
  return REFERRERS.find(([pattern]) => pattern.test(host))?.[1] || 'Other websites';
}

/** Networks that rent out servers. People rarely browse from one, except through a VPN. */
const SERVER_NETWORKS = new Set([
  '396982', '15169', '16509', '14618', '8075', '132203', '45090', '14061', '24940', '213230', '16276', '20473',
  '63949', '45102', '37963', '31898', '136907', '51167', '12876', '60781', '28753', '9009', '212238', '62567',
]);

export function trafficSource(row) {
  const ua = String(row.userAgent || '');
  for (const [pattern, name, group] of NAMED) if (pattern.test(ua)) return { name, group };
  if (row.verifiedBotCategory) {
    // Cloudflare checked who this is, so the name it gives can be shown.
    const name = VERIFIED_NAME.exec(ua)?.[1];
    return { name: name || 'Other bots that say who they are', group: 'bot' };
  }
  if (SCRIPT.test(ua)) return { name: 'Scripts', group: 'script' };
  if (OTHER_BOT.test(ua)) return { name: 'Other bots that say who they are', group: 'bot' };
  if (row.clientAsn && SERVER_NETWORKS.has(String(row.clientAsn))) {
    return { name: 'Normal-looking browsers running on rented servers', group: 'server' };
  }
  return { name: 'Normal-looking browsers', group: 'browser' };
}

const PAGES = 'datetime_geq: $since, datetime_lt: $until, requestSource: "eyeball", edgeResponseContentTypeName: "html", edgeResponseStatus: 200';

// Not every plan may read these. The split still works without any of them.
const OPTIONAL_FIELDS = ['clientRefererHost', 'clientAsn', 'verifiedBotCategory', 'clientCountryName'];
const refused = new Map();

const query = (missing) => {
  const ask = (...fields) => fields.filter((field) => !missing.has(field)).join(' ');
  return `query RiftnTrafficSources($zoneTag: String!, $date: Date!, $since: Time!, $until: Time!) {
  viewer {
    zones(filter: { zoneTag: $zoneTag }) {
      total: httpRequests1dGroups(limit: 1, filter: { date: $date }) { sum { pageViews } }
      rows: httpRequestsAdaptiveGroups(
        limit: ${ROW_LIMIT}
        filter: { ${PAGES} }
        orderBy: [count_DESC]
      ) {
        count
        dimensions { ${ask('userAgent', 'verifiedBotCategory', 'clientCountryName', 'clientAsn')} }
      }
      guides: httpRequestsAdaptiveGroups(
        limit: 2000
        filter: { ${PAGES}, clientRequestPath_like: "%/guides/%" }
        orderBy: [count_DESC]
      ) {
        count
        dimensions { ${ask('userAgent', 'verifiedBotCategory', 'clientAsn')} }
      }
      ${missing.has('clientRefererHost') ? '' : `arrivals: httpRequestsAdaptiveGroups(
        limit: 1000
        filter: { ${PAGES}, clientRefererHost_neq: "" }
        orderBy: [count_DESC]
      ) {
        count
        dimensions { clientRefererHost }
      }`}
    }
  }
}`;
};

/** A day the dataset can still answer for, or null. */
export function trafficDay(value, now = Date.now()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return null;
  const start = Date.parse(`${value}T00:00:00Z`);
  if (!Number.isFinite(start) || new Date(start).toISOString().slice(0, 10) !== value) return null;
  if (start > now || start < now - TRAFFIC_LOOKBACK_DAYS * 86400000) return null;
  return { date: value, since: new Date(start).toISOString(), until: new Date(start + 86400000).toISOString() };
}

const keyOf = (source) => `${source.group}|${source.name}`;
const add = (map, key, n) => map.set(key, (map.get(key) || 0) + n);

/** Zone replies in, one day's totals out. */
export function summariseTraffic(date, zones) {
  const sources = new Map();
  const guides = new Map();
  const countries = new Map();
  const arrivals = new Map();
  let pageViews = 0;
  let counted = 0;
  let networksChecked = true;
  let arrivalsChecked = true;
  let complete = true;
  for (const zone of zones) {
    pageViews += zone.total?.[0]?.sum?.pageViews || 0;
    if (!zone.withNetwork) networksChecked = false;
    if (!zone.withReferrers) arrivalsChecked = false;
    if (zone.rows.length >= ROW_LIMIT) complete = false;
    for (const row of zone.rows) {
      const source = trafficSource(row.dimensions);
      add(sources, keyOf(source), row.count);
      counted += row.count;
      if (source.group === 'browser') add(countries, row.dimensions.clientCountryName || 'XX', row.count);
    }
    for (const row of zone.guides) add(guides, keyOf(trafficSource(row.dimensions)), row.count);
    for (const row of zone.arrivals) {
      const from = referrerName(row.dimensions.clientRefererHost);
      if (from) add(arrivals, from, row.count);
    }
  }
  const sorted = (map) => [...map.entries()].sort((a, b) => b[1] - a[1]);
  return {
    ok: true,
    split: TRAFFIC_SPLIT,
    date,
    pageViews,
    counted,
    networksChecked,
    arrivalsChecked,
    complete,
    sources: sorted(sources).map(([key, views]) => {
      const [group, name] = key.split('|');
      return { name, group, views, guideViews: guides.get(key) || 0 };
    }),
    // Page views that began with a click on another site.
    arrivals: sorted(arrivals).map(([from, views]) => ({ from, views })),
    browserCountries: sorted(countries).slice(0, COUNTRY_LIMIT).map(([code, views]) => ({ code, views })),
  };
}

/** `run(query, variables)` answers with Cloudflare's reply, or throws. */
export async function readTrafficSources(day, zoneTags, run) {
  const zones = await Promise.all(zoneTags.map(async (zoneTag) => {
    const variables = { zoneTag, date: day.date, since: day.since, until: day.until };
    // Kept between reads, so a field is only ever refused once.
    const missing = refused.get(zoneTag) || new Set();
    refused.set(zoneTag, missing);
    for (;;) {
      // Another day read at the same moment may learn of a refusal meanwhile.
      const left = new Set(missing);
      try {
        const { body } = await run(query(left), variables);
        const zone = body?.data?.viewer?.zones?.[0];
        if (!zone) throw new Error('zone not readable');
        return {
          total: zone.total || [], rows: zone.rows || [], guides: zone.guides || [], arrivals: zone.arrivals || [],
          withNetwork: !left.has('clientAsn'), withReferrers: !left.has('clientRefererHost'),
        };
      } catch (err) {
        const message = String(err?.message).toLowerCase();
        const field = OPTIONAL_FIELDS.find((name) => !left.has(name) && message.includes(name.toLowerCase()));
        if (!field) throw err;
        missing.add(field);
      }
    }
  }));
  return summariseTraffic(day.date, zones);
}
