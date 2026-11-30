/**
 * Which posts on screen belong to the viewer, so the author can change the
 * meaning of their own acronyms (`[GM]{Good morning}`) right from the post.
 *
 * Post cards register their own posts here; the acronym's hover card finds its
 * post through the `data-stats-token` the card already carries.
 */
import { useEffect } from 'react';

type OwnPost = { name: string; description: string };
const own = new Map<string, OwnPost>();

export function useOwnPostForAcronyms(tokenId: string | number | null | undefined, isOwn: boolean, name: string, description: string) {
  useEffect(() => {
    if (!isOwn || tokenId == null || tokenId === '') return;
    const id = String(tokenId);
    const entry = { name, description };
    own.set(id, entry);
    return () => {
      if (own.get(id) === entry) own.delete(id);
    };
  }, [tokenId, isOwn, name, description]);
}

export function ownPostForAcronyms(tokenId: string | null | undefined): OwnPost | undefined {
  return tokenId ? own.get(tokenId) : undefined;
}
