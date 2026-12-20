import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

let finishWrite: () => void = () => {};
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/hooks/use-browser-notifications', () => ({ useBrowserNotifications: () => ({}) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true, walletAddress: "A" }) }));
vi.mock('@/lib/api/dehub', () => ({
  getNotifications: vi.fn(),
  getUnreadNotificationCount: vi.fn(),
  markNotificationAsRead: vi.fn(),
  markAllNotificationsAsRead: vi.fn(() => new Promise<void>((resolve) => { finishWrite = resolve; })),
}));

import { applyMarkedAllRead } from '@/hooks/notification-read-state';
import { MARK_ALL_READ_KEY, notificationKeys, useNotifications, useMarkAllNotificationsAsRead } from '@/hooks/use-notifications';

type Row = { id: string; read: boolean };
type List = { pages: { items: Row[] }[] };

const row = (id: string, type: string, read = false) => ({ id, type, read, category: 'engagement', createdAt: '2026-01-01' });

describe('mark all as read', () => {
  it('turns every loaded row read at once, so the tab counts go straight to nothing', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const all = notificationKeys.list(undefined, undefined, 'a');
    const likes = notificationKeys.list(undefined, ['like'], 'a');
    client.setQueryData(all, { pages: [{ items: [row('a', 'like'), row('b', 'following'), row('c', 'comment', true)] }], pageParams: [1] });
    client.setQueryData(likes, { pages: [{ items: [row('a', 'like')] }], pageParams: [1] });
    client.setQueryData(notificationKeys.unreadCount('a'), { total: 2, byCategory: { engagement: 2 } });

    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useMarkAllNotificationsAsRead(), { wrapper });
    act(() => result.current.mutate(undefined));

    await waitFor(() => {
      const unread = (key: readonly unknown[]) =>
        (client.getQueryData<List>(key)?.pages ?? []).flatMap((p) => p.items).filter((n) => !n.read).length;
      expect(unread(all)).toBe(0);
      expect(unread(likes)).toBe(0);
    });
    expect(client.getQueryData<{ total: number }>(notificationKeys.unreadCount('a'))?.total).toBe(0);
    // Live refreshes check this to hold off until the write has landed.
    expect(client.isMutating({ mutationKey: MARK_ALL_READ_KEY })).toBe(1);
    // A list answer that left before the write landed still shows the rows
    // the reader marked as read; a new id with the same timestamp stays unread.
    const stale = applyMarkedAllRead(client, 'A', [
      { ...row('a', 'like'), createdAt: '2026-01-01' },
      { ...row('new', 'like'), createdAt: '2026-01-01' },
      { ...row('b', 'following'), aggregatedCount: 2 },
    ] as never);
    expect(stale.map((n) => n.read)).toEqual([true, false, false]);
    finishWrite();
    await waitFor(() => expect(client.isMutating({ mutationKey: MARK_ALL_READ_KEY })).toBe(0));
  });
});

it('restores a failed mark without dropping an arrival or changing another wallet', async () => {
  const { markAllNotificationsAsRead } = await import('@/lib/api/dehub');
  let reject!: (reason: Error) => void;
  vi.mocked(markAllNotificationsAsRead).mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }));
  const client = new QueryClient();
  const key = notificationKeys.list(undefined, undefined, 'a');
  const other = notificationKeys.list(undefined, undefined, 'B');
  const original = row('old', 'like');
  const next = row('new', 'like');
  for (const list of [key, other]) client.setQueryData(list, { pages: [{ items: [original] }] });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => useMarkAllNotificationsAsRead(), { wrapper });
  act(() => result.current.mutate(undefined));
  await waitFor(() => expect(client.getQueryData<List>(key)?.pages[0].items[0].read).toBe(true));
  expect(client.getQueryData<List>(other)?.pages[0].items[0].read).toBe(false);
  expect(applyMarkedAllRead(client, 'B', [original] as never)[0].read).toBe(false);
  client.setQueryData(key, { pages: [{ items: [next, { ...original, read: true }] }] });
  reject(new Error('offline'));
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(client.getQueryData<List>(key)?.pages[0].items).toEqual([next, original]);
  expect(applyMarkedAllRead(client, 'a', [original] as never)[0].read).toBe(false);
});

it('keeps a confirmed row read when the next poll returns stale data and a new row', async () => {
  const { getNotifications, markAllNotificationsAsRead } = await import('@/lib/api/dehub');
  const old = row('old', 'like');
  const next = row('next', 'like');
  const page = (items: Row[]) => ({ items, hasMore: false, totalCount: items.length } as Awaited<ReturnType<typeof getNotifications>>);
  vi.mocked(getNotifications).mockResolvedValueOnce(page([old])).mockResolvedValue(page([next, old]));
  vi.mocked(markAllNotificationsAsRead).mockResolvedValueOnce({ message: 'ok', count: 1 });
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result, unmount } = renderHook(() => ({
    list: useNotifications(undefined, undefined, { notifyOnNew: false }),
    mark: useMarkAllNotificationsAsRead(),
  }), { wrapper });
  await waitFor(() => expect(result.current.list.notifications).toHaveLength(1));
  await act(async () => { await result.current.mark.mutateAsync(undefined); });
  const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 301_000);
  try {
    await act(async () => { await result.current.list.refetch(); });
    await waitFor(() => expect(result.current.list.notifications.map(n => [n.id, n.read])).toEqual([['next', false], ['old', true]]));
  } finally {
    clock.mockRestore();
    unmount();
    client.clear();
  }
});
