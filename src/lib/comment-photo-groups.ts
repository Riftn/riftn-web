/**
 * Several photos in one reply
 * ===========================
 * A comment row holds one attachment, so when someone sends several photos
 * the first rides on their comment and each extra one is saved as a bare
 * photo reply right after it. Shown as they are saved, that reads as a stack
 * of empty rows, each with its own avatar, name and buttons.
 *
 * This folds those follow-up photos back onto the comment they came with, so
 * the thread shows one comment with one photo grid. It works on threads saved
 * before the fold existed too, because it only reads what was saved.
 */
import type { CommentThread, ThreadedComment } from '@/lib/comment-threads';

/** Follow-up photos land within seconds of each other; this leaves room for a slow upload. */
export const PHOTO_FOLLOW_UP_MS = 3 * 60 * 1000;

const isStillPhoto = (comment: ThreadedComment) => comment.media_type === 'image' && !!comment.media_url;
const isBarePhoto = (comment: ThreadedComment) => isStillPhoto(comment) && !comment.content.trim();
const timeOf = (comment: ThreadedComment) => new Date(comment.created_at).getTime();

export interface FoldedThreads<C extends ThreadedComment> {
  threads: CommentThread<C>[];
  /** Comment id to the photo replies folded into it, in the order sent. */
  photos: Map<string, C[]>;
}

export function foldPhotoFollowUps<C extends ThreadedComment>(threads: CommentThread<C>[]): FoldedThreads<C> {
  const photos = new Map<string, C[]>();
  const out = threads.map((thread) => {
    // Replies come oldest first; the root is older than all of them.
    const ordered = [...thread.replies].sort((a, b) => timeOf(a) - timeOf(b));
    const absorbed = new Set<string>();
    let head: C | null = isStillPhoto(thread.comment) ? thread.comment : null;
    let lastAt = head ? timeOf(head) : 0;
    for (const reply of ordered) {
      const at = timeOf(reply);
      if (
        head
        && isBarePhoto(reply)
        && reply.wallet_address.toLowerCase() === head.wallet_address.toLowerCase()
        && at - lastAt <= PHOTO_FOLLOW_UP_MS
        && at >= lastAt
      ) {
        const list = photos.get(head.id);
        if (list) list.push(reply); else photos.set(head.id, [reply]);
        absorbed.add(reply.id);
        lastAt = at;
        continue;
      }
      head = isStillPhoto(reply) ? reply : null;
      lastAt = head ? at : 0;
    }
    if (!absorbed.size) return thread;
    return { comment: thread.comment, replies: thread.replies.filter((reply) => !absorbed.has(reply.id)) };
  });
  return { threads: out, photos };
}
