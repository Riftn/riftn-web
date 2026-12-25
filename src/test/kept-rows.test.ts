import { describe, expect, it, vi } from 'vitest';
import { keepRows } from '@/lib/kept-rows';

describe('rows kept while a list grows', () => {
  it('draws only the new posts when a page lands', () => {
    const keep = keepRows<{ id: number }>();
    const draw = vi.fn((post: { id: number }) => ({ id: post.id }));
    const page = [{ id: 1 }, { id: 2 }];
    const rows = (posts: typeof page) => posts.map((post, i) => keep(`feed-${post.id}`, [post, i === 0], 100, () => draw(post)));
    const before = rows(page);
    const after = rows([...page, { id: 3 }]);
    expect(after[0]).toBe(before[0]);
    expect(after[1]).toBe(before[1]);
    expect(draw).toHaveBeenCalledTimes(3);
  });

  it('draws a row again when its post, place or view changes', () => {
    const keep = keepRows<object>();
    const post = { id: 1, likes: 1 };
    const first = keep('feed-1', [post, false, 'list'], 100, () => ({}));
    expect(keep('feed-1', [{ ...post, likes: 2 }, false, 'list'], 100, () => ({}))).not.toBe(first);
    const second = keep('feed-1', [post, false, 'list'], 100, () => ({}));
    expect(keep('feed-1', [post, true, 'list'], 100, () => ({}))).not.toBe(second);
    const third = keep('feed-1', [post, false, 'list'], 100, () => ({}));
    expect(keep('feed-1', [post, false, 'grid'], 100, () => ({}))).not.toBe(third);
  });

  it('does not hold on to posts that left', () => {
    const keep = keepRows<object>();
    const first = keep('feed-1', [1], 2, () => ({}));
    keep('feed-2', [2], 2, () => ({}));
    keep('feed-3', [3], 2, () => ({}));
    expect(keep('feed-1', [1], 2, () => ({}))).not.toBe(first);
  });
});
