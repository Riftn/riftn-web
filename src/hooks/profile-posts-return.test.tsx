import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { EMPTY_PROFILE_FILTERS, useDeHubUserContent } from './use-dehub-profile';

vi.mock('@/lib/api/dehub', () => ({ getAuthToken: () => null }));
vi.mock('@/lib/page-posts', () => ({ takePagePosts: () => null }));
vi.mock('@/lib/live-counts', () => ({ mergeLiveCounts: vi.fn() }));
vi.mock('@/lib/sign-in-wall', () => ({ noteSignInWall: vi.fn() }));
vi.mock('@/hooks/use-unified-feed', () => ({}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it.each(['all', 'feed-simple'] as const)('refreshes expired %s rows on return, keeping fresh reads', async postType => {
  const client = new QueryClient();
  const start = Date.now();
  let rows = [{ tokenId: 1, postType: 'feed-simple' }];
  const read = vi.fn(async (url: string) => {
    const params = new URL(url).searchParams;
    expect(params.get('minter')).toBe('creator');
    expect(params.get('postType')).toBe(postType === 'all' ? null : postType);
    expect(params.get('status')).toBe('all');
    return { ok: true, json: async () => ({ result: rows, pagination: { hasMore: false } }) };
  });
  vi.stubGlobal('fetch', read);
  const open = () => renderHook(() => useDeHubUserContent({
    userId: 'creator', viewerAddress: 'viewer', filters: { ...EMPTY_PROFILE_FILTERS, postType },
  }), { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
  const first = open();
  await waitFor(() => expect(first.result.current.data?.pages[0].data).toEqual(rows));
  first.unmount();
  open().unmount();
  expect(read).toHaveBeenCalledTimes(1);
  rows = [{ tokenId: 2, postType: 'feed-simple' }, ...rows];
  vi.setSystemTime(start + 11 * 60_000);
  const back = open();
  await waitFor(() => expect(back.result.current.data?.pages[0].data).toEqual(rows));
  expect(read).toHaveBeenCalledTimes(2);
  back.unmount();
  client.clear();
});

it('keeps the cached reading pages while revalidating an invalidated custom order', async () => {
  const client = new QueryClient();
  const read = vi.fn(async (url: string) => {
    const params = new URL(url).searchParams;
    const page = Number(params.get('page'));
    expect(params.get('sortBy')).toBe('custom');
    expect(params.get('isLocked')).toBe('true');
    return { ok: true, json: async () => ({ result: [{ tokenId: page }], pagination: { hasMore: page === 1 } }) };
  });
  vi.stubGlobal('fetch', read);
  const open = () => renderHook(() => useDeHubUserContent({
    userId: 'creator', viewerAddress: 'viewer', sortMode: 'custom',
    filters: { ...EMPTY_PROFILE_FILTERS, locked: true },
  }), { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
  const first = open();
  await waitFor(() => expect(first.result.current.hasNextPage).toBe(true));
  await first.result.current.fetchNextPage();
  await waitFor(() => expect(first.result.current.data?.pages).toHaveLength(2));
  first.unmount();
  await client.invalidateQueries({ queryKey: ['dehub-user-content'], refetchType: 'none' });
  expect(read).toHaveBeenCalledTimes(2);
  const back = open();
  expect(back.result.current.data?.pages).toHaveLength(2);
  await waitFor(() => expect(back.result.current.isFetching).toBe(false));
  expect(read).toHaveBeenCalledTimes(4);
  expect(back.result.current.data?.pages).toHaveLength(2);
  back.unmount();
  client.clear();
});
