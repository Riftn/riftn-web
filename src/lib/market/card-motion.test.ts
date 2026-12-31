import { describe, expect, it, vi } from 'vitest';
import { cardMotionOf, takeCardTurn } from './card-motion';

const urls = { video: (id: number | string) => `v/${id}`, picture: (path: string) => `p/${path}` };

describe('cards that move', () => {
  it('plays open videos and GIFs only', () => {
    expect(cardMotionOf({ tokenId: 7, postType: 'video' }, false, urls)).toEqual({ kind: 'video', url: 'v/7' });
    expect(cardMotionOf({ tokenId: 7, postType: 'feed-images', imageUrls: ['a.gif'] }, false, urls)).toEqual({ kind: 'gif', url: 'p/a.gif' });
    expect(cardMotionOf({ tokenId: 7, postType: 'feed-images', imageUrls: ['a.jpg'] }, false, urls)).toBeNull();
    expect(cardMotionOf({ tokenId: 7, postType: 'video' }, true, urls)).toBeNull();
    expect(cardMotionOf({ tokenId: 7, postType: 'video', isHidden: true }, false, urls)).toBeNull();
    expect(cardMotionOf({ tokenId: 7, postType: 'video', contentRating: 'mature' }, false, urls)).toBeNull();
  });

  it('lets three play and gives the next one its turn', () => {
    const starts = Array.from({ length: 5 }, () => vi.fn());
    const back = starts.map((start) => takeCardTurn(start));
    expect(starts.map((s) => s.mock.calls.length)).toEqual([1, 1, 1, 0, 0]);
    back[3]();
    back[0]();
    back[0]();
    expect(starts.map((s) => s.mock.calls.length)).toEqual([1, 1, 1, 0, 1]);
    [1, 2, 4].forEach((i) => back[i]());
  });
});
