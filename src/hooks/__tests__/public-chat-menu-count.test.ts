import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true, walletAddress: '0xme' }) }));
vi.mock('@/lib/public-chat-unread-store', () => ({
  createPublicChatUnreadStore: () => ({ subscribe: () => () => {}, hasSynced: () => true, count: () => 7 }),
}));

import { usePublicChatMenuCount, usePublicChatUnreadCount } from '@/hooks/use-public-chat-unread';
import { writePublicChatAlerts } from '@/lib/public-chat-alerts';

it('keeps Public Chat out of the menu number while its alerts are off', () => {
  const menu = renderHook(() => usePublicChatMenuCount());
  const room = renderHook(() => usePublicChatUnreadCount());
  expect(menu.result.current).toBe(7);
  act(() => writePublicChatAlerts(false));
  expect(menu.result.current).toBe(0);
  expect(room.result.current).toBe(7);
  act(() => writePublicChatAlerts(true));
  expect(menu.result.current).toBe(7);
});
