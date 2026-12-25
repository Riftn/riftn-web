import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { useNotificationKeeps } from '@/hooks/use-notification-keeps';

const api = vi.hoisted(() => ({
  getNotificationKeeps: vi.fn(), saveNotificationKeep: vi.fn(), finishNotificationKeep: vi.fn(), markNotificationAsRead: vi.fn(),
}));
const byId = vi.hoisted(() => vi.fn());
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true, walletAddress: '0xA' }) }));
vi.mock('@/lib/api/dehub/notifications', () => api);
vi.mock('@/hooks/use-notifications', () => ({ notificationKeys: { all: ['notifications'], unreadCount: () => ['notifications', 'unreadCount'] } }));
vi.mock('@/hooks/use-custom-notifications', () => ({ fetchCustomNotificationsById: byId }));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

const row = (id: string) => ({ id, _id: id, read: true, type: 'system' }) as never;
const keep = (id: string, extra = {}) => ({
  id, ids: [id], kept: false, remindAt: null, remindedAt: null, alert: false, createdAt: '2026-01-01', ...extra,
});

const mount = async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const view = renderHook(() => useNotificationKeeps(), { wrapper });
  await waitFor(() => expect(view.result.current.ready).toBe(true));
  return view.result;
};

beforeEach(() => {
  vi.clearAllMocks();
  byId.mockResolvedValue([]);
  api.saveNotificationKeep.mockResolvedValue({ item: null });
  api.finishNotificationKeep.mockResolvedValue({ done: true });
  api.markNotificationAsRead.mockResolvedValue({});
});

it('joins rows from both stores and drops entries whose rows are gone', async () => {
  api.getNotificationKeeps.mockResolvedValue({
    items: [keep('a', { kept: true }), keep('custom_b', { kept: true }), keep('gone', { kept: true })], rows: [row('a')],
  });
  byId.mockResolvedValue([row('custom_b')]);
  const result = await mount();
  expect(byId).toHaveBeenCalledWith('0xA', ['custom_b']);
  expect(result.current.keeps?.map((entry) => entry.id)).toEqual(['a', 'custom_b']);
});

it('a reminder on a kept row leaves it kept, and cancelling one on its own removes the entry', async () => {
  api.getNotificationKeeps.mockResolvedValue({ items: [keep('a', { kept: true })], rows: [row('a')] });
  const result = await mount();
  api.saveNotificationKeep.mockReturnValue(new Promise(() => {}));
  const at = new Date(Date.now() + 3_600_000);

  act(() => { void result.current.save({ rows: [row('a')], keep: result.current.keeps![0], label: 'Hello' }, { remindAt: at }); });
  await waitFor(() => expect(result.current.keeps![0]).toMatchObject({ kept: true, remindAt: at.toISOString() }));
  expect(api.saveNotificationKeep).toHaveBeenCalledWith(expect.objectContaining({ id: 'a', remindAt: at.toISOString(), label: 'Hello' }));

  act(() => { void result.current.save({ rows: [row('b')] }, { remindAt: at }); });
  await waitFor(() => expect(result.current.keeps?.map((entry) => entry.id)).toEqual(['b', 'a']));
  act(() => { void result.current.save({ rows: [row('b')], keep: result.current.keeps![0] }, { remindAt: null }); });
  await waitFor(() => expect(result.current.keeps?.map((entry) => entry.id)).toEqual(['a']));
});

it('puts the row back when the write fails', async () => {
  api.getNotificationKeeps.mockResolvedValue({ items: [keep('a', { kept: true })], rows: [row('a')] });
  const result = await mount();
  api.finishNotificationKeep.mockRejectedValue(new Error('offline'));
  let ok: boolean | undefined;
  await act(async () => { ok = await result.current.finish('a'); });
  expect(ok).toBe(false);
  expect(result.current.keeps?.map((entry) => entry.id)).toEqual(['a']);
});

it('counts a reminder as seen once, and only when it had gone off', async () => {
  api.getNotificationKeeps.mockResolvedValue({
    items: [keep('a', { remindedAt: '2026-01-02', alert: true, ids: ['a', 'c'] }), keep('b', { kept: true })], rows: [row('a'), row('c'), row('b')],
  });
  const result = await mount();
  api.getNotificationKeeps.mockReturnValue(new Promise(() => {}));
  await act(async () => { result.current.seen('b'); result.current.seen('a'); result.current.seen('c'); });
  await waitFor(() => expect(result.current.keeps?.[0]).toMatchObject({ id: 'a', alert: false, remindedAt: '2026-01-02' }));
  expect(api.markNotificationAsRead).toHaveBeenCalledTimes(1);
});

it('is not ready against a server without it, so nothing is offered', async () => {
  api.getNotificationKeeps.mockRejectedValue(new Error('404'));
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } });
  const { result } = renderHook(() => useNotificationKeeps(), {
    wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  await waitFor(() => expect(api.getNotificationKeeps).toHaveBeenCalledTimes(2));
  expect(result.current.ready).toBe(false);
});
