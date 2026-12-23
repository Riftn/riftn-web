import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import { customNotificationKeys, customNotificationListOptions, useMarkAllCustomNotificationsAsRead } from '@/hooks/use-custom-notifications';

const response = vi.hoisted(() => vi.fn());
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true, walletAddress: 'A' }) }));
vi.mock('@/lib/supabase-wallet-client', () => ({ withWalletHeader: response }));
vi.mock('@/integrations/supabase/client', () => {
  const chain = { from: () => chain, update: () => chain, eq: () => chain,
    select: () => chain, order: () => chain, limit: () => chain };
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
  response.mockResolvedValueOnce({ data: [old] });
  await refresh();
  response.mockResolvedValueOnce({ error: null });
  await act(async () => { await result.current.mutateAsync(); });
  response.mockResolvedValueOnce({ data: [next, old] });
  expect((await refresh()).map(n => n.read)).toEqual([false, true]);
  response.mockResolvedValueOnce({ error: new Error('offline') });
  await act(async () => { await expect(result.current.mutateAsync()).rejects.toThrow('offline'); });
  expect(client.getQueryData<{ read: boolean }[]>(key)?.map(n => n.read)).toEqual([false, true]);
});
