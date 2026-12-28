import { describe, it, expect, beforeEach } from 'vitest';
import { initialPostSlug, takePrefetchedLive, takePrefetchedPost } from '@/lib/post-prefetch';

type W = Window & { __postPrefetch?: unknown };

function prefetch(id: string, body: unknown, extra: Record<string, unknown> = {}) {
  (window as W).__postPrefetch = { id, at: Date.now(), signedIn: false, p: Promise.resolve(body), ...extra };
}

describe('post link prefetch', () => {
  beforeEach(() => {
    localStorage.clear();
    (window as W).__postPrefetch = undefined;
  });

  it('only uses a recent resolution of the requested slug', () => {
    const w = window as Window & { __initialPostSlug?: { id: string; slug: string; at: number } };
    try {
      w.__initialPostSlug = { id: '773', slug: 'my-film', at: Date.now() };
      expect(initialPostSlug('My-Film')).toEqual({ tokenId: 773, articleSlug: 'my-film' });
      expect(initialPostSlug('another-film')).toBeUndefined();
      w.__initialPostSlug.at -= 21_000;
      expect(initialPostSlug('my-film')).toBeUndefined();
    } finally { delete w.__initialPostSlug; }
  });

  it('discards mismatched post data', async () => {
    prefetch('1', { result: { tokenId: 2 } });
    expect(await takePrefetchedPost('1')).toBeNull();
  });

  it('hands over the post asked for during page load, once', async () => {
    prefetch('8092', { result: { tokenId: 8092, name: 'hello' } });
    expect(await takePrefetchedPost('8092')).toMatchObject({ tokenId: 8092, name: 'hello' });
    expect(await takePrefetchedPost('8092')).toBeNull();
  });

  it('ignores another post, an old answer, a failed request and a changed sign-in', async () => {
    prefetch('1', { result: { tokenId: 1 } });
    expect(await takePrefetchedPost('2')).toBeNull();
    prefetch('1', { result: { tokenId: 1 } }, { at: Date.now() - 60_000 });
    expect(await takePrefetchedPost('1')).toBeNull();
    prefetch('1', null);
    expect(await takePrefetchedPost('1')).toBeNull();
    localStorage.setItem('dehub_token', 'x');
    prefetch('1', { result: { tokenId: 1 } });
    expect(await takePrefetchedPost('1')).toBeNull();
  });
});

it('hands over a live asked for by its stream id, once, and never an answer without a stream', async () => {
  localStorage.clear();
  const w = window as W & { __livePrefetch?: unknown };
  const id = '6b3010253f6ac3994db0050a';
  const sent = (body: unknown) => { w.__livePrefetch = { id, at: Date.now(), signedIn: false, p: Promise.resolve(body) }; };
  sent({ _id: id, tokenId: 11562 });
  expect(await takePrefetchedLive('6b3021da42562827015976d7')).toBeNull();
  expect(await takePrefetchedLive(id.toUpperCase())).toMatchObject({ tokenId: 11562 });
  expect(await takePrefetchedLive(id)).toBeNull();
  sent({ statusCode: 404 });
  expect(await takePrefetchedLive(id)).toBeNull();
});

describe('post link prefetch that never answers', () => {
  it('gives up so the page can ask again', async () => {
    (window as W).__postPrefetch = { id: '5', at: Date.now() - 5_990, signedIn: false, p: new Promise(() => {}) };
    expect(await takePrefetchedPost('5')).toBeNull();
  });
});
