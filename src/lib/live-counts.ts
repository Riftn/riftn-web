/**
 * Live engagement counts
 * ======================
 * Folds fresh counts into feed pages the reader is already looking at,
 * without touching the list itself.
 *
 * Kept out of use-unified-feed so it carries no React or auth imports: this is
 * cache surgery, and it is the piece worth testing on its own.
 *
 * @module lib/live-counts
 */

import type { InfiniteData, QueryClient } from '@tanstack/react-query';
import { applyVoteStateToNFT, isVoteConfirmed, type CountSource } from '@/lib/engagement';
import { getVoteCache, reconcileVoteCache, releaseSettledVote } from '@/lib/vote-cache';
import { asReaction } from '@/lib/reactions';

/** A raw /api/feed row, as cached in a unified-feed page's `items`. */
export type RawFeedRow = Record<string, unknown> & CountSource & { tokenId?: number | string };

function hasViewerReaction(row: RawFeedRow): boolean {
  const reaction = asReaction(row.myReaction);
  return (row.myReaction === null || (reaction !== null && reaction === row.myReaction))
    && row.isLiked === (reaction !== null && reaction !== 'dislike')
    && row.isDisliked === (reaction === 'dislike');
}

const REACTION_FIELDS = ['isLiked', 'isDisliked', 'myReaction'] as const;
const LIVE_COUNT_FIELDS = [
  'totalViews',
  'views',
  'totalVotes',
  'reactionCounts',
  'likes',
  'dislikes',
  'commentCount',
  'totalTips',
  'totalReposts',
  'reposts',
  'quotes',
] as const;

/** Counts are numbers or small flat objects (`totalVotes`, `reactionCounts`). */
function sameCount(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    return JSON.stringify(a) === JSON.stringify(b);
  }
  return false;
}

/**
 * Fold fresh engagement counts into every cached feed page, leaving the list
 * itself untouched.
 *
 * Counts are the part of a feed item that goes out of date while the reader is
 * looking at it. Refetching the list to pick them up would reorder and re-slice
 * the timeline underneath them — which is exactly why the list query never
 * refetches on focus. Patching count fields alone keeps the numbers honest and
 * the reader's place intact.
 *
 * EVERY `['unified-feed', …]` variant is patched, not just the one polled: the
 * same post is routinely cached by home, explore and a profile tab at once, and
 * a count is a count on all of them.
 *
 * An optimistic vote still inside the 5-minute vote cache is re-applied on top.
 * The polled row can predate the reader's own like, and snapping their own
 * button back is worse than a count that lags a minute.
 */
export function mergeLiveCounts(queryClient: QueryClient, rows: readonly RawFeedRow[], poll?: { viewer: string; startedAt: number }): void {
  if (!rows?.length) return;

  const fresh = new Map<string, RawFeedRow>();
  for (const row of rows) {
    if (row?.tokenId === undefined || row.tokenId === null) continue;
    fresh.set(String(row.tokenId), row);
  }
  for (const [id, row] of fresh) {
    if (poll && hasViewerReaction(row)) releaseSettledVote(id, poll.startedAt);
    reconcileVoteCache(id, row);
  }
  if (!fresh.size) return;

  function patchRow(item: RawFeedRow, row: RawFeedRow, sameViewer: boolean) {
    const patch: Record<string, unknown> = {};
    for (const field of LIVE_COUNT_FIELDS) {
      if (field in row && !sameCount(item[field], row[field])) patch[field] = row[field];
    }
    const pending = sameViewer ? getVoteCache(String(item.tokenId)) : null;
    if (poll && sameViewer && hasViewerReaction(row) && (!pending || isVoteConfirmed(row, pending))) {
      for (const field of REACTION_FIELDS) {
        if (row[field] !== item[field]) patch[field] = row[field];
      }
    }
    if (!Object.keys(patch).length) return item;
    const merged = { ...item, ...patch };
    return pending && !isVoteConfirmed(row, pending) ? applyVoteStateToNFT(merged, pending) : merged;
  }

  for (const query of queryClient.getQueryCache().findAll({
    predicate: (query) => ['unified-feed', 'dehub-feed', 'dehub-user-content'].includes(String(query.queryKey[0])),
  })) {
    const data = query.state.data as InfiniteData<{ items?: RawFeedRow[]; data?: RawFeedRow[] }> | undefined;
    if (!data?.pages?.length) continue;

    const viewer = query.queryKey[query.queryKey[0] === 'unified-feed' ? 3 : 2];
    const sameViewer = !poll || (typeof viewer === 'string' && viewer.toLowerCase() === poll.viewer);
    let changed = false;
    const pages = data.pages.map((page) => {
      const listKey = Array.isArray(page?.items) ? 'items' : Array.isArray(page?.data) ? 'data' : null;
      if (!listKey) return page;

      let pageChanged = false;
      // `any` deliberately: a cached page holds raw API objects, not one of the
      // mapped card types, and this walks them by field name.
      const items = (page[listKey] as any[]).map((item: any) => {
        const row = item?.tokenId === undefined ? undefined : fresh.get(String(item.tokenId));
        if (!row) return item;

        const next = patchRow(item, row, sameViewer);
        if (next !== item) pageChanged = true;
        return next;
      });

      if (!pageChanged) return page;
      changed = true;
      return { ...page, [listKey]: items };
    });

    if (!changed) continue;

    // Keep the entry's own freshness stamp. This is a count patch, not a
    // refetch: letting it look like one would persuade refetchOnMount that the
    // list is current and suppress the next real revalidation.
    queryClient.setQueryData(query.queryKey, { ...data, pages }, { updatedAt: query.state.dataUpdatedAt });
  }

  // The pinned or boosted post at the top of Home, and the boosts dealt down
  // it, are one post per query (`['pinned-post', id]`), kept out of the pages
  // above so they never show twice. Without this they held the views and
  // reactions they were first fetched with until the reader pulled to refresh.
  for (const query of queryClient.getQueryCache().findAll({ queryKey: ['pinned-post'] })) {
    const item = query.state.data as RawFeedRow | undefined;
    if (!item || typeof item !== 'object' || item.tokenId === undefined) continue;
    const row = fresh.get(String(item.tokenId));
    if (!row) continue;

    const next = patchRow(item, row, true);
    if (next === item) continue;
    queryClient.setQueryData(query.queryKey, next, { updatedAt: query.state.dataUpdatedAt });
  }
}
