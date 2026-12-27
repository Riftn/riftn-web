import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { expect, it, vi } from 'vitest';
import { useFeatureCounts, useFeatureRequestsByIds, useFeatureRequests, useInProgressFeatures, useShippedFeatures } from './use-feature-requests';

const { auth, fetchMock } = vi.hoisted(() => ({ auth: { walletAddress: "" }, fetchMock: vi.fn<typeof fetch>() }));
vi.mock('@/integrations/supabase/client', async () => {
  const { PostgrestClient } = await import('@supabase/postgrest-js');
  return { supabase: new PostgrestClient('https://example.test', { fetch: fetchMock }) };
});
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('@/lib/api/dehub', () => ({ getAccountInfo: vi.fn(), getAccountByUsername: vi.fn() }));

it('scopes all three status tabs and counts to the active wallet, including every shipped page', async () => {
  const sessionKey = 'feature-requests-shipped-cache';
  const globalCache = JSON.stringify({ ts: Date.now(), data: [{ id: 'global' }] });
  sessionStorage.setItem(sessionKey, globalCache);
  fetchMock.mockImplementation(async (url, init) => {
    const params = new URL(String(url)).searchParams;
    const wallet = params.get('author_wallet_address');
    if (wallet !== 'ilike.0xa' && wallet !== 'ilike.0xb') throw Error('missing account filter');
    const status = params.get('status') ?? '';
    if (init?.method === 'HEAD') {
      return new Response(null, { headers: { 'content-range': '*/' + (status ? 1 : 503) } });
    }
    const offset = Number(params.get('offset'));
    const total = wallet === 'ilike.0xa' && status.includes('shipped') && !status.startsWith('not.') ? 501 : 1;
    const count = Math.max(0, Math.min(Number(params.get('limit') ?? 500), total - offset));
    const data = Array.from({ length: count }, (_, i) => ({ id: wallet + (offset + i), category: 'new_feature' }));
    return new Response(JSON.stringify(data));
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = renderHook(({ wallet }) => ({
    open: useFeatureRequests('newest', 'all', '', wallet),
    queued: useInProgressFeatures(wallet),
    shipped: useShippedFeatures(wallet),
    counts: useFeatureCounts(wallet),
  }), {
    initialProps: { wallet: '0xa' },
    wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  expect(view.result.current.shipped.data).toBeUndefined();
  await waitFor(() => expect(view.result.current.shipped.data).toHaveLength(501));
  expect(view.result.current.shipped.complete).toBe(true);
  expect(view.result.current.open.data?.pages[0][0].id).toBe('ilike.0xa0');
  expect(view.result.current.queued.data?.[0].id).toBe('ilike.0xa0');
  expect(view.result.current.counts.data).toEqual({ open: 1, total: 503, shipped: 1 });
  view.rerender({ wallet: '0xb' });
  expect(view.result.current.shipped.data).toBeUndefined();
  await waitFor(() => expect(view.result.current.shipped.data?.[0].id).toBe('ilike.0xb0'));
  expect(sessionStorage.getItem(sessionKey)).toBe(globalCache);
  view.unmount();
  client.clear();
  sessionStorage.removeItem(sessionKey);
});

it('reads the whole of Shipped only when something needs it', async () => {
  const board = Array.from({ length: 700 }, (_, id) => ({ id: String(id), category: 'new_feature' }));
  const reads: string[] = [];
  fetchMock.mockImplementation(async url => {
    const params = new URL(String(url)).searchParams;
    const offset = Number(params.get('offset')), limit = Number(params.get('limit'));
    reads.push(offset + '+' + limit);
    return Response.json(board.slice(offset, offset + limit));
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = renderHook(({ all }) => useShippedFeatures(undefined, all), {
    initialProps: { all: false },
    wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  try {
    await waitFor(() => expect(view.result.current.data).toHaveLength(60));
    expect(view.result.current.complete).toBe(false);
    expect(reads).toEqual(['0+60']);
    view.rerender({ all: true });
    // The newest rows stay on screen meanwhile.
    expect(view.result.current).toMatchObject({ isLoading: false, complete: false });
    await waitFor(() => expect(view.result.current.complete).toBe(true));
    expect(view.result.current.data).toHaveLength(700);
  } finally {
    view.unmount();
    client.clear();
    sessionStorage.removeItem('feature-requests-shipped-cache');
  }
});

it('batches saved requests in bookmark order and drops private placeholders on wallet changes', async () => {
  const ids = Array.from({ length: 103 }, (_, i) => String(i));
  auth.walletAddress = '0xABC';
  const sizes: number[] = [];
  fetchMock.mockImplementation(async (url, init) => {
    const batch = new URL(String(url)).searchParams.get('id')!.slice(4, -1).split(',');
    const wallet = new Headers(init?.headers).get('x-wallet-address');
    if (!wallet) sizes.push(batch.length);
    const rows = wallet === '0xabc' ? batch : batch.slice(1);
    return Response.json(rows.reverse().map(id => ({ id, category: 'new_feature' })));
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = renderHook(() => useFeatureRequestsByIds(ids), {
    wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  try {
    await waitFor(() => expect(view.result.current.data?.map(row => row.id)).toEqual(ids));
    expect(sizes).toEqual([50, 50, 3]);
    auth.walletAddress = '0xdef';
    view.rerender();
    expect(view.result.current.data).toBeUndefined();
    await waitFor(() => expect(view.result.current.data).toHaveLength(100));
    expect(view.result.current.data?.some(row => row.id === '0')).toBe(false);
  } finally {
    auth.walletAddress = '';
    view.unmount();
    client.clear();
  }
});
