/**
 * What a feed row shows in the first posts of Home, before the app is there.
 *
 * index.html draws these cards itself (see first-posts.ts), so everything here
 * is built into the page. It uses the app's own helpers for picture addresses,
 * titles and shapes: the app then finds the very same files in the cache and
 * draws them in the same place.
 */
import { BLOCKED_POST_IDS } from '@/constants/post.constants';
import { buildAvatarUrl, buildFeedImageUrls, buildImageUrl, cdnImage, cdnImageSrcSet, deviceWidth, extractAvatarPath, livePhonePicture } from '@/lib/media-url';
import { replaceEmoticons } from '@/lib/emoji/tokens';
import { hintedImageRatio } from '@/lib/image-size-hints';
import { COMIC_WIDTH, comicFoil, comicRatio } from '@/lib/comic-look';
import { FEED_VIDEO_MIN_ASPECT, readFeedVideoShape } from '@/lib/feed-video-shape';
import { isHiddenCreatorName } from '@/lib/hidden-creators';
import { homePostVisible } from '@/lib/home-post-visibility';
import { compactPreview, linkCard, type LinkCard } from '@/lib/link-card';
import { extractReplayUrl } from '@/lib/live-replay';
import { hasStreamEnded, isStreamLive } from '@/lib/live-status';
import { displayPostTitle } from '@/lib/post-caption';
import { showTestVersion } from '@/lib/post-test';
import { storedPostAspect } from '@/lib/video-aspect';

/** On a computer a photo less wide than this runs to its card's edges over a blurred copy (WIDE_RAILS_MAX_ASPECT). */
export const WIDE_FROM = 1.25;
const isComputer = () => window.matchMedia('(min-width: 1024px)').matches;
/** Same widths and sizes as the feed's photo card. */
export const FEED_IMAGE_WIDTHS = [400, 800, 1440];
export const FEED_IMAGE_SIZES = '(max-width: 767px) 100vw, 640px';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type FeedRow = Record<string, any>;

export interface FirstPostCard {
  id: string;
  kind: 'video' | 'image' | 'text';
  live: boolean;
  name: string;
  handle: string;
  avatar?: string;
  /** Left out when the post hides its media, or its shape is not known yet. */
  media?: {
    src: string;
    srcset?: string;
    /** Width over height of the frame, and of the photo in it. */
    ratio: number;
    photo?: number;
    /** The blurred copy behind a picture that leaves room in its frame. */
    glow?: string;
    several?: boolean;
  };
  /** The top card of a comic: its strip of foil, and what stands above and under the page. */
  comic?: { foil: string; face: string; name: string; pages: number; caption: string };
  /** The top of an article on its own page: its cover, with the title on it (ArticleReader). */
  article?: { cover: string; title: string };
  /** The player of a song: its name and whose it is stand in it, over the stage. */
  song?: { by: string; cover?: string };
  /** Someone passed it on: Home says who in a line above the card (FeedRepostedLine). */
  reposted: boolean;
  title: string;
  /** Null when the app draws something else than these words here (coin cards, our own links). */
  body: string | null;
  /** The card of the first link in it, once the edge knows what that says. */
  link?: LinkCard;
  /** Where the real card ends is not known: it hides its media, or has a quoted post, an article or a link card in it. */
  openEnd: boolean;
}

/** Everything that puts something else than the plain picture and words on a card. */
function isPlain(row: FeedRow): boolean {
  const gate = row.streamInfo || {};
  return !(gate.isLockContent || gate.isPayPerView || gate.isAddBounty || row.is_w2e || row.plansDetails?.length
    || row.spoilerText || row.isHidden || row.stream?.privateLive || (row.visibility && row.visibility !== 'public'));
}

