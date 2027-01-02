/**
 * Live TV API Client
 * ==================
 * Fetches verified TV channels from the database.
 * Falls back to raw playlist parsing if database is empty.
 * Includes auto-reporting of broken channels.
 * 
 * @module lib/api/live-tv
 */

import { supabase } from '@/integrations/supabase/client';
import { translateCopy as _translateCopy } from '@/i18n/copy';

// ============================================================================
// TYPES
// ============================================================================

export interface TVChannel {
  id: string;
  name: string;
  logo: string | null;
  category: string;
  streamUrl: string;
  country: string;
  languages: string[];
  /** Movies or Sports when the channel is one; null for everything else. */
  genre: TVGenre | null;
}

export type TVGenre = 'movies' | 'sports';

/**
 * Filter ids. 'all', an exact country name from the database ('Italy',
 * 'USA'), Your channels, or a theme: '@movies', '@sports' or '@theme:<key>'.
 */
export type TVCountryFilter = string;
export const TV_FILTER_STARRED = '@starred';
export const TV_FILTER_MOVIES = '@movies';
export const TV_FILTER_SPORTS = '@sports';
export const TV_FILTER_THEME_PREFIX = '@theme:';

// Same words the TV-browser screen (public/tv-lite/screen.html) and the app
// (services/liveTv.service.ts) use, so a channel lands in the same row
// everywhere. A row whose `category` is 'movies' or 'sports' is tagged by
// hand and always wins over the name.
const SPORTS_NAME = /sport|calcio|football|soccer|racing|motori|motor ?trend|motor1|golf|tennis|fight|wrestl|kickbox|boxing|olymp|fishing|outdoor|fuel tv|futbol|fútbol|deport|esport|athlet|cricket|rugby|stadium|poker|billiard|спорт/i;
const MOVIES_NAME = /movie|cinema|ciné|\bcine\b|film|kino|кино|filmes|pel[ií]culas|western|hollywood|bollywood|horror|thriller|comedy|drama/i;

export function channelGenre(name: string, category?: string | null): TVGenre | null {
  const tagged = (category || '').toLowerCase();
  if (tagged === 'movies' || tagged === 'sports') return tagged;
  if (SPORTS_NAME.test(name)) return 'sports';
  if (MOVIES_NAME.test(name)) return 'movies';
  return null;
}

export interface TVCategory {
  id: string;
  label: string;
  count: number;
  /** 'theme' for the themes (Movies, Music, News...), 'country' for places. Pinned filters leave it unset. */
  kind?: 'theme' | 'country';
}

/** How the theme and country groups are ordered in the filter chooser. */
export type TVFilterSort = 'az' | 'count';

/** The fixed set of themes the chooser lists, one entry each. */
export type TVTheme =
  | 'business' | 'entertainment' | 'education' | 'kids' | 'movies'
  | 'music' | 'news' | 'religious' | 'sports' | 'other';

const THEME_LABELS: Record<TVTheme, string> = {
  business: 'Business', entertainment: 'Entertainment', education: 'Education', kids: 'Kids',
  movies: 'Movies', music: 'Music', news: 'News', religious: 'Religious', sports: 'Sports', other: 'Other',
};

// Group names in the channel list that are a genre, not a place, and the theme
// each one counts under. A group like 'Music;Religious' is a theme group when
// every part is one of these, and its channels count under every part's theme.
const THEME_OF_WORD: Record<string, TVTheme> = {
  business: 'business',
  entertainment: 'entertainment', comedy: 'entertainment', series: 'entertainment',
  classic: 'entertainment', lifestyle: 'entertainment', relax: 'entertainment',
  culture: 'entertainment', cooking: 'entertainment', travel: 'entertainment',
  shopping: 'entertainment', auto: 'entertainment', outdoor: 'entertainment',
  education: 'education', documentaries: 'education', science: 'education',
  kids: 'kids', animation: 'kids', family: 'kids',
  movies: 'movies',
  music: 'music',
  news: 'news', weather: 'news', legislative: 'news', public: 'news',
  religious: 'religious',
  sports: 'sports',
  general: 'other', undefined: 'other', other: 'other',
};

