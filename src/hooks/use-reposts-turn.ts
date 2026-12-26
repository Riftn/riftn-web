import { useEffect, useState } from 'react';

/** Reposts ask at the latest this long after the profile, even if its own posts are slow. */
export const REPOSTS_ASK_MS = 700;
/** Longest a profile that has its own posts waits for the reposts between them. */
export const REPOSTS_HOLD_MS = 800;

/**
 * Reposts sit between the owner's own posts, so drawing them late moves every
 * tile after them. They ask right behind the first page of posts (never beside
 * it, so that page keeps the whole line), and the page waits for them briefly.
 */
export function useRepostsTurn(owner: string | undefined, postsReady: boolean) {
  const [askFor, setAskFor] = useState<string>();
  const [tiredOf, setTiredOf] = useState<string>();
  useEffect(() => {
    if (!owner || postsReady) return;
    const timer = setTimeout(() => setAskFor(owner), REPOSTS_ASK_MS);
    return () => clearTimeout(timer);
  }, [owner, postsReady]);
  useEffect(() => {
    if (!owner || !postsReady) return;
    const timer = setTimeout(() => setTiredOf(owner), REPOSTS_HOLD_MS);
    return () => clearTimeout(timer);
  }, [owner, postsReady]);
  return {
    ask: !!owner && (postsReady || askFor === owner),
    /** True while the page should keep its placeholder for the reposts. */
    holdFor: (settled: boolean) => !!owner && postsReady && !settled && tiredOf !== owner,
  };
}
