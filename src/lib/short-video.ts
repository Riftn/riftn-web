/**
 * API post → ShortVideo
 * =====================
 * The one mapper every shorts surface uses to turn a feed row into what the
 * shorts viewer renders: the Shorts tab, and the mixed feed a phone opens by
 * swiping up out of a fullscreen video.
 *
 * @module lib/short-video
 */

import { shownVisibility } from '@/lib/post-visibility';
import { DEHUB_CDN_BASE } from '@/lib/api/cdn-base';
import { getMediaUrl } from '@/lib/api/dehub';
import { postVideoSet } from '@/features/post/lib/video-set';
import { buildAvatarUrl, buildHlsUrl } from '@/lib/media-url';
import { resolveViewCount } from '@/lib/engagement';
import { shortsPhotoMedia } from '@/lib/shorts-photos';
import { toStoryboard } from '@/lib/storyboard';
import { storedVideoAspect } from '@/lib/video-aspect';
import type { ShortVideo, VideoItem } from '@/types/feed.types';
import { videoNeedsAccess } from '@/lib/api/dehub/video-access';
import { duetOfPost } from '@/lib/duet';

import { formatCount as formatShortCount } from '@/lib/format-count';
export function formatLikes(count: number): string {
  return formatShortCount(count);
}

// Parse duration string to seconds (e.g., "0:15" → 15)
export function parseDurationToSeconds(duration: string): number {
  if (!duration) return 0;
  const parts = duration.split(':').map(Number);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}

/** Non-video posts can still have a fallback MP4 URL derived from the token ID. */
export function isVideoSlide(short?: ShortVideo | null): boolean {
  return !!short?.videoUrl && !short.live && !short.reelPost && !short.imageUrls?.length;
}

// Profile reels arrive already covered. Keep the original out of serialized
// slides, posters and preloaders, and never reconstruct it from a token ID.
const matureSlides = new WeakMap<ShortVideo, ShortVideo>();

export function matureSlideForReveal(slide: ShortVideo): ShortVideo | undefined {
  const open = matureSlides.get(slide);
  if (!open || open.id !== slide.id || open.contentRating !== 'mature') return;
  const kind = open.reelPost?.kind;
  // A paid post opens on its own lock, which is unlocked right there.
  if (kind ? kind !== 'mature' : isVideoSlide(open) || !!open.imageUrls?.length) return open;
}

/** What "Show post" puts in place of this cover. */
export function keepMatureSlide(cover: ShortVideo, open: ShortVideo) {
  matureSlides.set(cover, open);
}

/** A row anyone can see: not paid, held, subscriber-only, hidden, blocked or on air. */
export function isOpenRow(nft: any): boolean {
  const info = nft.streamInfo ?? nft.stream?.streamInfo;
  return !!(nft.tokenId || nft.id || nft.token_id)
    && !nft.isPPV && !nft.isW2E && !nft.subscriberPlans?.length
    && !nft.isBlocked && !nft.blockedYou && !nft.isHidden && !nft.isDeleted && !nft.isRemoved
    && !nft.isLocked && !nft.is_ppv && !nft.is_w2e && !nft.plans?.length && !nft.plansDetails?.length
    && !nft.streamKey && !info?.isLive && !info?.isPayPerView && !info?.isAddBounty
    && !(info?.isLockContent && Number(info.lockAmount ?? info.lockContentAmount) > 0);
}

/** Cover mature media before any viewer player, poster or preloader receives it. */
export function asViewerSlide(short: ShortVideo): ShortVideo {
  if (short.contentRating !== 'mature' || short.reelPost?.kind === 'mature') return short;
  const cover: ShortVideo = {
    ...short,
    reelPost: { kind: 'mature', closed: short.reelPost?.closed },
    thumbnail: '',
    videoUrl: '',
    hlsUrl: undefined,
    storyboard: undefined,
    imageUrls: undefined,
    soundtrackUrl: undefined,
    duetOf: undefined,
  };
  const open = matureSlideForReveal(short);
  if (open) matureSlides.set(cover, open);
  return cover;
}

