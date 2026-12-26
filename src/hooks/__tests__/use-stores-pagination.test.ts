import { describe, expect, it, vi } from 'vitest';
import { useBrowseListings, usePublicShops } from '../use-stores';

const { builder } = vi.hoisted(() => {
  const builder: any = {};
  for (const method of ['select', 'eq', 'ilike', 'order', 'range', 'limit', 'gt']) builder[method] = vi.fn(() => builder);
  builder.abortSignal = vi.fn(async () => ({ data: [{ id: '51' }], error: null }));
  return { builder };
});
vi.mock('@tanstack/react-query', () => ({ useInfiniteQuery: (options: any) => options, keepPreviousData: (data: any) => data }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: () => builder } }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({}) }));
vi.mock('@/lib/supabase-wallet-client', () => ({ withWalletHeader: (query: any) => query }));
vi.mock('@/i18n/copy', () => ({ translateCopy: (_key: string, options: any) => options.defaultValue }));

describe('store browse pagination', () => {
  it('can request listing 51 and keeps equal-price results in deterministic order', async () => {
    const options = useBrowseListings('art', 'price_asc', 'print') as any;
    const signal = new AbortController().signal;
    const result = await options.queryFn({ pageParam: 50, signal });
    expect(builder.eq).toHaveBeenCalledWith('stores.is_active', true);
    expect(builder.range).toHaveBeenCalledWith(50, 99);
    expect(builder.order.mock.calls.slice(-2)).toEqual([['price', { ascending: true }], ['id', { ascending: true }]]);
    expect(builder.abortSignal).toHaveBeenCalledWith(signal);
    expect(result).toEqual([{ id: '51' }]);
    expect(options.getNextPageParam(Array(50).fill({}), [[], []])).toBe(100);
    expect(options.getNextPageParam([{ id: '51' }], [[], []])).toBeUndefined();
  });
});

it('pages named active shops independently of listings and fails closed', async () => {
  const options = usePublicShops() as any;
  const rows = Array.from({ length: 25 }, (_, i) => ({
    id: String(i), name: i === 0 ? ' ' : ' Studio ', avatar_url: null, is_active: i !== 1,
  }));
  builder.abortSignal.mockResolvedValueOnce({ data: rows });
  const page = await options.queryFn({ pageParam: '', signal: new AbortController().signal });
  expect(builder.select).toHaveBeenLastCalledWith('id, name, avatar_url, is_active');
  expect(builder.eq).toHaveBeenCalledWith('is_active', true);
  expect(page.shops).toHaveLength(22);
  expect(page.shops[0]).toEqual({ id: '2', name: 'Studio', avatar_url: null });
  expect(options.getNextPageParam(page)).toBe('23');
  builder.abortSignal.mockResolvedValueOnce({ data: rows.slice(24) });
  const last = await options.queryFn({ pageParam: page.next });
  expect(builder.gt).toHaveBeenCalledWith('id', '23');
  expect(last.shops[0].id).toBe('24');
  expect(last.next).toBeUndefined();
  builder.abortSignal.mockResolvedValueOnce({ error: new Error('unavailable') });
  await expect(options.queryFn({ pageParam: '' })).rejects.toThrow('unavailable');
});
