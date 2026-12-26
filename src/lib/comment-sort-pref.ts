/**
 * The comment order the reader last picked (Recent, Oldest or Liked), kept per
 * device so the next post opens in the same order (Requests ff357def). The app
 * keeps the same choice under the same key in libs/comment-sort-pref.
 */
export type CommentSortPref = 'recent' | 'oldest' | 'liked';

const KEY = 'riftn.commentSort.v1';

export function readCommentSort(): CommentSortPref {
  try {
    const value = typeof window !== 'undefined' ? window.localStorage.getItem(KEY) : null;
    return value === 'oldest' || value === 'liked' ? value : 'recent';
  } catch {
    return 'recent';
  }
}

export function saveCommentSort(value: CommentSortPref): void {
  try {
    window.localStorage.setItem(KEY, value);
  } catch {
    // Private mode or storage full: the pick still applies to this post.
  }
}
