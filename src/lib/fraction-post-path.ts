import { offerIdFrom } from './fraction-offer-status';
import type { DeHubNFT } from './api/dehub/types';

type FractionPost = Pick<DeHubNFT, 'tokenId' | 'isDeleted' | 'isHidden' | 'visibility' | 'contentRating'> & {
  justMe?: boolean;
  nftOnly?: boolean;
};

// Holding fractions grants no audience rights. The normal post route still
// checks access and handles content warnings and locked media.
export function fractionPostPath(post: FractionPost, postId: string | undefined, isOwner: boolean) {
  if (!postId || !/^\d+$/.test(postId) || String(post.tokenId) !== postId) return null;
  if (post.nftOnly || post.isDeleted || post.contentRating === 'blocked' || post.contentRating === 'pending') return null;
  if (!isOwner && (post.isHidden || post.justMe || (post.visibility && post.visibility !== 'public'))) return null;
  return `/app/post/${postId}`;
}

export function fractionOfferPath(tokenId: unknown, notification?: unknown) {
  // A notification can carry only the post link. Rebuild the review route
  // from its identifiers so unrelated query parameters cannot start an action.
  const row = notification as { deepLink?: unknown; metadata?: { deepLink?: unknown } } | undefined;
  const path = row?.deepLink ?? row?.metadata?.deepLink;
  const match = typeof path === 'string'
    ? path.match(/^\/(?:app\/)?post\/(\d+)(?:\/info)?(?:\?([^#]*))?(?:#.*)?$/) : null;
  tokenId ??= match?.[1];
  if (typeof tokenId !== 'number' && typeof tokenId !== 'string') return null;
  if (!/^[1-9]\d*$/.test(String(tokenId)) || !Number.isSafeInteger(Number(tokenId))) return null;
  if (match && match[1] !== String(tokenId)) return null;

  const explicit = offerIdFrom(notification);
  const linked = match?.[2] ? new URLSearchParams(match[2]).getAll('offerId') : [];
  const linkedId = offerIdFrom({ offerId: linked[0] });
  if (linked.length > 1 || (linked.length && !linkedId) || (explicit && linkedId && explicit !== linkedId)) return null;
  const id = explicit ?? linkedId;
  return `/app/post/${tokenId}/info?tab=ownership&from=fraction-offer${id ? '&offerId=' + id : ''}`;
}
