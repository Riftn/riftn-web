import type { PostReaction } from './reactions';

// The heart is the one-tap reaction on posts, Shorts, comments and lives. The
// thumbs stay for votes (governance, feature requests) and for the 👎 in the
// hold tray; there is no thumbs-up base reaction any more.
export function usePostHeart() {
  return true;
}

// Preserve the exact reaction for undo, including older boolean-only likes.
export function useHeartTap(held: PostReaction | null, liked: boolean, disliked: boolean, live = false): 'love' | 'like' | null {
  void live;
  const preferred = usePostHeart();
  if (!preferred || disliked || (held && held !== 'like' && held !== 'love')) return null;
  if (held === 'like' || held === 'love') return held;
  return liked ? 'like' : 'love';
}
