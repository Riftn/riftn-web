import { describe, it, expect, beforeEach } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { mergeLiveCounts } from '@/lib/live-counts';
import { setVoteCache, getVoteCache, clearAllVoteCaches } from '@/lib/vote-cache';

/**
 * The head poll's whole second job. Three properties have to hold or it does
 * more harm than the stale counts it exists to fix:
 *
 *  - it patches only counts and verified viewer reactions, so a background refresh can never
 *    reorder the timeline or re-slice it under a reader mid-scroll;
 *  - it leaves untouched items referentially identical, or every card's memo
 *    misses once a minute;
 *  - it never reverts the reader's own optimistic vote, which the polled row
 *    can easily predate.
 */

const KEY = ['unified-feed', { sortBy: 'createdAt' }, 20, null];

function feed(items: unknown[]) {
  return { pages: [{ items, page: 1 }], pageParams: [1] };
}

function itemsIn(client: QueryClient, key: unknown[] = KEY) {
  return (client.getQueryData(key) as { pages: Array<{ items: any[] }> }).pages[0].items;
}

describe('mergeLiveCounts', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    clearAllVoteCaches();
    queryClient = new QueryClient();
  });

  it('propagates a same-count swap and removal only to the polling viewer and pinned post', () => {
    const key = ['unified-feed', {}, 20, 'viewer'];
    const pinned = ['pinned-post', 7];
    const row = { tokenId: 7, isLiked: true, isDisliked: false, myReaction: 'like', isSaved: true };
    const poll = { viewer: 'viewer', startedAt: Date.now() };
    queryClient.setQueryData(key, feed([row]), { updatedAt: 123 });
    queryClient.setQueryData(KEY, feed([row]));
    queryClient.setQueryData(pinned, row);
    mergeLiveCounts(queryClient, [{ ...row, myReaction: 'love', isSaved: false }], poll);
    expect(itemsIn(queryClient, key)[0]).toMatchObject({ myReaction: 'love', isSaved: true });
    expect(itemsIn(queryClient)[0]).toBe(row);
    expect(queryClient.getQueryData(pinned)).toMatchObject({ myReaction: 'love' });
    mergeLiveCounts(queryClient, [{ tokenId: 7, myReaction: null }, { tokenId: 8 }], poll);
    expect(itemsIn(queryClient, key)[0].myReaction).toBe('love');
    mergeLiveCounts(queryClient, [{ ...row, isLiked: false, myReaction: null }], poll);
    expect(itemsIn(queryClient, key)[0]).toMatchObject({ isLiked: false, myReaction: null });
    expect(queryClient.getQueryState(key)?.dataUpdatedAt).toBe(123);
  });

  it('protects a local write until a complete poll started after settlement', () => {
    const key = ['unified-feed', {}, 20, 'viewer'];
    const vote = { isLiked: true, isDisliked: false, myReaction: 'love' as const, likeCount: 1, dislikeCount: 0 };
    queryClient.setQueryData(key, feed([{ tokenId: 7, ...vote }]));
    const settle = setVoteCache('7', vote);
    const rows = [{ tokenId: 7, isLiked: false, isDisliked: true, myReaction: 'dislike' }];
    const poll = { viewer: 'viewer', startedAt: Date.now() };
    mergeLiveCounts(queryClient, rows, poll);
    expect(itemsIn(queryClient, key)[0].myReaction).toBe('love');
    settle();
    mergeLiveCounts(queryClient, rows, poll);
    expect(getVoteCache('7')).toEqual(vote);
    const later = { ...poll, startedAt: Date.now() + 1 };
    mergeLiveCounts(queryClient, [{ ...rows[0], myReaction: null }], later);
    expect(getVoteCache('7')).toEqual(vote);
    mergeLiveCounts(queryClient, rows, later);
    expect(getVoteCache('7')).toBeNull();
    expect(itemsIn(queryClient, key)[0]).toMatchObject(rows[0]);
  });

  it('lifts counts onto the cached card', () => {
    queryClient.setQueryData(
      KEY,
      feed([{ tokenId: 5205, name: 'post', totalViews: 9, totalVotes: { for: 0, against: 0 }, commentCount: 0 }]),
    );

    mergeLiveCounts(queryClient, [
      { tokenId: 5205, totalViews: 16, totalVotes: { for: 1, against: 0 }, commentCount: 2 },
    ]);

    expect(itemsIn(queryClient)[0]).toMatchObject({
      name: 'post',
      totalViews: 16,
      totalVotes: { for: 1, against: 0 },
      commentCount: 2,
    });
  });

  it('leaves order, media and unrelated fields alone', () => {
    queryClient.setQueryData(
      KEY,
      feed([
        { tokenId: 1, imageUrl: 'a.jpg', totalViews: 1 },
        { tokenId: 2, imageUrl: 'b.jpg', totalViews: 2 },
      ]),
    );

    // The poll returns them the other way round, with a post the feed hasn't got.
    mergeLiveCounts(queryClient, [
      { tokenId: 9, totalViews: 99 },
      { tokenId: 2, totalViews: 20, imageUrl: 'REPLACED.jpg' },
      { tokenId: 1, totalViews: 10 },
    ]);

    const items = itemsIn(queryClient);
    expect(items.map((i) => i.tokenId)).toEqual([1, 2]);
    expect(items[1].imageUrl).toBe('b.jpg');
    expect(items.map((i) => i.totalViews)).toEqual([10, 20]);
  });

  it('keeps unchanged items referentially identical', () => {
    const still = { tokenId: 1, totalViews: 7 };
    queryClient.setQueryData(KEY, feed([still, { tokenId: 2, totalViews: 1 }]));

    mergeLiveCounts(queryClient, [
      { tokenId: 1, totalViews: 7 },
      { tokenId: 2, totalViews: 4 },
    ]);

    expect(itemsIn(queryClient)[0]).toBe(still);
  });

  it('is a no-op when nothing moved', () => {
    const before = feed([{ tokenId: 1, totalViews: 7 }]);
    queryClient.setQueryData(KEY, before);

    mergeLiveCounts(queryClient, [{ tokenId: 1, totalViews: 7 }]);

    expect(queryClient.getQueryData(KEY)).toBe(before);
  });

  it('does not revert an optimistic vote the server has yet to catch up with', () => {
    queryClient.setQueryData(KEY, feed([{ tokenId: 5205, totalViews: 9, totalVotes: { for: 1, against: 0 }, isLiked: true }]));
    setVoteCache('5205', { isLiked: true, isDisliked: false, likeCount: 1, dislikeCount: 0 });

    // The polled row predates the like.
    mergeLiveCounts(queryClient, [
      { tokenId: 5205, totalViews: 16, totalVotes: { for: 0, against: 0 }, isLiked: false },
    ]);

    const item = itemsIn(queryClient)[0];
    expect(item.totalViews).toBe(16);
    expect(item.totalVotes.for).toBe(1);
    expect(item.isLiked).toBe(true);
  });

  it('patches every cached feed variant holding the post, not just one', () => {
    const profileKey = ['unified-feed', { minter: '0xabc' }, 20, null];
    queryClient.setQueryData(KEY, feed([{ tokenId: 5205, totalViews: 9 }]));
    queryClient.setQueryData(profileKey, feed([{ tokenId: 5205, totalViews: 9 }]));

    mergeLiveCounts(queryClient, [{ tokenId: 5205, totalViews: 16 }]);

    expect(itemsIn(queryClient)[0].totalViews).toBe(16);
    expect(itemsIn(queryClient, profileKey)[0].totalViews).toBe(16);
  });

  it('does not pass a count patch off as a refetch', () => {
    queryClient.setQueryData(KEY, feed([{ tokenId: 1, totalViews: 1 }]));
    const query = queryClient.getQueryCache().findAll({ queryKey: ['unified-feed'] })[0];
    query.setState({ ...query.state, dataUpdatedAt: 0 });

    mergeLiveCounts(queryClient, [{ tokenId: 1, totalViews: 2 }]);

    // Still stale: the list itself was never revalidated, only its numbers.
    expect(query.state.dataUpdatedAt).toBe(0);
  });

  it('accepts fresh totals immediately when the server confirms the cached reaction', () => {
    queryClient.setQueryData(KEY, feed([{ tokenId: 1, isLiked: true, totalVotes: { for: 2 } }]));
    setVoteCache('1', { isLiked: true, isDisliked: false, myReaction: 'love', likeCount: 2, dislikeCount: 0 });
    mergeLiveCounts(queryClient, [{ tokenId: 1, isLiked: true, isDisliked: false, myReaction: 'love', totalVotes: { for: 12 } }]);
    expect(itemsIn(queryClient)[0].totalVotes.for).toBe(12);
  });

  it('shares refreshed totals with profile and media feeds', () => {
    const profileKey = ['dehub-user-content', 'creator', 'viewer'];
    const mediaKey = ['dehub-feed', 'video'];
    for (const key of [profileKey, mediaKey]) {
      queryClient.setQueryData(key, { pages: [{ data: [{ tokenId: 1, totalVotes: { for: 2 }, isSaved: true }] }], pageParams: [0] });
    }
    mergeLiveCounts(queryClient, [{ tokenId: 1, totalVotes: { for: 12 }, commentCount: 3 }]);
    for (const key of [profileKey, mediaKey]) {
      const row = (queryClient.getQueryData(key) as any).pages[0].data[0];
      expect(row.totalVotes.for).toBe(12);
      expect(row.commentCount).toBe(3);
      expect(row.isSaved).toBe(true);
    }
  });
});

