import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { EMPTY_PROFILE_FILTERS, useDeHubUserContent } from './use-dehub-profile';

vi.mock('@/lib/api/dehub', () => ({ getAuthToken: () => null }));
vi.mock('@/lib/page-posts', () => ({ takePagePosts: () => null }));
vi.mock('@/lib/live-counts', () => ({ mergeLiveCounts: vi.fn() }));
vi.mock('@/lib/sign-in-wall', () => ({ noteSignInWall: vi.fn() }));
vi.mock('@/hooks/use-unified-feed', () => ({}));

afterEach(() => vi.unstubAllGlobals());

it('rechecks the scoped Live list on return, including after a stream leaves it', async () => {
  const client = new QueryClient();
  const live = { tokenId: 7, postType: 'live', stream: { status: 'LIVE' } };
  let rows: typeof live[] = [];
  const read = vi.fn(async (url: string) => {
    const params = new URL(url).searchParams;
    expect(params.get('minter')).toBe('creator');
    expect(params.get('postType')).toBe('live');
    expect(params.get('isLocked')).toBe('true');
    return { ok: true, json: async () => ({ result: rows, pagination: { hasMore: false } }) };
  });
  vi.stubGlobal('fetch', read);
  const open = () => renderHook(() => useDeHubUserContent({
    userId: 'creator', viewerAddress: 'viewer',
    filters: { ...EMPTY_PROFILE_FILTERS, postType: 'live', locked: true },
  }), { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
  for (const next of [[], [live], []]) {
    rows = next;
    const tab = open();
    await waitFor(() => expect(tab.result.current.data?.pages[0].data).toEqual(next));
    tab.unmount();
  }
  expect(read).toHaveBeenCalledTimes(3);
  client.clear();
});

it('refreshes Live on a tab switch without refetching a fresh Videos tab', async () => {
  const client = new QueryClient();
  const types: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    types.push(new URL(url).searchParams.get('postType')!);
    return { ok: true, json: async () => ({ result: [], pagination: { hasMore: false } }) };
  });
  const tab = renderHook(({ live }) => useDeHubUserContent({
    userId: 'creator', filters: { ...EMPTY_PROFILE_FILTERS, postType: live ? 'live' : 'video' },
  }), {
    initialProps: { live: false },
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  for (const live of [false, true, false, true]) {
    tab.rerender({ live });
    await waitFor(() => expect(tab.result.current.isFetching).toBe(false));
  }
  expect(types).toEqual(['video', 'live', 'live']);
  tab.unmount();
  client.clear();
});