function groupParts(group: string): string[] {
  return group.split(';').map((p) => p.replace(/\(.*?\)/g, '').trim().toLowerCase()).filter(Boolean);
}

export function isThemeGroup(group: string): boolean {
  const parts = groupParts(group);
  return parts.length > 0 && parts.every((p) => Object.prototype.hasOwnProperty.call(THEME_OF_WORD, p));
}

/** A channel's themes: its group's themes when the group is a theme group, plus Movies or Sports from its genre. */
export function channelThemes(ch: Pick<TVChannel, 'country' | 'genre'>): Set<TVTheme> {
  const themes = new Set<TVTheme>();
  if (isThemeGroup(ch.country)) for (const p of groupParts(ch.country)) themes.add(THEME_OF_WORD[p]);
  if (ch.genre) themes.add(ch.genre);
  return themes;
}

/** Filter id for a theme. Movies and Sports keep their old ids so saved filters still work. */
export function themeFilterId(theme: TVTheme): string {
  if (theme === 'movies') return TV_FILTER_MOVIES;
  if (theme === 'sports') return TV_FILTER_SPORTS;
  return TV_FILTER_THEME_PREFIX + theme;
}

/** The theme a filter id stands for, or null when it is not a theme filter. */
export function themeOfFilter(id: string): TVTheme | null {
  if (id === TV_FILTER_MOVIES) return 'movies';
  if (id === TV_FILTER_SPORTS) return 'sports';
  if (!id.startsWith(TV_FILTER_THEME_PREFIX)) return null;
  const key = id.slice(TV_FILTER_THEME_PREFIX.length);
  return Object.prototype.hasOwnProperty.call(THEME_LABELS, key) ? key as TVTheme : null;
}

/**
 * Themes first, then countries; inside each, A to Z or by channel count.
 * Pinned filters (All, Your channels) keep their place at the top.
 */
export function sortTVFilterOptions<T extends TVCategory>(options: T[], sort: TVFilterSort): T[] {
  const pinned = options.filter((o) => !o.kind);
  const by = (a: T, b: T) => (sort === 'count' && b.count !== a.count
    ? b.count - a.count
    : a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }));
  const themes = options.filter((o) => o.kind === 'theme').sort(by);
  const countries = options.filter((o) => o.kind === 'country').sort(by);
  return [...pinned, ...themes, ...countries];
}

// ============================================================================
// CONSTANTS
// ============================================================================

const FREE_TV_PLAYLIST_URL = 'https://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8';

/** Strip resolution tags like (270p), (1080p), (720p) etc. from channel names */
function cleanChannelName(name: string): string {
  return name.replace(/\s*\(\d+p\)/gi, '').trim();
}

/** Friendly display names for countries that need cleanup */
const COUNTRY_DISPLAY_OVERRIDES: Record<string, string> = {
  get '日本 / Japan'() { return _translateCopy("copy.647294383b2c", { defaultValue: "Japan" }); },
  get 'News (AR)'() { return _translateCopy("copy.9ac8958f9d72", { defaultValue: "News (Arabic)" }); },
  get 'News (ES)'() { return _translateCopy("copy.2881d2874c5c", { defaultValue: "News (Spanish)" }); },
  get 'Documentaries (EN)'() { return _translateCopy("copy.551b890d09d2", { defaultValue: "Documentaries" }); },
  get 'North Macedonia'() { return _translateCopy("copy.8b99a0c06542", { defaultValue: "N. Macedonia" }); },
  get Other() { return _translateCopy("copy.f97e9da0e3b8", { defaultValue: "Other" }); },
};

// ============================================================================
// CACHE
// ============================================================================

let channelsCache: TVChannel[] | null = null;
let cacheTimestamp: number = 0;
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

// Track reported channels to avoid duplicate reports per session
const reportedChannels = new Set<string>();

// ============================================================================
// DATABASE-BACKED CHANNEL FETCHING
// ============================================================================

/**
 * Fetch verified channels from the database
 */
