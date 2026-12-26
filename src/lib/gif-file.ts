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
