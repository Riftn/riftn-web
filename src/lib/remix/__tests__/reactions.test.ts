import { beforeEach, describe, expect, it, vi } from 'vitest';

// remix_links / remix_counts rows, as the batched public reads see them.
const linksIn = vi.fn();
const countsIn = vi.fn();
const maybeSingle = vi.fn();
vi.mock('@/integrations/supabase/client', () => {
  const make = (table: string) => {
    const chain: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'order', 'limit']) chain[m] = () => chain;
    chain.maybeSingle = () => maybeSingle();
    chain.in = (_col: string, ids: number[]) => (table === 'remix_counts' ? countsIn(ids) : linksIn(ids));
    return chain;
  };
  return { supabase: { from: (table: string) => make(table) } };
});

import { currentLiveReaction, forgetReactionSummary, reactionSummary, tokenIdFromPostUrl } from '../reactions';

describe('tokenIdFromPostUrl', () => {
  it('reads the post id from Riftn post links only', () => {
    expect(tokenIdFromPostUrl('https://riftn.com/app/post/123')).toBe(123);
    expect(tokenIdFromPostUrl('https://riftn.com/post/45?ref=x')).toBe(45);
    expect(tokenIdFromPostUrl('https://staging.dehub.io/app/video/9')).toBe(9);
    expect(tokenIdFromPostUrl('https://riftn.com.evil.io/app/post/1')).toBeNull();
    expect(tokenIdFromPostUrl('http://dehub.io/app/post/1')).toBeNull();
    expect(tokenIdFromPostUrl('https://riftn.com/app/post/abc')).toBeNull();
  });
});

describe('reactionSummary', () => {
  beforeEach(() => {
    linksIn.mockReset();
    countsIn.mockReset();
    for (const id of [1, 2, 3, 4]) forgetReactionSummary(id);
  });

  it('asks once for every post in the same tick and only credits reactions', async () => {
    linksIn.mockResolvedValue({ data: [
      { remix_token_id: 1, kind: 'react', source_token_id: 9, source_username: 'alice', source_address: '0x9' },
      { remix_token_id: 3, kind: 'duet', source_token_id: 8, source_username: 'bob', source_address: '0x8' },
    ] });
    countsIn.mockResolvedValue({ data: [{ source_token_id: 2, duets: 0, stitches: 0, reactions: 4 }] });
    const [a, b, c] = await Promise.all([reactionSummary(1), reactionSummary('2'), reactionSummary(3)]);
    expect(linksIn).toHaveBeenCalledTimes(1);
    expect(linksIn).toHaveBeenCalledWith([1, 2, 3]);
    expect(countsIn).toHaveBeenCalledTimes(1);
    expect(a).toEqual({ reactionOf: { tokenId: 9, username: 'alice' }, reactions: 0 });
    expect(b).toEqual({ reactionOf: null, reactions: 4 });
    expect(c).toEqual({ reactionOf: null, reactions: 0 });
    await reactionSummary(1);
    expect(linksIn).toHaveBeenCalledTimes(1);
  });

  it('a failed lookup hides the chip and is asked again next time', async () => {
    linksIn.mockRejectedValueOnce(new Error('down'));
    countsIn.mockResolvedValueOnce({ data: [] });
    expect(await reactionSummary(4)).toEqual({ reactionOf: null, reactions: 0 });
    linksIn.mockResolvedValueOnce({ data: [] });
    countsIn.mockResolvedValueOnce({ data: [{ source_token_id: 4, duets: 0, stitches: 0, reactions: 1 }] });
    expect(await reactionSummary(4)).toEqual({ reactionOf: null, reactions: 1 });
  });
});

describe('currentLiveReaction', () => {
  it('returns the video a stream has on screen, or null', async () => {
    maybeSingle.mockResolvedValueOnce({ data: { source_token_id: '77', source_username: 'carol' } });
    expect(await currentLiveReaction(5)).toEqual({ sourceTokenId: 77, sourceUsername: 'carol' });
    maybeSingle.mockResolvedValueOnce({ data: null });
    expect(await currentLiveReaction(5)).toBeNull();
  });
});