/** Stands for a link in the words: the app shows a small sign there (PostLinkGlyph). */
export const LINK_SIGN = '\ue000';
const LINK = /(^|[\s([<"'*])(https?:\/\/[^\s<>\u0080-\uffff]+)(>?)/gi;

/** A sign for each link, but for the ones the writer gave a name or put between <>. */
function withLinkSigns(words: string): string {
  return words.replace(/\[([^\]\n]+)\]\(https?:\/\/[^\s()]+\)/g, '$1').replace(LINK, (all, before: string, link: string, after: string) =>
    (after && before === '<' ? all : before + LINK_SIGN + /[.,:;?!)*]*$/.exec(link)![0] + after));
}

/** The words the way the app shows them: signs for links, smileys as emoji, no marks around bold. */
function readable(words: string): string {
  return replaceEmoticons(withLinkSigns(words).replace(/<([^\s<>]+\.[^\s<>]+)>/g, '$1').replace(/\*\*(\S(?:.*?\S)?)\*\*/g, '$1'));
}

/** What the edge found behind the links of the first posts (firstLinks in CLOUDFLARE_WORKER_SEO.js). */
export type FirstLinks = Record<string, Partial<LinkCard>>;

/** `whole` is for the post's own page, which shows all of its words. */
export function firstPostCard(row: FeedRow, whole = false, links: FirstLinks = {}): FirstPostCard | null {
  // The first videos were posted before posts had a kind: their file is what marks them (isReelVideo).
  const type = row.postType || (row.videoUrl || row.videoExt ? 'video' : undefined);
  const song = type === 'audio' || type === 'feed-audio';
  const kind = type === 'feed-images' ? 'image' : type === 'feed-simple' ? 'text' : type === 'video' || type === 'live' || song ? 'video' : null;
  if (!kind || !row.tokenId || !row.minter) return null;
  showTestVersion(row);
  const path = extractAvatarPath(row);
  const card: FirstPostCard = {
    id: String(row.tokenId),
    kind,
    live: type === 'live',
    name: row.minterUser?.displayName || row.minterDisplayName || row.minterUsername || row.mintername || '',
    handle: row.minterUsername || row.mintername || '',
    avatar: path ? buildAvatarUrl(row.minter, path) : undefined,
    reposted: !whole && (row.totalReposts || row.reposts || 0) + (row.quotes || 0) > 0,
    title: '',
    body: null,
    openEnd: true,
  };
  if (!card.name || !isPlain(row)) return card;

  if (song) card.song = { by: card.name, cover: buildImageUrl(row.tokenId, row.imageUrl) || undefined };
  else if (type === 'video' || type === 'live') {
    // A live renews its picture on the stream while it runs (mapVideoItem).
    const poster = buildImageUrl(row.tokenId, (type === 'live' && row.stream?.thumbnail) || row.imageUrl);
    const { storedAspect } = storedPostAspect(row);
    if (poster && storedAspect) {
      const src = cdnImage(poster, { width: deviceWidth(window.matchMedia('(min-width: 768px)').matches ? 680 : 360) });
      const shape = readFeedVideoShape();
      // A computer shows the whole film over a blurred copy of itself (WideAmbientFill).
      card.media = { src, ratio: Math.max(storedAspect, FEED_VIDEO_MIN_ASPECT[shape]), glow: isComputer() && shape === 'original' ? src : undefined };
    }
  } else if (row.layout === 'comic') {
    const pages = buildFeedImageUrls(row.imageUrls, undefined, row.imageSizes) || [];
    const ratio = comicRatio(hintedImageRatio(pages[0]));
    if (pages[0] && ratio) {
      card.media = { src: cdnImage(pages[0], { width: COMIC_WIDTH }), ratio };
      card.comic = { ...comicFoil(row.comicBorder, document.documentElement.dataset.theme), name: row.name || 'Comic', pages: pages.length, caption: row.mediaCaptions?.[0]?.trim() || '' };
    }
  } else if (kind === 'image' && !row.layout) {
    const photos = buildFeedImageUrls(row.imageUrls, undefined, row.imageSizes) || [];
    const shapes = photos.map(photo => hintedImageRatio(photo) || 0);
    // Several photos share a frame as tall as the tallest one (ImageCarousel).
    const ratio = Math.min(...shapes);
    const several = photos.length > 1;
    if (photos[0] && ratio) {
      card.media = {
        src: photos[0], srcset: cdnImageSrcSet(photos[0], FEED_IMAGE_WIDTHS), ratio, photo: shapes[0], several,
        glow: several || ratio < (isComputer() ? WIDE_FROM : 0.95) ? cdnImage(photos[0], { width: 160 }) : undefined,
      };
    }
  }

  const words = String(row.description || '').replace(/\[soundtrack:[^\]]*\]/g, '').replace(/\r\n/g, '\n').trim();
  const title = card.title = displayPostTitle(row.name, words);
  if (!row.articleBody && (whole || !/riftn\.com|dehub\.io|\$[a-z]|0x[\da-f]{8}/i.test(card.title + ' ' + words))) card.body = readable(words);
  else card.title = '';
  const cover = whole && row.articleBody && row.articleImageUrl ? buildFeedImageUrls([row.articleImageUrl])?.[0] : undefined;
  if (cover) card.article = { cover, title };
  card.title = readable(card.title);
  // A link between <> is read in full, and has its card all the same.
  const linked = card.body !== null && /(?:^|[\s<>])[("'[]*https?:\/\//i.test(words);
  if (linked && kind === 'text' && !row.isQuotePost && document.documentElement.dataset.theme !== 'glass') {
    const url = Object.keys(links).find(link => words.includes(link) && !row.hiddenLinkPreviews?.includes(link));
    if (url) card.link = linkCard(url, links[url]);
  }
  card.openEnd = card.body === null || !!row.isQuotePost || (linked && !card.link) || (kind !== 'text' && !card.media);
  return card;
}

/** A live as its room opens on a phone: the picture its player starts from, under the streamer's name (LiveStreamCard, ImmersiveLiveChrome). */
export interface FirstLive {
  name: string;
  avatar?: string;
  picture: string;
  /** The picture fills the screen, instead of standing whole on black. */
  fills: boolean;
  /** Only while it is on air. */
  startedAt?: number;
}

/** Null for one that opens on another page first: private, or sold. */
export function firstLive(row: FeedRow): FirstLive | null {
  const card = row.postType === 'live' && isPlain(row) && firstPostCard(row);
  const picture = card && buildImageUrl(row.tokenId, row.imageUrl);
  if (!card || !card.name || !picture) return null;
  const { storedAspect = 0 } = storedPostAspect(row);
  const started = Date.parse(row.stream?.startedAt);
  return {
    name: card.name,
    avatar: card.avatar,
    picture: livePhonePicture(picture),
    fills: (storedAspect > 0 && storedAspect < 1) || (hasStreamEnded(row.stream) && !extractReplayUrl(row.stream)),
    startedAt: isStreamLive(row.stream) && started > 0 ? started : undefined,
  };
}

/**
 * The first cards of the default Home feed, in the order Home puts them: a
 * boosted post on top, then the newest, never two in a row by one person
 * (spaceHomeAuthors). It stops at a post it cannot draw, and after one
 * whose end it does not know: the next post would land in the wrong place.
 */
export function firstPostCards(rows: FeedRow[], hidden: string[], boosted: FeedRow | null | undefined, count: number, links?: FirstLinks): FirstPostCard[] {
  const seen = (row: FeedRow) => homePostVisible(row, false) && !hidden.includes(String(row.minter).toLowerCase())
    && !hidden.includes(String(row.tokenId)) && !BLOCKED_POST_IDS.includes(row.tokenId) && !isHiddenCreatorName(row.minterDisplayName, row.minterUsername)
    && !(row.postType === 'live' && !row.stream?.startedAt);
  const picked: FeedRow[] = [];
  const authors: string[] = [];
  for (const row of rows) {
    const author = String(row.minter).toLowerCase();
    if (!seen(row) || authors.includes(author) || row.tokenId === boosted?.tokenId) continue;
    picked.push(row);
    authors.push(author);
    if (picked.length === count) break;
  }
  if (boosted && seen(boosted)) picked.unshift(boosted);
  const cards: FirstPostCard[] = [];
  for (const row of picked.slice(0, count)) {
    const card = firstPostCard(row, false, links);
    if (!card) break;
    cards.push(card);
    if (card.openEnd) break;
  }
  return cards;
}