async function fetchVerifiedChannels(): Promise<TVChannel[]> {
  const read = (columns: string) =>
    supabase.from('tv_channels_verified').select(columns).eq('is_active', true).order('name');

  type Row = { id: string; name: string; logo: string | null; category: string; stream_url: string; country: string; web_playable?: boolean | null };
  // `web_playable` comes from the scheduled channel check. Until that column
  // exists the first read fails and the plain one is used.
  let { data, error } = await read('id,name,logo,category,stream_url,country,web_playable');
  if (error) ({ data, error } = await read('id,name,logo,category,stream_url,country'));

  if (error) {
    console.warn('[live-tv] Database fetch error, will use fallback:', error.message);
    return [];
  }

  if (!data || data.length === 0) {
    console.log('[live-tv] No verified channels in database, using fallback');
    return [];
  }

  // Browsers that play HLS themselves (Safari, iPhone) need no cross-origin
  // access. The rest do, so channels known to refuse it are left out there.
  const needsOpenPlaylist = !playsHlsNatively();
  return (data as unknown as Row[])
    .filter((row) => !(needsOpenPlaylist && row.web_playable === false))
    .map((row) => {
      const name = cleanChannelName(row.name);
      return {
        id: row.id,
        name,
        logo: row.logo,
        category: row.category,
        streamUrl: row.stream_url,
        country: row.country,
        languages: [],
        genre: channelGenre(name, row.category),
      };
    });
}

function playsHlsNatively(): boolean {
  try {
    return !!document.createElement('video').canPlayType('application/vnd.apple.mpegurl');
  } catch {
    return false;
  }
}

// ============================================================================
// ORDER: THE VIEWER'S OWN CHANNELS FIRST
// ============================================================================

// Region or language code to the country names the channel list uses.
const REGION_COUNTRY: Record<string, string> = {
  GB: 'UK', US: 'USA', AU: 'Australia', CA: 'Canada', IE: 'Ireland', NZ: 'New Zealand', IN: 'India',
  IT: 'Italy', GR: 'Greece', HU: 'Hungary', TR: 'Turkey', ES: 'Spain', FR: 'France', DE: 'Germany',
  NL: 'Netherlands', PL: 'Poland', PT: 'Portugal', BR: 'Brazil', RU: 'Russia', UA: 'Ukraine',
  AE: 'United Arab Emirates', SA: 'Saudi Arabia', EG: 'Egypt', CL: 'Chile', AR: 'Argentina',
  FI: 'Finland', SE: 'Sweden', CZ: 'Czech Republic', KR: 'Korea', JP: '日本 / Japan', AT: 'Austria',
  MK: 'North Macedonia', AL: 'Albania', IQ: 'Iraq', QA: 'Qatar', IL: 'Israel', MX: 'Mexico',
};
const LANGUAGE_COUNTRY: Record<string, string> = {
  it: 'Italy', el: 'Greece', hu: 'Hungary', tr: 'Turkey', es: 'Spain', fr: 'France', de: 'Germany',
  nl: 'Netherlands', pl: 'Poland', pt: 'Portugal', ru: 'Russia', uk: 'Ukraine', fi: 'Finland',
  sv: 'Sweden', cs: 'Czech Republic', ko: 'Korea', ja: '日本 / Japan', ar: 'News (AR)',
};
const ENGLISH_GROUPS = ['News', 'UK', 'USA', 'Australia', 'Canada', 'Ireland', 'Documentaries (EN)', 'Business'];

/**
 * Country groups to lead the list for this viewer, best first: where their
 * browser says they are, then groups in a language they read.
 */
export function viewerCountryOrder(languages: readonly string[]): string[] {
  const out: string[] = [];
  const add = (c?: string) => { if (c && !out.includes(c)) out.push(c); };
  for (const tag of languages) {
    const [language, ...rest] = tag.split('-');
    const region = rest.find((part) => /^[A-Za-z]{2}$/.test(part))?.toUpperCase();
    add(region ? REGION_COUNTRY[region] : undefined);
    add(LANGUAGE_COUNTRY[language.toLowerCase()]);
  }
  if (languages.some((tag) => tag.toLowerCase().startsWith('en'))) ENGLISH_GROUPS.forEach(add);
  return out;
}

