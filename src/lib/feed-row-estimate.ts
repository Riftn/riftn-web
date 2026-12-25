import { FEED_VIDEO_MIN_ASPECT, readFeedVideoShape } from '@/lib/feed-video-shape';
import { hintedImageRatio } from '@/lib/image-size-hints';
import type { ImagePost, TextPost, VideoItem } from '@/types/feed.types';

/**
 * How tall a post will be before it is drawn, in a one-column feed.
 *
 * Rows far down the page are empty boxes of a guessed height. One guess per
 * post type was off by up to 400px, so a quick scroll that caught a row still
 * empty saw it grow and push the next post down. The API already sends the
 * picture's shape and the text, which is enough to land within a line or two.
 */

/** Header, padding, time row and buttons around the media. */
const CARD_FRAME = 147;
/** The same without a picture. */
const TEXT_FRAME = 132;
const MEDIA_WIDTH = 681;
const TITLE_LINE = 26;
const TEXT_LINE = 23;
const SHOW_MORE = 24;
const CHARS_PER_LINE = 88;
const QUOTE_FRAME = 90;
const QUOTE_LINE = 24;
const QUOTE_CHARS_PER_LINE = 80;

function textHeight(text: string | undefined, maxLines: number): number {
  const lines = (text ?? '').trim().split(/\n+/).filter(line => line.trim())
    .reduce((sum, line) => sum + Math.ceil(line.length / CHARS_PER_LINE), 0);
  return lines > maxLines ? maxLines * TEXT_LINE + SHOW_MORE : lines * TEXT_LINE;
}

/** A quoted post under the caption: its border, header and text, then its media edge to edge. */
function quoteHeight(quoted: ImagePost['quotedPost']): number {
  if (!quoted) return 0;
  const lines = [quoted.name, quoted.description].join('\n').split(/\n+/).filter(line => line.trim())
    .reduce((sum, line) => sum + Math.ceil(line.length / QUOTE_CHARS_PER_LINE), 0);
  const photo = quoted.imageUrls?.[0];
  const media = quoted.videoUrl || String(quoted.postType) === 'live'
    ? 240
    : photo ? Math.min(420, MEDIA_WIDTH / (hintedImageRatio(photo) ?? 1)) : 0;
  return QUOTE_FRAME + lines * QUOTE_LINE + media;
}

/** Tallest a photo or clip gets in the feed (75svh). */
const mediaCap = () => Math.round(window.innerHeight * 0.75);

type Row =
  | { type: 'post'; data: TextPost }
  | { type: 'image'; data: ImagePost }
  | { type: 'video'; data: VideoItem };

export function estimateDesktopRow({ type, data }: Row): number {
  if (type === 'post') {
    return Math.round(TEXT_FRAME + (data.title?.trim() ? TITLE_LINE : 0) + textHeight(data.content, 6) + quoteHeight(data.quotedPost));
  }
  const title = data.title?.trim();
  // An untitled post can carry the same line as title and description.
  const body = data.description?.trim() === title ? undefined : data.description;
  const text = (title ? TITLE_LINE : 0) + textHeight(body, 3);
  const ratio = type === 'image'
    ? hintedImageRatio(data.image)
    : data.isAudio ? 16 / 9 : data.storedAspect ?? (data.isLivePost ? 9 / 16 : undefined);
  const media = Math.min(mediaCap(), MEDIA_WIDTH / (ratio && ratio > 0 ? ratio : type === 'image' ? 1 : 16 / 9));
  return Math.round(CARD_FRAME + media + text + quoteHeight(data.quotedPost));
}

/*
 * Phones. The column is narrow, so a line more or less counts, and a hard flick
 * lands on posts that were never drawn: words are wrapped by their own width
 * instead of a fixed number of letters.
 */

/** Both edges of the screen to the card's content: gutters and card padding. */
const PHONE_EDGES = 42;
/** Header, padding, time row and buttons around a picture or clip. */
const PHONE_MEDIA_FRAME = 149;
const PHONE_TEXT_FRAME = 160;
const PHONE_REPOSTED = 22;

