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
  if (typeof tokenId !== 'number' && typeof tokenId !== 'string') return null;
  if (!/^[1-9]\d*$/.test(String(tokenId)) || !Number.isSafeInteger(Number(tokenId))) return null;
  const id = offerIdFrom(notification);
  return `/app/post/${tokenId}/info?tab=ownership&from=fraction-offer${id ? '&offerId=' + id : ''}`;
}
