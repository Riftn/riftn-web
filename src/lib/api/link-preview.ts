import { LruCache } from '../lru-cache';
import { supabase } from "@/integrations/supabase/client";
import { parseDehubLink } from '../dehub-links';
import { fetchPredictionPreview, forgetPredictionPreview, parsePredictionLink, type PredictionPreview } from '../predictions';
import { fetchRichPreview, forgetRichPreview, parseRichLink, extractShareUrls, type RichDetails } from '../rich-links';
import { fetchSpotifyOembed, parseSpotifyLink } from '../spotify';
import { completeYouTubePreview, isBareYouTubePreview, parseYouTubeVideoId } from '../youtube-preview';
import { fetchXPreview, isBareXPreview, parseXPostId } from '../x-preview';
import { compactPreview, decodeHtmlEntities, linkCard, type LinkCard } from '../link-card';

export { decodeHtmlEntities, getLinkPreviewFavicon, getLinkPreviewImage } from '../link-card';

export interface LinkPreviewData extends LinkCard {
  prediction?: PredictionPreview['prediction'];
  rich?: RichDetails;
}

const previewCache = new LruCache<string, LinkPreviewData>(256);
const pendingPreviews = new Map<string, Promise<LinkPreviewData | null>>();
const refreshListeners = new Set<(url: string) => void>();

export function fetchLinkPreview(url: string): Promise<LinkPreviewData | null> {
  const pending = pendingPreviews.get(url);
  if (pending) return pending;
  const request = loadLinkPreview(url)
    .then((data) => {
      if (data) settledPreviews.set(url, data);
      return data;
    })
    .finally(() => pendingPreviews.delete(url));
  pendingPreviews.set(url, request);
  return request;
}

// Every answer a card has been given, whatever kind of link it was. Feed cards
// are unmounted far off screen and mounted again on the way back; reading this
// synchronously lets them come back at full height instead of as a short
// skeleton that grows a moment later and shoves the posts below it.
const settledPreviews = new LruCache<string, LinkPreviewData>(512);

/** The preview this link already resolved to, without waiting. */
export function peekLinkPreview(url: string): LinkPreviewData | null {
  return settledPreviews.get(url) ?? sentPreview(url);
}

/** The edge sends the cards of the first posts' links along with the page (firstLinks in CLOUDFLARE_WORKER_SEO.js). */
function sentPreview(url: string): LinkPreviewData | null {
  const sent = typeof window !== 'undefined' ? (window as unknown as { __firstLinks?: Record<string, Partial<LinkCard>> }).__firstLinks : undefined;
  const found = sent?.[url];
  // These make their card from more than the page behind the link.
  if (!found || parsePredictionLink(url) || parseRichLink(url) || parseSpotifyLink(url) || parseYouTubeVideoId(url) || parseXPostId(url)) return null;
  const preview = linkCard(url, found);
  settledPreviews.set(url, preview);
  // Only once: a refreshed link must not fall back to it.
  delete sent![url];
  return preview;
}

const PREFETCH_CONCURRENCY = 3;
const prefetchQueue: string[] = [];
const prefetchQueued = new Set<string>();
let prefetchInFlight = 0;

function pumpPrefetch() {
  while (prefetchInFlight < PREFETCH_CONCURRENCY && prefetchQueue.length) {
    const url = prefetchQueue.shift()!;
    prefetchQueued.delete(url);
    if (peekLinkPreview(url)) continue;
    prefetchInFlight += 1;
    fetchLinkPreview(url)
      .catch(() => null)
      .finally(() => {
        prefetchInFlight -= 1;
        pumpPrefetch();
      });
  }
}

/** Warm the preview for each of these links, in order, a few at a time. */
export function prefetchLinkPreviews(urls: Iterable<string>): void {
  for (const url of urls) {
    if (!url || prefetchQueued.has(url) || pendingPreviews.has(url) || peekLinkPreview(url)) continue;
    prefetchQueued.add(url);
    prefetchQueue.push(url);
  }
  pumpPrefetch();
}

async function loadLinkPreview(url: string): Promise<LinkPreviewData | null> {
  const prediction = parsePredictionLink(url);
  if (prediction) return fetchPredictionPreview(prediction);
  const rich = parseRichLink(url);
  if (rich) return fetchRichPreview(rich);
  const cached = previewCache.get(url);
  // A refresh stores the plain crawl; a bare YouTube or X one still needs filling in.
  const xPost = parseXPostId(url);
  if (cached && !(parseYouTubeVideoId(url) && isBareYouTubePreview(cached)) && !(xPost && isBareXPreview(cached))) return cached;
  const spotify = parseSpotifyLink(url);
  if (spotify) return loadSpotifyPreview(url, spotify);
  const youTube = parseYouTubeVideoId(url);
  if (youTube) return loadYouTubePreview(url, youTube);
  if (xPost) return loadXPreview(url, xPost);
  return crawlLinkPreview(url, false);
}

