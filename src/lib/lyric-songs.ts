import { getNFTInfo, type DeHubNFT } from '@/lib/api/dehub';

export function canMakeSong(post: DeHubNFT & { plans?: unknown[]; plansDetails?: unknown[] }) {
  return post.streamInfo?.allowLyricSongs === true
    && String(post.postType) === 'feed-simple' && !!post.description?.trim()
    && !post.isHidden && !post.isDeleted && !post.isQuotePost && !post.articleBody
    && !post.minterUser?.isPrivate && !post.creator?.isPrivate
    && !post.plans?.length && !post.plansDetails?.length
    && !post.streamInfo.isPayPerView && !post.streamInfo.isLockContent
    && !post.is_ppv && !post.is_locked && !post.spoilerText && (post.contentRating ?? 'safe') === 'safe'
    && (post.visibility ?? 'public') === 'public' && (post.quotePolicy ?? 'public') === 'public';
}

// Re-read the source at each handoff. A saved link or a finished generation
// can outlive a change to who may quote or see the original post.
export async function readLyrics(tokenId: number) {
  const source = await getNFTInfo(String(tokenId));
  if (Number(source?.tokenId) !== tokenId || !canMakeSong(source)) throw new Error('Lyrics unavailable');
  return source;
}

export function lyricAuthor(source: DeHubNFT) {
  return (source.minterUsername || source.minterUser?.username || source.mintername || source.minter).replace(/^@/, '');
}
