/**
 * Comments take a GIF link only from Giphy, Tenor or a pack. Any other saved or
 * pasted GIF (one somebody uploaded to a chat) is attached as a file instead,
 * so it goes through the same checks as a GIF picked from the device.
 */
import { outsideImage } from './outside-image';

export function isGiphyGif(url: string): boolean {
  return /^https:\/\/media\d*\.giphy\.com\//i.test(url);
}

export function isCommentGif(url: string): boolean {
  return isGiphyGif(url)
    || /^https:\/\/(i\.giphy\.com|tenor\.com|media\.tenor\.com|c\.tenor\.com|riftn\.com\/packs)\//i.test(url)
    || /^https:\/\/[^/]+\.supabase\.co\/storage\/v1\/object\/public\/community-media\/creator-packs\//i.test(url);
}

export async function gifAsFile(url: string): Promise<File> {
  const response = await fetch(outsideImage(url), { mode: 'cors', credentials: 'omit' });
  if (!response.ok) throw new Error(`fetch failed (${response.status})`);
  return new File([await response.blob()], 'saved.gif', { type: 'image/gif' });
}

/** The picker shows GIPHY's small preview; a post gets the bigger copy of the same GIF. */
export const fullSizeGif = (url: string) =>
  url.replace(/^(https:\/\/[\w.-]+\.giphy\.com\/.+\/)200w\.gif(\?|$)/, '$1giphy-downsized-medium.gif$2');

/** A picked GIF as a file the composer can post, or null when it cannot be read. */
export async function gifFile(url: string): Promise<File | null> {
  for (const link of new Set([fullSizeGif(url), url])) {
    const file = await gifAsFile(link).catch(() => null);
    if (file?.size) return file;
  }
  return null;
}
