import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import { customNotificationKeys, customNotificationListOptions, useMarkAllCustomNotificationsAsRead } from '@/hooks/use-custom-notifications';

const response = vi.hoisted(() => vi.fn());
const asked = vi.hoisted(() => [] as string[]);
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true, walletAddress: 'A' }) }));
vi.mock('@/lib/supabase-wallet-client', () => ({ withWalletHeader: response }));
vi.mock('@/integrations/supabase/client', () => {
  const chain = { from: () => chain, update: () => chain, eq: () => chain,
    select: () => chain, order: () => chain, limit: () => chain,
    in: () => { asked.push('likes'); return chain; }, not: () => { asked.push('the rest'); return chain; } };
  return { supabase: chain };
});

it('keeps stale custom rows read while accepting new ids and rolling back a failed retry', async () => {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => useMarkAllCustomNotificationsAsRead(), { wrapper });
  const key = customNotificationKeys.list('a');
  const old = { id: 'old', read: false, created_at: '2026-01-01', recipient_address: 'a' };
  const next = { ...old, id: 'new' };
  const refresh = () => client.fetchQuery({ ...customNotificationListOptions('A', true), staleTime: 0 });
  // Every read asks twice: likes have a page of their own.
  response.mockResolvedValueOnce({ data: [old] }).mockResolvedValueOnce({ data: [] });
  await refresh();
  response.mockResolvedValueOnce({ error: null });
  await act(async () => { await result.current.mutateAsync(); });
  response.mockResolvedValueOnce({ data: [next, old] }).mockResolvedValueOnce({ data: [] });
  expect((await refresh()).map(n => n.read)).toEqual([false, true]);
  response.mockResolvedValueOnce({ error: new Error('offline') });
  await act(async () => { await expect(result.current.mutateAsync()).rejects.toThrow('offline'); });
  expect(client.getQueryData<{ read: boolean }[]>(key)?.map(n => n.read)).toEqual([false, true]);
});

it('keeps replies in the list however many likes came after them', async () => {
  asked.length = 0;
  const row = (id: string, type: string, created_at: string) => ({ id, type, created_at, read: true, recipient_address: 'a' });
  response
    .mockResolvedValueOnce({ data: [row('reply', 'feature_request_comment', '2026-01-01T10:00:00Z')] })
    .mockResolvedValueOnce({ data: Array.from({ length: 50 }, (_, i) => row(`like${i}`, 'feature_request_like', '2026-01-01T11:00:00Z')) });
  const rows = await new QueryClient().fetchQuery(customNotificationListOptions('A', true));
  expect(asked).toEqual(['the rest', 'likes']);
  expect(rows).toHaveLength(51);
  expect(rows.at(-1)?._id).toBe('custom_reply');
});

it('carries the post a fraction row is about, and nothing for rows about something else', async () => {
  const row = (id: string, type: string, reference_id: string | null) => ({ id, type, reference_id, created_at: '2026-01-01', read: true, recipient_address: 'a' });
  response
    .mockResolvedValueOnce({ data: [row('offer', 'fraction_offer', '9679'), row('listing', 'fraction_sold', 'listing-uuid'), row('reply', 'feature_request_comment', '42')] })
    .mockResolvedValueOnce({ data: [] });
  const rows = await new QueryClient().fetchQuery(customNotificationListOptions('A', true));
  const post = (id: string) => rows.find(item => item._id === `custom_${id}`)?.tokenId;
  expect([post('offer'), post('listing'), post('reply')]).toEqual([9679, undefined, undefined]);
});
