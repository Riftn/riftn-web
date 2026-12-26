/**
 * Prepare a linked post for the Moment editor. Photos and stream covers can
 * be edited as pictures. Video Moments are cut from the original by the server.
 */
import { getNFTInfo } from '@/lib/api/dehub/feed';
import { isBrainrotPlayable } from '@/lib/brainrot-feed';
import { mapToShortVideo } from '@/lib/short-video';
import { getMediaUrl } from '@/lib/api/dehub/core';
import { buildAvatarCdnFallbackUrl, buildAvatarUrl, buildFeedImageUrls, buildImageUrl, cdnImageSource } from '@/lib/media-url';
import { hasStreamEnded, isStreamLive } from '@/lib/live-status';
import { resolveLikeCount, resolveViewCount } from '@/lib/engagement';
import { stripSoundtrackTag } from '@/lib/soundtrack';

export interface PostMomentMedia {
  kind: 'photo' | 'video';
  url: string;
  blob?: Blob;
  duration?: number;
  details: PostMomentDetails;
  postTokenId: number;
}

export type PostMomentKind = 'photo' | 'video' | 'text' | 'live';

export interface PostMomentDetails {
  authorName?: string;
  /** The @handle, when the post has one. */
  authorHandle?: string;
  authorAddress?: string;
  avatarUrl?: string;
  title?: string;
  description?: string;
  kind?: PostMomentKind;
  short?: ReturnType<typeof mapToShortVideo>;
  /** The creator's account is private: open their profile, not the post. */
  authorPrivate?: boolean;
  views?: number;
  likes?: number;
}

/** Background picture a text post's Moment is drawn on; the card shows the words. */
export const TEXT_MOMENT_BACKDROP = '/moment-text.jpg';

const TEXT_TYPES = new Set(['feed-simple', 'article']);

export function postMomentKind(postType: unknown): PostMomentKind | undefined {
  const type = String(postType || '');
  if (type === 'live') return 'live';
  if (VIDEO_TYPES.has(type)) return 'video';
  if (PHOTO_TYPES.has(type)) return 'photo';
  if (TEXT_TYPES.has(type)) return 'text';
  return undefined;
}

const songless = (words: unknown) => (typeof words === 'string' ? stripSoundtrackTag(words) : undefined);

function firstText(...values: unknown[]): string | undefined {
  return values.find((value): value is string => typeof value === 'string' && !!value.trim())?.trim();
}

function postDetails(post: Record<string, any>): PostMomentDetails {
  const user = post.minterUser;
  const address = firstText(post.minter, user?.address);
  const avatar = firstText(user?.avatarImageUrl, post.minterAvatarUrl);
  const stream = post.postType === 'live' ? post.stream : undefined;
  // A post with a song carries it as a tag in its words, which nobody should read.
  const title = firstText(stream?.title, songless(post.title), songless(post.name));
  const description = firstText(stream?.description, songless(post.description));
  return {
    authorName: firstText(user?.displayName, post.minterDisplayName, post.minterUsername, user?.username, post.mintername),
    authorHandle: firstText(user?.username, post.minterUsername, post.mintername),
    authorAddress: address?.toLowerCase(),
    avatarUrl: address ? buildAvatarUrl(address, avatar) ?? buildAvatarCdnFallbackUrl(address, avatar) : undefined,
    title,
    description: description === title ? undefined : description,
    kind: postMomentKind(post.postType),
    authorPrivate: user?.isPrivate === true || post.minterIsPrivate === true,
    views: resolveViewCount(post),
    likes: resolveLikeCount(post),
  };
}

export async function getPostMomentDetails(tokenId: number): Promise<PostMomentDetails | null> {
  const post: Record<string, any> = await getNFTInfo(String(tokenId));
  if (!post || isGatedPost(post) || post.isHidden || post.isDeleted || post.justMe || post.mediaPrivate
    || (post.postType === 'live' && post.stream && isGatedPost(post.stream))) return null;
  const details = postDetails(post);
  if (details.kind === 'video' && !details.authorPrivate && post.videoUrl && !post.spoilerText
    && !post.isBlocked && !post.blockedYou && post.status !== 'pending' && isBrainrotPlayable(post)) {
    details.short = mapToShortVideo(post, 0);
  }
  return details;
}

