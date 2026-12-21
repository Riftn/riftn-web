import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useNotifications } from '@/hooks/use-notifications';
const mocks = vi.hoisted(() => ({ notify: vi.fn(), seen: 0, rows: [] as any[] }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true }) }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { amount: string }) =>
      key === 'notifications.tokenAmount' ? options?.amount + ' tokens' : key,
  }),
}));
vi.mock('@/hooks/use-browser-notifications', () => ({ useBrowserNotifications: () => ({ showNotification: mocks.notify }), getLastSeenTimestamp: () => mocks.seen, setLastSeenTimestamp: (n: number) => { mocks.seen = n; } }));
vi.mock('@/lib/api/dehub', () => ({ getNotifications: async () => ({ items: mocks.rows, hasMore: false }) }));
afterEach(cleanup);
it('does not acknowledge an unseen notification during an unrelated rerender', async () => {
  mocks.seen = 0; mocks.notify.mockClear();
  mocks.rows = [{ id: 'old', createdAt: new Date(1000).toISOString(), read: false }];
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => React.createElement(QueryClientProvider, { client, children });
  const hook = renderHook(() => useNotifications(), { wrapper });
  await waitFor(() => expect(mocks.seen).toBe(1000));
  hook.rerender();
  expect(mocks.seen).toBe(1000);
  mocks.rows = [{ id: 'new', createdAt: new Date(2000).toISOString(), read: false, type: 'fraction_purchased', content: 'Sold for 20 DHB' }, ...mocks.rows];
  await act(async () => { await hook.result.current.refetch(); });
  await waitFor(() => expect(mocks.notify).toHaveBeenCalledTimes(1));
  hook.rerender();
  expect(mocks.notify).toHaveBeenCalledTimes(1);
  expect(mocks.notify.mock.calls[0][1]).toBe('Sold for 20 tokens');
  expect(mocks.notify.mock.calls[0][4]).toBeUndefined();
  mocks.rows = [{ id: 'offer', createdAt: new Date(3000).toISOString(), read: false, type: 'fraction_offer', tokenId: 42 }, ...mocks.rows];
  await act(async () => { await hook.result.current.refetch(); });
  await waitFor(() => expect(mocks.notify).toHaveBeenCalledTimes(2));
  expect(mocks.notify.mock.calls[1][4]).toBeTypeOf('function');
  hook.unmount(); client.clear();
});

it('shows a numbered milestone without changing a private preview or sender name', async () => {
  mocks.seen = 0;
  mocks.notify.mockClear();
  mocks.rows = [{ id: 'old', createdAt: new Date(1000).toISOString(), read: true }];
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => React.createElement(QueryClientProvider, { client, children });
  const hook = renderHook(() => useNotifications(), { wrapper });
  await waitFor(() => expect(mocks.seen).toBe(1000));
  const content = '🎉 Your post reached 100 likes!';
  const actorUsername = '🎉 Jo';
  for (const [index, type] of ['video_milestone', 'new_message'].entries()) {
    mocks.rows = [{ id: type, type, content, actorUsername, createdAt: new Date(2000 + index).toISOString(), read: false }, ...mocks.rows];
    await act(async () => { await hook.result.current.refetch(); });
    await waitFor(() => expect(mocks.notify).toHaveBeenCalledTimes(index + 1));
    expect(mocks.notify.mock.calls[index].slice(0, 2)).toEqual([
      actorUsername, type === 'video_milestone' ? 'Your post reached 100 likes!' : content,
    ]);
  }
  hook.unmount();
  client.clear();
});