// Map video NFT to ShortVideo format
export function mapToShortVideo(nft: any, index: number): ShortVideo & { durationSeconds: number; uploadedAgo: string } {
  const id = String(nft.tokenId || nft.id || nft.token_id);
  // Use videoDuration (number in seconds) directly if available, fallback to string parsing
  const durationSeconds = typeof nft.videoDuration === 'number' 
    ? nft.videoDuration 
    : parseDurationToSeconds(nft.duration || '0:00');
  const viewCount = resolveViewCount(nft);
  const minterAddress = nft.minter || nft.creator?.id || nft.creator?.address || '';
  
  // Try all possible avatar fields - same pattern as leaderboard/profile
  const rawAvatarUrl = nft.minterAvatarUrl || nft.minterAvatarImg || nft.avatarUrl || nft.avatarImg ||
                       nft.creator?.avatar_url || nft.creator?.avatarImg || nft.creator?.avatarUrl;
  const avatarUrl = rawAvatarUrl?.startsWith('http') 
    ? rawAvatarUrl 
    : buildAvatarUrl(minterAddress, rawAvatarUrl);
  
  const voteType = nft.voteType ?? nft.userVote ?? nft.myVote ?? null;

  const short = {
    id,
    type: 'short',
    articleSlug: nft.articleSlug,
    visibility: shownVisibility(nft),
    quotePolicy: nft.quotePolicy,
    spoilerText: nft.spoilerText,
    contentRating: nft.contentRating,
    username: nft.minterDisplayName || nft.minterUsername || nft.mintername || nft.creator?.username || 'user',
    // Use minterUsername for the @handle, not display name
    handle: nft.minterUsername || nft.mintername || nft.creator?.username || 'user',
    verified: nft.creator?.is_verified || false,
    avatar: avatarUrl || undefined,
    likes: String(nft.totalVotes?.for || nft.like_count || 0),
    dislikes: nft.totalVotes?.against || nft.dislike_count || 0,
    thumbnail: getMediaUrl(nft.imageUrl) || getMediaUrl(nft.thumbnail_url) || '',
    videoUrl: getMediaUrl(nft.videoUrl) || getMediaUrl(nft.media_url) || (id ? `${DEHUB_CDN_BASE}videos/${id}.mp4` : ''),
    hlsUrl: buildHlsUrl(nft.hlsUrl),
    videoSet: postVideoSet(nft),
    transcodingStatus: nft.transcodingStatus,
    gated: videoNeedsAccess({
      isPPV: nft.streamInfo?.isPayPerView,
      isLocked: nft.streamInfo?.isLockContent,
      lockedPrice: nft.streamInfo?.lockContentAmount ?? nft.streamInfo?.lockAmount,
      subscriberPlans: nft.plansDetails ?? nft.plans,
      visibility: shownVisibility(nft),
    }),
    storyboard: toStoryboard(nft.storyboard),
    isShort: nft.postType === 'short' || nft.isShort === true,
    storedAspect: storedVideoAspect(nft.videoInfo),
    // Title and body separately, and both are rendered: the caption usually
    // lives in the title, but a short that has both used to show only one.
    title: nft.name || nft.title || '',
    description: nft.description || '',
    sound: 'Original Sound',
    ...shortsPhotoMedia(nft),
    comments: formatLikes(nft.commentCount || nft.comment_count || 0),
    shares: '0',
    repostCount: (nft.totalReposts || nft.reposts || 0) + (nft.quotes || 0),
    isReposted: nft.isReposted ?? false,
    views: formatLikes(viewCount),
    durationSeconds: Math.round(durationSeconds),
    createdAt: nft.createdAt,
    uploadedAgo: nft.uploadedAgo || nft.createdAt || '1d ago',
    creatorUsername: nft.minterUsername || nft.mintername || nft.creator?.username || 'user',
    creatorId: minterAddress,
    displayName: nft.minterDisplayName || undefined,
    isLiked: nft.isLiked ?? voteType === 'for',
    isDisliked: nft.isDisliked ?? voteType === 'against',
    duetOf: duetOfPost(nft),
  } as ShortVideo & { durationSeconds: number; uploadedAgo: string; handle: string };

  // Only the original feed row has the post type and all access flags.
  if (short.contentRating === 'mature' && !short.gated && isOpenRow(nft)
    && (nft.postType === 'short' || nft.postType === 'video' || (!nft.postType && (nft.videoUrl || nft.videoExt)) || !!short.imageUrls?.length)) {
    matureSlides.set(short, short);
  }
  return short;
}

/**
 * A feed video card's post as a short, so a tap on a phone feed video can open
 * it at the head of the shorts viewer without refetching it.
 */
export function videoItemToShort(video: VideoItem): ShortVideo {
  const short: ShortVideo = {
    id: video.id,
    type: 'short',
    articleSlug: video.articleSlug,
    visibility: video.visibility,
    quotePolicy: video.quotePolicy,
    duetOf: video.duetOf,
    spoilerText: video.spoilerText,
    username: video.channel || video.creatorUsername || 'user',
    verified: !!video.verified,
    avatar: video.channelAvatar?.startsWith('http') ? video.channelAvatar : undefined,
    likes: String(video.likeCount ?? 0),
    dislikes: video.dislikeCount ?? 0,
    thumbnail: video.thumbnail,
    videoUrl: video.videoUrl || '',
    hlsUrl: video.hlsUrl,
    videoSet: video.videoSet,
    transcodingStatus: video.transcodingStatus,
    gated: videoNeedsAccess(video),
    storyboard: video.storyboard,
    isShort: video.isShort,
    storedAspect: video.storedAspect,
    title: video.title || '',
    description: video.description || '',
    sound: 'Original Sound',
    comments: String(video.commentCount ?? 0),
    shares: '0',
    repostCount: video.repostCount ?? 0,
    isReposted: video.isReposted,
    views: video.views,
    creatorUsername: video.creatorUsername,
    creatorId: video.creatorId,
    displayName: video.channel,
    isLiked: video.isLiked,
    isDisliked: video.isDisliked,
    myReaction: video.myReaction,
    reactionCounts: video.reactionCounts,
    createdAt: video.createdAt,
    contentRating: video.contentRating,
  };
  if (video.contentRating === 'mature' && video.id && !short.gated && !video.isW2E
    && !video.isLocked && !video.isLivePost && !video.isAudio && !video.isAd) {
    matureSlides.set(short, short);
  }
  return short;
}
