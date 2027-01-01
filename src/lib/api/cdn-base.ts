/**
 * Where uploaded media lives. On its own, so code that runs before the app can use it.
 *
 * Files answer on two addresses: the storage provider's CDN host, and our own
 * media.riftn.com. New links are built on DEHUB_CDN_BASE; a link that arrives on
 * either address (an API reply, a saved draft, an old post) is ours all the same.
 */
export const SPACES_CDN_BASE = 'https://dehubcdn.ams3.cdn.digitaloceanspaces.com/';
export const RIFTN_MEDIA_BASE = 'https://media.riftn.com/';
export const DEHUB_CDN_BASE: string = SPACES_CDN_BASE;

const OWN_MEDIA_BASES = [RIFTN_MEDIA_BASE, SPACES_CDN_BASE];

/** The file's path when the URL is on one of our media addresses. */
export function ownMediaPath(url: string | null | undefined): string | undefined {
  const base = url && OWN_MEDIA_BASES.find((b) => url.startsWith(b));
  return base ? url.slice(base.length) : undefined;
}

/** Leave signatures and other host-specific parameters intact. */
export function copiedDmVideoUrl(url: string): string {
  const path = ownMediaPath(url);
  return path && /^dm-videos\/[\w.-]+\.mp4$/i.test(path) ? RIFTN_MEDIA_BASE + path : url;
}

export function isOwnMediaUrl(url: string | null | undefined): boolean {
  return ownMediaPath(url) !== undefined;
}

/**
 * A link on the storage provider's host, moved to our own address once that is
 * where media is read from. Never the other way round: files uploaded after the
 * move only exist on our own address.
 */
export function currentMediaUrl(url: string): string {
  return DEHUB_CDN_BASE === RIFTN_MEDIA_BASE && url.startsWith(SPACES_CDN_BASE)
    ? RIFTN_MEDIA_BASE + url.slice(SPACES_CDN_BASE.length)
    : url;
}
