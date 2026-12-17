import { beforeEach, describe, expect, it, vi } from 'vitest';

const mock = vi.hoisted(() => {
  const listeners = new Map<string, Set<(data?: unknown) => void>>();
  const socket = {
    id: 'this-browser',
    connected: true,
    on: vi.fn((name: string, fn: (data?: unknown) => void) => {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name)!.add(fn);
    }),
    off: vi.fn((name: string, fn: (data?: unknown) => void) => listeners.get(name)?.delete(fn)),
    emit: vi.fn(), disconnect: vi.fn(),
  };
  return { listeners, socket, token: 'viewer-token' as string | null };
});
vi.mock('socket.io-client', () => ({ io: () => mock.socket }));
vi.mock('@/lib/api/dehub/core', () => ({ DEHUB_API_BASE: 'https://example.test', getAuthToken: () => mock.token }));
import { sendStreamReaction, watchStreamReactions } from '@/lib/api/dehub/stream-presence';
import { liveLikes } from '@/lib/live/like-count';

describe('live room reaction transport', () => {
  beforeEach(() => { vi.clearAllMocks(); mock.listeners.clear(); mock.socket.connected = true; mock.token = 'viewer-token'; });
  it('delivers one authoritative echo only to the matching room', () => {
    const receiveA = vi.fn();
    const receiveB = vi.fn();
    const a = watchStreamReactions('room-a', receiveA);
    const b = watchStreamReactions('room-b', receiveB);
    sendStreamReaction('room-a', 'love');
    expect(mock.socket.emit).toHaveBeenCalledWith('stream.reaction', { streamId: 'room-a', reactionType: 'HEART', taps: 1 });
    expect(receiveA).not.toHaveBeenCalled();
    mock.listeners.get('stream.reaction')!.forEach(fn => fn({ streamId: 'room-a', reactionType: 'HEART', weight: 14, user: { address: '0xABC' } }));
    expect(receiveA).toHaveBeenCalledExactlyOnceWith({ reactionType: 'HEART', weight: 14, taps: 1, address: '0xabc', isOwnReaction: false });
    expect(receiveB).not.toHaveBeenCalled();
    a.leave(); b.leave();
    expect(mock.listeners.get('stream.reaction')!.size).toBe(0);
    expect(mock.socket.disconnect).toHaveBeenCalledTimes(1);
  });
  it('rejoins on reconnect and never buffers clicks while disconnected or signed out', () => {
    const sub = watchStreamReactions('room-a', vi.fn());
    mock.socket.emit.mockClear();
    mock.socket.connected = false;
    sendStreamReaction('room-a', 'like');
    expect(mock.socket.emit).not.toHaveBeenCalled();
    mock.socket.connected = true;
    mock.listeners.get('connect')!.forEach(fn => fn());
    expect(mock.socket.emit).toHaveBeenCalledWith('stream.join.room', { streamId: 'room-a' });
    mock.socket.emit.mockClear();
    mock.token = null;
    sendStreamReaction('room-a', 'like');
    expect(mock.socket.emit).not.toHaveBeenCalled();
    sub.leave();
  });
  it('counts every tap of a quick run and takes the like total from the room', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(Date.now() + 60_000);
      const subscription = watchStreamReactions('room-c', vi.fn());
      mock.socket.emit.mockClear();
      for (let i = 0; i < 4; i++) sendStreamReaction('room-c', 'like');
      // The first goes at once, the three behind it together when the gap ends.
      expect(mock.socket.emit).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(400);
      expect(mock.socket.emit).toHaveBeenLastCalledWith('stream.reaction', { streamId: 'room-c', reactionType: 'LIKE', taps: 3 });
      mock.listeners.get('stream.reaction')!.forEach(fn => fn({ streamId: 'room-c', reactionType: 'LIKE', likeCount: 1204 }));
      expect(liveLikes('room-c')).toBe(1204);
      mock.listeners.get('stream.likes')!.forEach(fn => fn({ streamId: 'room-c', likeCount: 900 }));
      expect(liveLikes('room-c')).toBe(1204);
      subscription.leave();
    } finally {
      vi.useRealTimers();
    }
  });

  it('carries the reactor address so a viewer can drop the echo of their own tap', () => {
    const receive = vi.fn();
    const sub = watchStreamReactions('room-a', receive);
    // A gateway that could not resolve the user still animates for the room.
    mock.listeners.get('stream.reaction')!.forEach(fn => fn({ streamId: 'room-a', reactionType: 'LIKE', weight: 1 }));
    expect(receive).toHaveBeenCalledExactlyOnceWith({ reactionType: 'LIKE', weight: 1, taps: 1, address: null, isOwnReaction: false });
    sub.leave();
  });
  it('only marks the sending connection as the optimistic echo, even with the same wallet', () => {
    const receive = vi.fn();
    const sub = watchStreamReactions('room-a', receive);
    for (const sourceSocketId of ['apk-socket', 'this-browser']) {
      mock.listeners.get('stream.reaction')!.forEach(fn => fn({
        streamId: 'room-a', reactionType: 'LIKE', sourceSocketId, user: { address: '0xABC' },
      }));
    }
    expect(receive.mock.calls.map(([event]) => event.isOwnReaction)).toEqual([false, true]);
    sub.leave();
  });
});
