/**
 * Which address media files are loaded from.
 *
 * Every avatar, photo and video lives in one DigitalOcean Spaces bucket, served
 * through its CDN host, which sits behind Cloudflare (as does the image
 * transform in media-url). When a network cannot reach Cloudflare at all (an
 * ISP blocking its ranges, a short edge outage), every picture and video went
 * blank while the posts' text, served from our own API, still loaded. The
 * bucket's own address answers from DigitalOcean directly, with the same files
 * and the same CORS rules, so once the CDN host is known to be out of reach
 * media is read from there for the rest of the session. It is slower and
 * uncached, so it is only ever a fallback.
 *
 * No imports: the video player loads this on its own.
 */

/** Same value as DEHUB_CDN_BASE in api/dehub/core (a test keeps them equal). */
export const SPACES_CDN_BASE = 'https://dehubcdn.ams3.cdn.digitaloceanspaces.com/';
export const SPACES_DIRECT_BASE = 'https://dehubcdn.ams3.digitaloceanspaces.com/';

const DOWN_KEY = 'dehub:media-cdn-down';
let down = (() => {
  try { return sessionStorage.getItem(DOWN_KEY) === '1'; } catch { return false; }
})();

export function isMediaCdnDown(): boolean {
  return down;
}

export function markMediaCdnDown(): void {
  down = true;
  try { sessionStorage.setItem(DOWN_KEY, '1'); } catch { /* session-only is fine */ }
}

/** A Spaces CDN URL on the bucket's direct address; anything else untouched. */
export function directSpacesUrl(url: string): string {
  return url.startsWith(SPACES_CDN_BASE) ? SPACES_DIRECT_BASE + url.slice(SPACES_CDN_BASE.length) : url;
}

/** A media URL as it should be loaded now: the direct address while the CDN host is out of reach. */
export function cdnMediaUrl(url: string): string;
export function cdnMediaUrl(url: string | undefined): string | undefined;
export function cdnMediaUrl(url: string | undefined): string | undefined {
  return url && down ? directSpacesUrl(url) : url;
}
