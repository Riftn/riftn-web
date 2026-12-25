/**
 * "Screenshot post": a clean picture of a post or a comment, made from its
 * data (public/post-shot/engine.js), not from the page.
 *
 * This is the small part the menus import: whether a post may be made into a
 * picture, and the request that opens the preview. The preview itself
 * (PostShotSheet) loads on the first request.
 */
import { useSyncExternalStore } from 'react';

export interface PostShotRequest {
  tokenId: string;
  /** Set for a comment or a reply; the post it belongs to is drawn above it. */
  commentId?: string;
  /** The frame a video was on, when the browser lets the page read it. */
  frame?: string;
  seq: number;
}

/** A post anyone can open, signed out. Paid, subscriber, private and age-rated ones have no picture. */
export function canScreenshotPost(post: {
  isPPV?: boolean | null;
  isLocked?: boolean | null;
  subscriberPlans?: unknown[] | null;
  visibility?: string | null;
  contentRating?: string | null;
}): boolean {
  return !post.isPPV && !post.isLocked
    && !post.subscriberPlans?.length
    && (!post.visibility || post.visibility === 'public')
    && (!post.contentRating || post.contentRating === 'safe');
}

// A comment row knows its post's id and nothing else about it. The post's own
// card says here when that post is closed, so its comments drop the option too.
const closed = new Set<string>();
export function setPostShotClosed(tokenId: string, isClosed: boolean) {
  if (isClosed) closed.add(tokenId); else closed.delete(tokenId);
}
export const canScreenshotComment = (tokenId: string, commentId: string) =>
  /^\d+$/.test(tokenId) && /^\d+$/.test(commentId) && !closed.has(tokenId);

function frameOf(video: HTMLVideoElement | null | undefined): string | undefined {
  if (!video?.videoWidth || video.readyState < 2 || video.currentTime <= 0) return undefined;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')!.drawImage(video, 0, 0);
    return canvas.toDataURL('image/jpeg', 0.92);
  } catch {
    // A file served from another address can be played but not read: the cover is drawn instead.
    return undefined;
  }
}

let current: PostShotRequest | null = null;
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export function openPostShot(request: { tokenId: string | number; commentId?: string; video?: HTMLVideoElement | null }) {
  seq += 1;
  current = { tokenId: String(request.tokenId), commentId: request.commentId, frame: frameOf(request.video), seq };
  emit();
}

export function closePostShot() {
  if (!current) return;
  current = null;
  emit();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export const usePostShotRequest = () => useSyncExternalStore(subscribe, () => current, () => null);
