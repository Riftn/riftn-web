import { MEDIA_ORIGIN as CDN, RIFTN_MEDIA_ORIGIN, SPACES_DIRECT_ORIGIN, SPACES_ORIGIN } from './media-origin.js';
const sources = new Set([SPACES_ORIGIN, RIFTN_MEDIA_ORIGIN, SPACES_DIRECT_ORIGIN, 'https://api.dehub.io']);
const flag = value => [true, 'true', 1, '1'].includes(value);
const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().replace(/^@+/, '').slice(0, 120) : '';

// Keep the actual stored filename, including the upload hash. Guessing
// covers/<wallet>.jpg can resurrect a removed or superseded picture.
export function inviteMediaUrl(raw, folder) {
  if (!raw || typeof raw !== 'string') return '';
  try {
    const url = new URL(raw, CDN + '/');
    if (!sources.has(url.origin) || url.username || url.password) return '';
    const path = url.pathname.replace(/^\/statics\//, '/');
    if (!path.startsWith('/' + folder + '/') || /%2f|%5c/i.test(path)) return '';
    return CDN + path + url.search;
  } catch { return ''; }
}

export async function resolveInviteProfile(code, rows, fetchAccount) {
  const records = await rows('affiliate_codes?code=eq.' + encodeURIComponent(code) + '&active=eq.true&select=owner_address&limit=1');
  if (!records) return undefined;
  const owner = records[0]?.owner_address;
  if (!owner || typeof owner !== 'string') return null;
  const account = await fetchAccount(owner);
  if (!account) return undefined;
  if (account.address?.toLowerCase() !== owner.toLowerCase() || flag(account.isBanned) || flag(account.isDeleted)) return null;
  const username = clean(account.username);
  return {
    code, id: account._id || owner,
    name: clean(account.displayName || account.display_name) || username || 'Riftn',
    username, account,
    avatar: inviteMediaUrl(account.avatarImageUrl || account.avatarUrl || account.avatar_url, 'avatars'),
    banner: inviteMediaUrl(account.coverImageUrl || account.coverUrl || account.cover_url, 'covers'),
  };
}

/** Goes up when the Guest pass is redrawn, so chat apps fetch the new picture. */
export const INVITE_EDITION = 7;

export function inviteImageUrl(code, tag) {
  return 'https://riftn.com/_og/invite/v1/' + encodeURIComponent(code) + '/wide.png?v=' + tag;
}
