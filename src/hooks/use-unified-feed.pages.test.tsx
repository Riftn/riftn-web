import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: false, walletAddress: null }) }));

const { useUnifiedFeed } = await import('@/hooks/use-unified-feed');

afterEach(() => vi.unstubAllGlobals());

/** Where each page started and how many rows it asked for. */
async function readFour(options: Parameters<typeof useUnifiedFeed>[0]) {
  const asked: number[][] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const params = new URL(String(input instanceof Request ? input.url : input), 'https://riftn.com').searchParams;
    const page = Number(params.get('page'));
    const limit = Number(params.get('limit'));
    asked.push([(page - 1) * limit, limit]);
    return new Response(JSON.stringify({ status: true, result: [], pagination: { page, limit, hasMore: true } }));
  }));
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result, unmount } = renderHook(() => useUnifiedFeed({ postType: 'video', ...options }), { wrapper });
  for (let pages = 1; pages <= 4; pages += 1) {
    await waitFor(() => expect(result.current.data?.pages).toHaveLength(pages));
    if (pages < 4) await act(async () => { await result.current.fetchNextPage(); });
  }
  unmount();
  return asked;
}

it('asks for bigger pages further down a wall of tiles, without a gap', async () => {
  expect(await readFour({ limit: 24, mostPerPage: 96 })).toEqual([[0, 24], [24, 24], [48, 48], [96, 96]]);
});

it('keeps even pages everywhere else', async () => {
  expect(await readFour({ limit: 20 })).toEqual([[0, 20], [20, 20], [40, 20], [60, 20]]);
});

it("takes the page's own early answer only for the kind of posts it asked for", async () => {
  const early = window as unknown as { __DEHUB_FEED__?: unknown; __DEHUB_FEED_VIEWER__?: null; __DEHUB_FEED_TYPE__?: string };
  const home = { limit: 10, sortBy: 'createdAt', sortOrder: 'desc', status: 'all' } as const;
  const open = async (postType?: 'video') => {
    const fetched = vi.fn(async () => new Response(JSON.stringify({ status: true, result: [], pagination: { page: 1, limit: 10, hasMore: false } })));
    vi.stubGlobal('fetch', fetched);
    early.__DEHUB_FEED__ = Promise.resolve({ status: true, result: [], pagination: { page: 1, limit: 10, hasMore: false } });
    early.__DEHUB_FEED_VIEWER__ = null;
    const client = new QueryClient();
    const { result, unmount } = renderHook(() => useUnifiedFeed({ ...home, postType }), { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
    await waitFor(() => expect(result.current.data?.pages).toHaveLength(1));
    unmount();
    return fetched.mock.calls.length;
  };
  early.__DEHUB_FEED_TYPE__ = 'video';
  expect(await open('video')).toBe(0);
  expect(await open()).toBe(1);
  delete early.__DEHUB_FEED_TYPE__;
  expect(await open()).toBe(0);
  expect(await open('video')).toBe(1);
  delete early.__DEHUB_FEED__;
});