/** Viewer's groups first, then channels with logos, then by name. */
export function inViewerOrder(channels: TVChannel[], languages: readonly string[]): TVChannel[] {
  const order = viewerCountryOrder(languages);
  const rank = (ch: TVChannel) => {
    const at = order.indexOf(ch.country);
    return at < 0 ? order.length : at;
  };
  return [...channels].sort((a, b) =>
    rank(a) - rank(b)
    || Number(!a.logo) - Number(!b.logo)
    || a.name.localeCompare(b.name));
}

function viewerLanguages(): readonly string[] {
  try {
    return navigator.languages?.length ? navigator.languages : [navigator.language || 'en'];
  } catch {
    return ['en'];
  }
}

// ============================================================================
// FALLBACK: RAW PLAYLIST PARSING
// ============================================================================

function generateIdFromUrl(url: string): string {
  let hash = 0;
  for (let i = 0; i < url.length; i++) {
    const char = url.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return `ch-${Math.abs(hash).toString(36)}`;
}

function mapCountryToCategory(groupTitle: string): string {
  // For fallback parsing, just use the group title as-is
  return groupTitle;
}

function isValidStream(url: string, name: string): boolean {
  const lowerUrl = url.toLowerCase();
  if (lowerUrl.includes('.mpd')) return false;
  if (lowerUrl.includes('youtube.com') || lowerUrl.includes('youtu.be')) return false;
  if (lowerUrl.includes('twitch.tv')) return false;
  if (lowerUrl.includes('dailymotion.com')) return false;
  if (url.startsWith('http://')) return false;
  if (name.includes('Ⓖ')) return false;
  return lowerUrl.includes('.m3u8');
}

function parseM3U8Playlist(content: string): TVChannel[] {
  const lines = content.split('\n');
  const channels: TVChannel[] = [];
  const seenUrls = new Set<string>();
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    
    if (line.startsWith('#EXTINF:')) {
      const nameMatch = line.match(/tvg-name="([^"]+)"/);
      const logoMatch = line.match(/tvg-logo="([^"]+)"/);
      const groupMatch = line.match(/group-title="([^"]+)"/);
      const titleMatch = line.match(/,(.+)$/);
      
      let streamUrl = '';
      for (let j = i + 1; j < lines.length && j < i + 3; j++) {
        const nextLine = lines[j].trim();
        if (nextLine.startsWith('#EXTINF:')) break;
        if (nextLine && !nextLine.startsWith('#')) {
          streamUrl = nextLine;
          break;
        }
      }
      
      const name = cleanChannelName(nameMatch?.[1] || titleMatch?.[1] || _translateCopy("copy.6b811e57fa85", { defaultValue: "Unknown channel" }));
      
      if (!streamUrl || seenUrls.has(streamUrl)) continue;
      if (!isValidStream(streamUrl, name)) continue;
      
      seenUrls.add(streamUrl);
      const groupTitle = groupMatch?.[1] || 'Other';
      
      channels.push({
        id: generateIdFromUrl(streamUrl),
        name: name.trim(),
        logo: logoMatch?.[1] || null,
        category: mapCountryToCategory(groupTitle),
        streamUrl,
        country: groupTitle,
        languages: [],
        genre: channelGenre(name),
      });
    }
  }
  
  return channels;
}

async function fetchFallbackChannels(): Promise<TVChannel[]> {
  // No cache-busting param — the module-level channelsCache (5-min TTL) prevents
  // redundant fetches; the cache-buster was defeating browser HTTP caching and
  // forcing a fresh 1 MB+ download on every session.
  const response = await fetch(FREE_TV_PLAYLIST_URL);
  if (!response.ok) {
    throw new Error('Failed to fetch TV channels');
  }
  const content = await response.text();
  return parseM3U8Playlist(content);
}

// ============================================================================
// API FUNCTIONS
// ============================================================================

/**
 * Fetch all channels — tries database first, falls back to raw playlist
 */
