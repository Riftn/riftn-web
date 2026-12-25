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
