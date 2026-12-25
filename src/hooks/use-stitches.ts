/**
 * Stitch data for cards: what a post was stitched from, and how many stitches
 * it has.
 *
 * Read through lib/remix/remix-reads, which batches the public remix_links
 * table and remix_counts view for every chip on screen (reaction chips share
 * the same two requests). A failed read shows as "none".
 */
import { useQuery } from '@tanstack/react-query';
import { getNFTInfo } from '@/lib/api/dehub';
import type { DeHubNFT } from '@/lib/api/dehub/types';
import { listRemixes, type RemixLink } from '@/lib/remix-links';
import { loadRemixCounts, loadRemixLink } from '@/lib/remix/remix-reads';

export interface StitchSource { sourceTokenId: number; sourceUsername: string | null; sourceAddress: string }

const loadSource = async (id: string): Promise<StitchSource | null> => {
  const link = await loadRemixLink(id);
  return link && link.kind === 'stitch'
    ? { sourceTokenId: link.sourceTokenId, sourceUsername: link.sourceUsername, sourceAddress: link.sourceAddress }
    : null;
};

const loadCount = async (id: string): Promise<number> => (await loadRemixCounts(id))?.stitches ?? 0;

const STALE = 5 * 60_000;

/** The post this one stitched, or null. */
export function useStitchSource(tokenId: string | number | null | undefined, enabled = true) {
  const id = tokenId == null ? '' : String(tokenId);
  return useQuery({
    queryKey: ['stitch-source', id],
    queryFn: () => loadSource(id),
    enabled: enabled && !!id,
    staleTime: STALE,
    retry: false,
    placeholderData: null,
  }).data ?? null;
}

/** How many stitches this post has. */
export function useStitchCount(tokenId: string | number | null | undefined, enabled = true) {
  const id = tokenId == null ? '' : String(tokenId);
  return useQuery({
    queryKey: ['stitch-count', id],
    queryFn: () => loadCount(id),
    enabled: enabled && !!id,
    staleTime: STALE,
    retry: false,
    placeholderData: 0,
  }).data ?? 0;
}

export interface StitchItem { link: RemixLink; post: DeHubNFT }

/**
 * The stitches of a post, newest first, with each stitch's post for its
 * thumbnail and title. Deleted or hidden stitches are left out.
 */
export function useStitchList(tokenId: string | number | null | undefined, enabled: boolean) {
  const id = tokenId == null ? '' : String(tokenId);
  return useQuery({
    queryKey: ['stitch-list', id],
    queryFn: async () => {
      const { links } = await listRemixes(id, 'stitch');
      const posts = await Promise.allSettled(links.map(link => getNFTInfo(String(link.remixTokenId))));
      return links.flatMap((link, i) => {
        const result = posts[i];
        if (result.status !== 'fulfilled' || !result.value) return [];
        const post = result.value as DeHubNFT & { deleted?: boolean };
        if (post.isHidden || post.deleted) return [];
        return [{ link, post }];
      });
    },
    enabled: enabled && !!id,
    staleTime: 60_000,
    retry: 1,
  });
}
