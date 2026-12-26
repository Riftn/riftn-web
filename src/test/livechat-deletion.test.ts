import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useLiveChatMessages } from '@/hooks/use-livechat';

const events = vi.hoisted(() => new Map<string, (data: unknown) => void>());
const history = vi.hoisted(() => vi.fn());
const nobody = vi.hoisted(() => new Set<string>());
vi.mock('@/hooks/use-blocked-people', () => ({ useBlockedPeople: () => nobody }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: false }) }));
vi.mock('@/lib/api/dehub', () => ({ getLiveChatMessages: history }));
vi.mock('@/lib/api/dehub/socket', () => {
  const subscribe = (name: string) => (_room: string, handler: (data: unknown) => void) => {
    events.set(name, handler);
    return () => events.delete(name);
  };
  const noop = () => () => {};
  return {
    getSocket: () => ({ connected: true, on: vi.fn(), off: vi.fn() }),
    joinRoom: vi.fn(), leaveRoom: vi.fn(), debugSocketEvents: noop,
    onLiveChatMessage: subscribe('message'), onMessageDeleted: subscribe('delete'),
    onRoomJoined: noop, onMessageEdited: noop, onLiveChatError: noop,
    onUserBanned: noop, onUserUnbanned: noop, onReactionUpdated: noop,
    onStreamModeration: noop, onDownvoteUpdated: noop, onTipUpdated: subscribe('tip'), onCommunityMuted: noop,
  };
});

it('keeps a confirmed deletion out of queued arrivals and stale viewer history', async () => {
  vi.useFakeTimers();
  const line = { id: 'a', content: 'first', createdAt: '2026-01-01T00:00:00Z' };
  const other = { ...line, id: 'b', content: 'second' };
  let resolve!: (rows: typeof line[]) => void;
  const pending = new Promise<typeof line[]>(done => { resolve = done; });
  history.mockReturnValueOnce(pending).mockResolvedValue([line]);
  const { result, rerender, unmount } = renderHook((room) => useLiveChatMessages(room), {
    initialProps: 'stream:1',
  });
  try {
    act(() => {
      events.get('message')!(line);
      events.get('message')!(other);
      events.get('delete')!({ messageId: 'a' });
      vi.advanceTimersByTime(20);
    });
    expect(result.current.messages.map(m => m.id)).toEqual(['b']);
    expect(result.current.deletedMessageIds.has('a')).toBe(true);
    await act(async () => { resolve([line, other]); });
    expect(result.current.messages.map(m => m.id)).toEqual(['b']);
    await act(async () => { rerender('stream:2'); });
    expect(result.current.deletedMessageIds.has('a')).toBe(false);
    expect(result.current.messages.map(m => m.id)).toEqual(['a']);
    expect(result.current.isModerator).toBe(false);
  } finally {
    unmount();
    vi.useRealTimers();
  }
});

it('shows a tipped line its total from history and moves it live', async () => {
  history.mockResolvedValue([
    { id: 'a', content: 'first', createdAt: '2026-01-01T00:00:00Z', tips: 50 },
    { id: 'b', content: 'second', createdAt: '2026-01-01T00:00:01Z' },
  ]);
  const { result, unmount } = renderHook(() => useLiveChatMessages('tips-room'));
  await vi.waitFor(() => expect(result.current.messages.map((m) => m.tips)).toEqual([50, undefined]));
  act(() => events.get('tip')!({ messageId: 'b', tips: 1200 }));
  expect(result.current.messages.map((m) => m.tips)).toEqual([50, 1200]);
  unmount();
});
