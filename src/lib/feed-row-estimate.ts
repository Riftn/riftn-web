import { hintedImageRatio } from '@/lib/image-size-hints';
import type { ImagePost, TextPost, VideoItem } from '@/types/feed.types';

/**
 * How tall a post will be before it is drawn, on the desktop one-column feed.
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