let channelsLoad: Promise<TVChannel[]> | null = null;

async function fetchAllChannels(): Promise<TVChannel[]> {
  const now = Date.now();
  if (channelsCache && channelsCache.length > 0 && now - cacheTimestamp < CACHE_TTL) {
    return channelsCache;
  }
  
  if (channelsLoad) return channelsLoad;
  channelsLoad = loadChannelList();
  try {
    return await channelsLoad;
  } finally {
    channelsLoad = null;
  }
}

async function loadChannelList(): Promise<TVChannel[]> {
  // Try database first
  let channels = await fetchVerifiedChannels();
  
  // Fallback to raw playlist if database is empty
  if (channels.length === 0) {
    console.log('[live-tv] Falling back to raw playlist parsing');
    channels = await fetchFallbackChannels();
  }
  
  channelsCache = channels;
  cacheTimestamp = Date.now();
  
  return channelsCache;
}

/**
 * Get TV channels by country filter
 */
export async function getTVChannelsByCountry(
  country: TVCountryFilter,
  limit: number = 50,
  starredIds: string[] = [],
): Promise<TVChannel[]> {
  const allChannels = await fetchAllChannels();

  // "Your channels" keeps the order they were starred in (newest first).
  if (country === TV_FILTER_STARRED) {
    const byId = new Map(allChannels.map((ch) => [ch.id, ch]));
    return starredIds.map((id) => byId.get(id)).filter((ch): ch is TVChannel => !!ch).slice(0, limit);
  }

  let filtered: TVChannel[];
  const theme = themeOfFilter(country);

  if (country === 'all') {
    return inViewerOrder(allChannels, viewerLanguages()).slice(0, limit);
  } else if (theme) {
    const themed = allChannels.filter((ch) => channelThemes(ch).has(theme));
    return inViewerOrder(themed, viewerLanguages()).slice(0, limit);
  } else {
    // Any other id is an exact group, so an old saved filter like 'Music;Religious' still works.
    filtered = allChannels.filter((ch) => ch.country === country);
  }
  
  // Sort: channels with logos first, then by name
  filtered.sort((a, b) => {
    if (a.logo && !b.logo) return -1;
    if (!a.logo && b.logo) return 1;
    return a.name.localeCompare(b.name);
  });
  
  return filtered.slice(0, limit);
}

/**
 * Search TV channels by name
 */
export async function searchTVChannels(
  query: string,
  limit: number = 50
): Promise<TVChannel[]> {
  if (!query.trim()) {
    return getTVChannelsByCountry('all', limit);
  }
  
  const allChannels = await fetchAllChannels();
  const queryLower = query.toLowerCase();
  
  const results = allChannels.filter((ch) => {
    return (
      ch.name.toLowerCase().includes(queryLower) ||
      ch.country.toLowerCase().includes(queryLower)
    );
  });
  
  results.sort((a, b) => {
    const aExact = a.name.toLowerCase() === queryLower;
    const bExact = b.name.toLowerCase() === queryLower;
    if (aExact && !bExact) return -1;
    if (!aExact && bExact) return 1;
    
    const aStarts = a.name.toLowerCase().startsWith(queryLower);
    const bStarts = b.name.toLowerCase().startsWith(queryLower);
    if (aStarts && !bStarts) return -1;
    if (!aStarts && bStarts) return 1;
    
    if (a.logo && !b.logo) return -1;
    if (!a.logo && b.logo) return 1;
    
    return a.name.localeCompare(b.name);
  });
  
  return results.slice(0, limit);
}

/**
 * Available filters with channel counts: All, then the themes (Movies,
 * Sports, Music, News...), then countries, each A to Z. A channel with several
 * themes counts under each. Re-sort with sortTVFilterOptions.
 */
