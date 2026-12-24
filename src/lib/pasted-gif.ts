/**
 * A GIF copied with "Copy media" travels as its address, because a picture on
 * the clipboard keeps only one frame. This spots that address when it is
 * pasted, so a chat box can take the moving GIF instead of printing a link.
 */
const GIF_HOST = /^(media\d*|i)\.giphy\.com$|^media\d*\.tenor\.com$|^c\.tenor\.com$/i;

/** The GIF's address when the text is one GIF link and nothing else. */
export function gifLink(text: string): string | null {
  const value = text.trim();
  if (!/^https?:\/\/\S+$/i.test(value)) return null;
  try {
    const url = new URL(value);
    if (/\.gif$/i.test(url.pathname)) return value;
    // GIPHY and Tenor also serve the same GIFs as .webp, or with no ending.
    return GIF_HOST.test(url.hostname) && !/\.(mp4|webm|html?)$/i.test(url.pathname) ? value : null;
  } catch {
    return null;
  }
}

/** The GIF a paste carries, or null to let the box paste as usual. */
export function pastedGif(data: Pick<DataTransfer, 'getData'>): string | null {
  const text = data.getData('text/plain').trim();
  const direct = gifLink(text);
  if (direct || !/^https?:\/\/\S+$/i.test(text)) return direct;
  // "Copy media" marks its own GIFs, so one whose address has no .gif in it
  // (a pack GIF, an upload) is still known for what it is.
  const html = data.getData('text/html');
  if (!html) return null;
  const image = new DOMParser().parseFromString(html, 'text/html').querySelector('img[alt="GIF"]');
  return image?.getAttribute('src') === text ? text : null;
}
