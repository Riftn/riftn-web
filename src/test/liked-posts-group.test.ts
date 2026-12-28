import { describe, expect, it } from 'vitest';
import { groupedPostCount, likedPostCount, likedPostTokenIds } from '@/lib/notification-content';

describe("a person's likes grouped into one row", () => {
  const grouped = { tokenId: 9, aggregatedCount: 40, metadata: { likedPosts: [{ tokenId: 9 }, { tokenId: 7 }] } };

  it('lists the posts the row covers', () => {
    expect(likedPostTokenIds(grouped)).toEqual([9, 7]);
    expect(likedPostTokenIds({ tokenId: 3 })).toEqual([3]);
    expect(likedPostTokenIds({ tokenId: null })).toEqual([]);
  });

  it('counts every post, past the ones listed', () => {
    expect(likedPostCount(grouped)).toBe(40);
    expect(likedPostCount({ aggregatedCount: 3 })).toBe(1);
  });
});

it('counts posts, not comments, for several rows of one person', () => {
  expect(groupedPostCount([{ tokenId: 1 }, { tokenId: 1 }, { tokenId: 2 }, { tokenId: 3 }, { tokenId: 3 }])).toBe(3);
  expect(groupedPostCount([{ tokenId: 1 }, { tokenId: 1 }])).toBe(1);
  expect(groupedPostCount([{ tokenId: 9, aggregatedCount: 40, metadata: { likedPosts: [{ tokenId: 9 }, { tokenId: 7 }] } }, { tokenId: 3 }])).toBe(41);
});