export async function getAvailableCountries(): Promise<TVCategory[]> {
  const allChannels = await fetchAllChannels();
  const countMap = new Map<string, number>();
  const themeCounts = new Map<TVTheme, number>();

  for (const ch of allChannels) {
    for (const theme of channelThemes(ch)) themeCounts.set(theme, (themeCounts.get(theme) || 0) + 1);
    if (isThemeGroup(ch.country)) continue;
    countMap.set(ch.country, (countMap.get(ch.country) || 0) + 1);
  }

  const options: TVCategory[] = [
    { id: 'all', label: 'All', count: allChannels.length },
  ];

  for (const [theme, count] of themeCounts) {
    options.push({ id: themeFilterId(theme), label: THEME_LABELS[theme], count, kind: 'theme' });
  }

  for (const [country, count] of countMap) {
    const displayName = COUNTRY_DISPLAY_OVERRIDES[country] || country.split(';').join(' · ');
    options.push({ id: country, label: displayName, count, kind: 'country' });
  }

  return sortTVFilterOptions(options, 'az');
}

/**
 * Report a broken channel (called automatically on playback failure)
 */
export async function reportBrokenChannel(channelId: string): Promise<void> {
  // Avoid duplicate reports in the same session
  if (reportedChannels.has(channelId)) return;
  reportedChannels.add(channelId);
  
  try {
    await supabase.functions.invoke('report-broken-channel', {
      body: { channel_id: channelId },
    });
    console.log(`[live-tv] Reported broken channel: ${channelId}`);
  } catch (error) {
    console.warn('[live-tv] Failed to report broken channel:', error);
  }
}

/** Map country names / codes to 2-letter ISO codes for flag rendering */
const COUNTRY_NAME_TO_ISO: Record<string, string> = {
  usa: 'US', uk: 'GB', us: 'US', gb: 'GB',
  'united states': 'US', 'united kingdom': 'GB',
  germany: 'DE', deutschland: 'DE', france: 'FR',
  spain: 'ES', 'españa': 'ES', italy: 'IT', italia: 'IT',
  india: 'IN', brazil: 'BR', brasil: 'BR',
  mexico: 'MX', 'méxico': 'MX', canada: 'CA', australia: 'AU',
  japan: 'JP', china: 'CN', russia: 'RU', 'south korea': 'KR',
  argentina: 'AR', chile: 'CL', colombia: 'CO', peru: 'PE',
  portugal: 'PT', netherlands: 'NL', belgium: 'BE', switzerland: 'CH',
  austria: 'AT', sweden: 'SE', norway: 'NO', denmark: 'DK',
  finland: 'FI', poland: 'PL', 'czech republic': 'CZ', romania: 'RO',
  greece: 'GR', turkey: 'TR', ukraine: 'UA', ireland: 'IE',
  albania: 'AL', croatia: 'HR', serbia: 'RS', bulgaria: 'BG',
  hungary: 'HU', slovakia: 'SK', slovenia: 'SI',
  'bosnia and herzegovina': 'BA', belarus: 'BY', azerbaijan: 'AZ',
  philippines: 'PH', indonesia: 'ID', thailand: 'TH', vietnam: 'VN',
  malaysia: 'MY', pakistan: 'PK', bangladesh: 'BD', iran: 'IR',
  iraq: 'IQ', 'saudi arabia': 'SA', 'united arab emirates': 'AE',
  egypt: 'EG', 'south africa': 'ZA', nigeria: 'NG', kenya: 'KE',
  morocco: 'MA', tunisia: 'TN', algeria: 'DZ', chad: 'TD',
  palestine: 'PS', 'palestinian territory': 'PS', فلسطين: 'PS',
  jordan: 'JO', lebanon: 'LB', syria: 'SY', yemen: 'YE',
  qatar: 'QA', kuwait: 'KW', bahrain: 'BH', oman: 'OM',
};

/**
 * Get country flag emoji from country name or code
 */
export function getCountryFlag(country: string): string {
  if (!country) return '🌍';

  // If already a 2-letter code
  const normalized = country.toLowerCase().trim();
  const iso = normalized.length === 2
    ? normalized.toUpperCase()
    : COUNTRY_NAME_TO_ISO[normalized];

  if (!iso || iso.length !== 2) return '🌍';
  
  const codePoints = iso
    .split('')
    .map((char) => 127397 + char.charCodeAt(0));
  
  return String.fromCodePoint(...codePoints);
}