/** X posts: X's own oEmbed first, since its pages give our crawler nothing; the crawl is the fallback. */
async function loadXPreview(url: string, id: string): Promise<LinkPreviewData | null> {
  const preview = await fetchXPreview(url, id, decodeHtmlEntities);
  if (!preview) return crawlLinkPreview(url, false);
  previewCache.set(url, preview);
  return preview;
}

/** YouTube links: our crawler first, YouTube's oEmbed when it reads only the shell page. */
async function loadYouTubePreview(url: string, id: string): Promise<LinkPreviewData | null> {
  const crawled = await crawlLinkPreview(url, false);
  if (crawled && !isBareYouTubePreview(crawled)) return crawled;
  const preview = await completeYouTubePreview(url, id, crawled);
  previewCache.set(url, preview);
  return preview;
}

/**
 * Spotify links: our crawler first (it reads "Artist · Song · 1987"), then
 * Spotify's own oEmbed for the cover and name when the crawl comes back bare,
 * so a music card never shows up without its art.
 */
async function loadSpotifyPreview(url: string, spotify: NonNullable<ReturnType<typeof parseSpotifyLink>>): Promise<LinkPreviewData | null> {
  const crawled = await crawlLinkPreview(url, false);
  if (crawled?.image) return crawled;
  const oembed = await fetchSpotifyOembed(spotify);
  if (!oembed) return crawled;
  const preview: LinkPreviewData = {
    url,
    title: oembed.title || crawled?.title || 'Spotify',
    description: crawled?.description || '',
    image: oembed.image,
    siteName: 'Spotify',
  };
  previewCache.set(url, preview);
  return preview;
}

/**
 * A site that swaps its share image usually keeps the same image address, so
 * the browser keeps painting the old picture. A refreshed card asks for the
 * image with a one-off query mark, which sends it past every cache on the way.
 */
export function markRefreshedImage(image: string | null, stamp: number): string | null {
  if (!image) return image;
  try {
    const parsed = new URL(image);
    if (!/^https?:$/.test(parsed.protocol)) return image;
    parsed.searchParams.set('dhr', String(stamp));
    return parsed.href;
  } catch {
    return image;
  }
}

/** Cards showing a link re-read it when somebody refreshes it from a post menu. */
export function subscribeLinkPreviewRefresh(listener: (url: string) => void): () => void {
  refreshListeners.add(listener);
  return () => { refreshListeners.delete(listener); };
}

/**
 * Crawls the link again and repaints every card showing it. Returns false when
 * the site could not be read, so the menu can say so instead of claiming success.
 */
export async function refreshLinkPreview(url: string): Promise<boolean> {
  pendingPreviews.delete(url);
  let ok = true;
  const prediction = parsePredictionLink(url);
  const rich = parseRichLink(url);
  if (prediction) forgetPredictionPreview(prediction.url);
  else if (rich) await forgetRichPreview(rich.url);
  else ok = (await crawlLinkPreview(url, true)) !== null;
  settledPreviews.delete(url);
  refreshListeners.forEach((listener) => listener(url));
  return ok;
}

async function crawlLinkPreview(url: string, refresh: boolean): Promise<LinkPreviewData | null> {
  try {
    const { data, error } = await supabase.functions.invoke('fetch-link-preview', {
      body: refresh ? { url, refresh: true } : { url },
    });

    if (error || !data || data.error) {
      console.error('Error fetching link preview:', error);
      return refresh ? null : compactPreview(url);
    }

    const preview: LinkPreviewData = linkCard(url, data);
    if (refresh) preview.image = markRefreshedImage(preview.image, Date.now());

    // Cache the result
    previewCache.set(url, preview);

    return preview;
  } catch (error) {
    console.error('Error fetching link preview:', error);
    return refresh ? null : compactPreview(url);
  }
}

export function extractUrlsFromText(text: string): string[] {
  return extractShareUrls(text);
}

/** The outside link whose card a post shows, if it shows one. Riftn links render as entity cards. */
export function previewedLinkUrl(text: string | null | undefined): string | undefined {
  return text ? extractUrlsFromText(text).find((url) => !parseDehubLink(url)) : undefined;
}
