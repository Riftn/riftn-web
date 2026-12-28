/**
 * Where uploaded media is read from at the edge. The same two addresses as
 * src/lib/api/cdn-base.ts: the storage provider's CDN host and our own. New
 * links use MEDIA_ORIGIN; a link on either address counts as ours.
 */
export const SPACES_ORIGIN = 'https://dehubcdn.ams3.cdn.digitaloceanspaces.com';
export const SPACES_DIRECT_ORIGIN = 'https://dehubcdn.ams3.digitaloceanspaces.com';
export const RIFTN_MEDIA_ORIGIN = 'https://media.riftn.com';
export const MEDIA_ORIGIN = SPACES_ORIGIN;

export const isMediaOrigin = (origin) => origin === SPACES_ORIGIN || origin === RIFTN_MEDIA_ORIGIN;

/** True for a file on one of our media addresses, optionally inside `folder` ('/avatars/'). */
export function onMedia(url, folder = '/') {
  return typeof url === 'string' && (url.startsWith(SPACES_ORIGIN + folder) || url.startsWith(RIFTN_MEDIA_ORIGIN + folder));
}
