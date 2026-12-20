import { useLayoutEffect, useState } from 'react';
import { isTokenUnlocked, markTokenUnlocked } from '@/lib/unlocked-tokens-store';

interface Post {
  id: string;
  creatorId?: string;
  author?: { id?: string };
  isOwner?: boolean;
  isUnlocked?: boolean;
  isPPV?: boolean;
}

const viewers = new WeakMap<Post, string | undefined>();

/** Never reuse a previous account's feed response or a recycled card's unlock. */
export function usePostUnlock(post: Post, address: string | null | undefined, ready: boolean) {
  const viewer = address?.toLowerCase();
  useLayoutEffect(() => {
    if (post.isPPV && !viewers.has(post)) viewers.set(post, viewer);
  }, [post, viewer]);
  const current = ready && !!viewer && (!viewers.has(post) || viewers.get(post) === viewer);
  const creator = post.creatorId || post.author?.id;
  const own = ready && !!viewer && (creator
    ? creator.toLowerCase() === viewer
    : current && post.isOwner === true);
  const key = ready && viewer && post.id ? `${viewer}:${post.id}` : undefined;
  const [confirmed, setConfirmed] = useState<string>();
  const [held, setHeld] = useState<string>();
  const [subscribed, setSubscribed] = useState<string>();
  // Bare token IDs written by older clients have no verifiable account.
  const storedKey = post.isPPV ? key : post.id;
  const unlocked = !!key && (confirmed === key || (current && post.isUnlocked === true)
    || (!!storedKey && isTokenUnlocked(storedKey)));
  return {
    own, unlocked,
    held: !!key && held === key,
    confirmHoldings: () => {
      if (!key) return;
      if (!post.isPPV) markTokenUnlocked(post.id);
      setHeld(key);
    },
    subscribed: !!key && subscribed === key,
    confirmUnlock: () => {
      if (!key || !storedKey) return;
      markTokenUnlocked(storedKey);
      setConfirmed(key);
    },
    confirmSubscription: () => setSubscribed(key),
  };
}