describe('mergeLiveCounts on the pinned or boosted post', () => {
  beforeEach(() => clearAllVoteCaches());

  it('lifts counts onto the post held in its own query', () => {
    const queryClient = new QueryClient();
    const key = ['pinned-post', '8052'];
    queryClient.setQueryData(key, { tokenId: 8052, name: 'builders', totalViews: 417, totalVotes: { for: 127, against: 0 } });
    const before = queryClient.getQueryState(key)!.dataUpdatedAt;

    mergeLiveCounts(queryClient, [{ tokenId: 8052, totalViews: 858, totalVotes: { for: 207, against: 0 } }]);

    expect(queryClient.getQueryData(key)).toMatchObject({ name: 'builders', totalViews: 858, totalVotes: { for: 207, against: 0 } });
    expect(queryClient.getQueryState(key)!.dataUpdatedAt).toBe(before);
  });

  it('leaves it as the same object when nothing moved', () => {
    const queryClient = new QueryClient();
    const key = ['pinned-post', '8052'];
    const data = { tokenId: 8052, totalViews: 858 };
    queryClient.setQueryData(key, data);

    mergeLiveCounts(queryClient, [{ tokenId: 8052, totalViews: 858 }]);

    expect(queryClient.getQueryData(key)).toBe(data);
  });
});
