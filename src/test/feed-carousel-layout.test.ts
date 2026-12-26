import { expect, it } from 'vitest';
import { homeReelBatchIndex, homeSuggestedAfter } from '@/lib/feed-carousel-layout';

const reels = (columns: number, total = 20) => Array.from({ length: total }, (_, index) => index + 1)
  .flatMap(posts => {
    const batch = homeReelBatchIndex(posts, columns, total);
    return batch < 0 ? [] : [{ posts, batch }];
  });

it('leaves the opening posts clear at every width', () => {
  for (const columns of [1, 2, 3]) {
    expect(reels(columns)).toEqual([{ posts: 6, batch: 0 }, { posts: 18, batch: 1 }]);
    expect(reels(columns, 5)).toEqual([]);
  }
});

it('keeps account suggestions apart from the opening reels', () => {
  expect(homeSuggestedAfter(1)).toBe(3);
  for (const columns of [2, 3]) {
    const suggestions = homeSuggestedAfter(columns);
    expect(reels(columns).every(reel => Math.abs(reel.posts - suggestions) >= 2)).toBe(true);
  }
});