export class PostMomentError extends Error {
  constructor(public reason: 'gated' | 'kind' | 'load') {
    super(reason);
  }
}

const PHOTO_TYPES = new Set(['feed-images', 'image']);
const VIDEO_TYPES = new Set(['video', 'short']);

/** Paid, held, subscriber-only and followers-only posts can't go on a public moment. */
export function isGatedPost(post: { streamInfo?: Record<string, unknown> | null; plans?: unknown; visibility?: string | null }): boolean {
  const info = (post.streamInfo || {}) as Record<string, unknown>;
  const amount = Number(info.lockAmount ?? info.lockContentAmount);
  return !!info.isPayPerView
    || (!!info.isLockContent && Number.isFinite(amount) && amount > 0)
    || (Array.isArray(post.plans) && post.plans.length > 0)
    || (!!post.visibility && post.visibility !== 'public');
}

/** `imageIndex`: the picture a multi-photo post was swiped to when it was shared. */
export async function loadPostMoment(tokenId: number, imageIndex = 0): Promise<PostMomentMedia> {
  const post = await getNFTInfo(String(tokenId)).catch(() => null) as (Record<string, any> | null);
  if (!post) throw new PostMomentError('load');
  if (isGatedPost(post)) throw new PostMomentError('gated');
  const type = String(post.postType || '');
  const details = postDetails(post);
  if (type === 'live') {
    const stream = post.stream;
    if (post.isHidden || post.justMe || post.mediaPrivate || (stream && isGatedPost(stream))) throw new PostMomentError('gated');
    if (!isStreamLive(stream) && !hasStreamEnded(stream)) throw new PostMomentError('load');
    // A broadcast can start before its first cover is ready, and live covers
    // can be replaced between fetching the post and downloading its image.
    const cover = getMediaUrl(stream?.thumbnail || post.imageUrl);
    for (const source of [cover, '/og/live-studio.jpg']) {
      if (!source) continue;
      const res = await fetch(cdnImageSource(source), { mode: 'cors', cache: 'no-store' }).catch(() => null);
      if (!res?.ok) continue;
      const blob = await res.blob();
      if (blob.size && blob.type.startsWith('image/')) {
        return { kind: 'photo', url: URL.createObjectURL(blob), blob, postTokenId: tokenId, details };
      }
    }
    throw new PostMomentError('load');
  }
  if (VIDEO_TYPES.has(type) && post.videoUrl) {
    const url = getMediaUrl(post.videoUrl);
    if (!url) throw new PostMomentError('load');
    const duration = Number(post.videoDuration);
    return { kind: 'video', url, duration: Number.isFinite(duration) && duration > 0 ? duration : undefined, postTokenId: tokenId, details };
  }
  // Text posts: the Moment is a plain background; the card draws the words.
  if (TEXT_TYPES.has(type)) {
    const res = await fetch(TEXT_MOMENT_BACKDROP).catch(() => null);
    if (!res?.ok) throw new PostMomentError('load');
    const blob = await res.blob();
    return { kind: 'photo', url: URL.createObjectURL(blob), blob, postTokenId: tokenId, details };
  }
  // Photo posts' files live under feed-images/{filename}; the API's nfts/images/... path 403s.
  const urls: unknown[] = Array.isArray(post.imageUrls) ? post.imageUrls : [];
  const at = Math.max(0, Math.min(Math.floor(imageIndex) || 0, urls.length - 1));
  const pick = (urls[at] || urls[0]) as string | undefined;
  const listed = pick ? buildFeedImageUrls([pick])?.[0] : undefined;
  const image = listed || (PHOTO_TYPES.has(type) && post.imageUrl ? buildImageUrl(tokenId, post.imageUrl) : undefined);
  if (PHOTO_TYPES.has(type) && image) {
    const src = cdnImageSource(image);
    if (!src) throw new PostMomentError('load');
    // no-store: a copy cached by a plain <img> carries no CORS header and would fail here.
    const res = await fetch(src, { mode: 'cors', cache: 'no-store' }).catch(() => null);
    if (!res?.ok) throw new PostMomentError('load');
    const blob = await res.blob();
    return { kind: 'photo', url: URL.createObjectURL(blob), blob, postTokenId: tokenId, details };
  }
  throw new PostMomentError('kind');
}