/** The card under a post for the first address in its text: a line for a page of ours, a picture for most others. */
function linkCard(text: string): number {
  const [, host, path] = /https?:\/\/(?:www\.)?([^/\s?#]+)\/?(\S*)/i.exec(text) ?? [];
  if (!host) return 0;
  if (path && /^(riftn\.com|dehub\.io)$/i.test(host)) return 70;
  return /(^|\.)(x|twitter|tiktok)\.com$/i.test(host) ? 100 : 275;
}

/** Letter widths in the feed's font, as a share of the text size. */
function letterWidth(char: string): number {
  if (/[\u200d\ufe0f]/.test(char)) return 0;
  if (/[ijlI.,:;|!'’()[\]]/.test(char)) return 0.28;
  if (/[ \t]/.test(char)) return 0.25;
  if (/[frt"“”/-]/.test(char)) return 0.38;
  if (/[mwMW@%]/.test(char)) return 0.86;
  if (/[A-Z]/.test(char)) return 0.68;
  if (char > '\u2e7f') return char.length > 1 ? 1.3 : 1;
  return 0.56;
}

/** Lines the text takes at this size and width, blank ones included. */
function wrappedLines(text: string, size: number, width: number): number {
  const room = width / size;
  let lines = 0;
  for (const row of text.split('\n')) {
    let used = 0;
    lines++;
    for (const word of row.split(/(?<=\s)/)) {
      let wide = 0;
      for (const char of word.trimEnd()) wide += letterWidth(char);
      if (used && used + wide > room) { lines++; used = 0; }
      // A word longer than a line breaks across several.
      while (wide > room) { lines++; wide -= room; }
      used += wide + (word.length > word.trimEnd().length ? 0.25 : 0);
    }
  }
  return lines;
}

/** An address shows as a small link mark. */
const asShown = (text: string | undefined) => (text ?? '').replace(/\r\n/g, '\n').replace(/https?:\/\/\S+/g, '🔗').trim();

/** A caption: cut at `max` lines with "Show more", its blank lines kept only when all of it fits. */
function captionHeight(text: string, size: number, line: number, max: number, width: number): number {
  const lines = wrappedLines(text.replace(/\n[ \t]*\n+/g, '\n'), size, width);
  return lines > max ? max * line + SHOW_MORE : wrappedLines(text, size, width) * line;
}

function phoneQuoteHeight(quoted: ImagePost['quotedPost'], width: number): number {
  if (!quoted) return 0;
  const text = asShown([quoted.name, quoted.description].filter((part, i, all) => part?.trim() && all.indexOf(part) === i).join('\n'));
  const photo = quoted.imageUrls?.[0];
  const media = quoted.videoUrl || String(quoted.postType) === 'live'
    ? Math.min(200, (width * 9) / 16)
    : photo ? Math.min(420, width / (hintedImageRatio(photo) ?? 1)) : 0;
  return 74 + (text ? wrappedLines(text, 16, width - 26) * 24 : 0) + media;
}

/** The gap, then the "Read article" button. */
const ARTICLE_FOOT = 45.5;

/** An article: its cover 16:10, or a boxed headline without one, then the summary and the button. */
function phoneArticle(data: TextPost, width: number): number {
  const title = asShown(data.title);
  const summary = asShown(data.content);
  const head = data.articleImageUrl
    ? (width * 10) / 16
    : 34 + Math.max(44, 18 + (title ? wrappedLines(title, 21, width - 90) * 25 : 0));
  return head + ARTICLE_FOOT + (summary && summary !== title ? 12 + wrappedLines(summary, 15.25, width) * 22.5 : 0);
}

function phoneRow({ type, data }: Row): number {
  const width = window.innerWidth - PHONE_EDGES;
  const title = asShown(data.title);
  const words = asShown(type === 'post' ? data.content : data.description);
  const body = words === title && title ? '' : words;
  const reposts = type === 'post' ? data.stats?.reposts : data.repostCount;
  const around = (reposts ? PHONE_REPOSTED : 0) + (data.quotedPost ? 8 + phoneQuoteHeight(data.quotedPost, width) : 0)
    + linkCard((type === 'post' ? data.content : data.description) ?? '');
  if (type === 'post' && data.articleBody) return PHONE_TEXT_FRAME + around + phoneArticle(data, width);
  if (type === 'post') {
    return PHONE_TEXT_FRAME + around + (title && body ? wrappedLines(title, 15.25, width) * 21 + 8 : 0)
      + (title || body ? captionHeight(body || title, 15.25, 22.5, 6, width) : 0);
  }
  if (type === 'image') {
    // The same limit as --feed-image-max-h.
    const cap = Math.min(600, Math.max(window.innerHeight * 0.55, window.innerWidth * 1.25));
    return PHONE_MEDIA_FRAME + around + Math.min(cap, width / (hintedImageRatio(data.image) ?? 1))
      + (title ? wrappedLines(title, 14, width) * 17.5 + 4 : 0) + (body ? captionHeight(body, 14, 22.75, 3, width) + 4 : 0);
  }
  const ratio = Math.max((data.isAudio ? undefined : data.storedAspect) || 16 / 9, FEED_VIDEO_MIN_ASPECT[readFeedVideoShape()]);
  return PHONE_MEDIA_FRAME + around + Math.min(window.innerHeight * 0.55, width / ratio)
    + (title ? wrappedLines(title, 14, width) * 21 + 4 : 0) + (body ? captionHeight(body, 14, 21, 3, width) + 4 : 0);
}

const phoneRows = new WeakMap<object, { width: number; height: number }>();

/** Phones show one post a row in every feed. */
export const isPhoneFeed = () => typeof window !== 'undefined' && window.innerWidth < 640;

/** The phone feed's height for a post. Worked out once per post and screen width. */
export function estimatePhoneRow(row: Row): number {
  const known = phoneRows.get(row.data);
  if (known?.width === window.innerWidth) return known.height;
  const height = Math.round(phoneRow(row));
  phoneRows.set(row.data, { width: window.innerWidth, height });
  return height;
}
