import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useStreamChatJoins, useStreamChatMoments } from '@/hooks/use-stream-chat-joins';

const mock = vi.hoisted(() => ({ fetch: vi.fn(), watch: vi.fn(), watchGifts: vi.fn(), watchRoom: vi.fn(), leave: vi.fn() }));
vi.mock('@/lib/api/dehub/livestream', () => ({ getStreamActivities: mock.fetch }));
vi.mock('@/lib/api/dehub/stream-presence', () => ({ watchStreamJoins: mock.watch, watchStreamGifts: mock.watchGifts, watchLiveRoomEvents: mock.watchRoom }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('stream chat arrivals', () => {
  it('says when the recorded ones are in, also when they can not be read', async () => {
    const answers: ((value: unknown) => void)[] = [];
    mock.fetch.mockImplementation(() => new Promise(done => { answers.push(done); }));
    const { result, rerender } = renderHook(({ id }) => useStreamChatMoments(id), { initialProps: { id: 'stream-a' } });
    expect(result.current.loaded).toBe(false);
    mock.fetch.mockRejectedValue(new Error('no answer'));
    await act(async () => { answers.forEach(done => done({ result: [] })); });
    expect(result.current.loaded).toBe(true);
    rerender({ id: 'stream-b' });
    expect(result.current).toEqual({ joins: [], loaded: false });
    await waitFor(() => expect(result.current.loaded).toBe(true));
  });

  it('keeps a display name through confirmation and never unmasks an anonymous tip', async () => {
    mock.fetch.mockResolvedValue({ result: [] });
    const { result } = renderHook(() => useStreamChatJoins('stream-a'));
    const gift = mock.watchGifts.mock.calls[0][1];
    const confirm = mock.watchRoom.mock.calls[0][1];
    await act(async () => {
      gift({ transactionHash: 'a', amount: 5, username: 'Fan Name', displayName: 'Fan Name' });
      gift({ transactionHash: 'b', amount: 5, anonymous: true, address: 'hidden' });
      for (const transactionHash of ['a', 'b']) {
        confirm({ type: 'tipConfirmed', transactionHash, paidAmount: 4, address: 'x', user: { username: 'handle' } });
      }
    });
    expect(result.current).toHaveLength(2);
    expect(result.current[0]).toMatchObject({ username: 'Fan Name', giftAmount: 4 });
    act(() => confirm({ type: 'tipConfirmed', transactionHash: 'a', paidAmount: 4, anonymous: true, address: 'hidden' }));
    expect(result.current[0]).toMatchObject({ username: undefined, displayName: undefined, address: '' });
    expect(result.current[1]).toMatchObject({ username: undefined, address: '', giftAmount: 4 });
  });

  it('keeps the first arrival per viewer across history and reconnects', async () => {
    mock.fetch.mockResolvedValue({ result: [{ id: 'old', type: 'join', address: 'a', timestamp: '2026-01-01T00:00:00Z' }] });
    mock.watch.mockReturnValue({ leave: mock.leave });
    mock.watchGifts.mockReturnValue({ leave: mock.leave });
    mock.watchRoom.mockReturnValue({ leave: mock.leave });
    const { result, unmount } = renderHook(() => useStreamChatJoins('stream-a'));
    await waitFor(() => expect(result.current).toHaveLength(1));
    act(() => mock.watch.mock.calls[0][1]({ address: 'a', username: 'Alice' }));
    act(() => mock.watch.mock.calls[0][1]({ address: 'A', username: 'Alice returned' }));
    expect(result.current).toHaveLength(1);
    expect(result.current[0].id).toBe('old');
    act(() => mock.watch.mock.calls[0][1]({ address: 'b', username: 'Bob' }));
    expect(result.current).toHaveLength(2);
    unmount();
    expect(mock.leave).toHaveBeenCalledTimes(3);
  });

  it('shows every gift, recorded or live, with the sender and amount', async () => {
    mock.fetch.mockResolvedValue({ result: [
      { id: 'j', type: 'join', address: 'a', timestamp: '2026-01-01T00:00:00Z' },
      { id: 'g', type: 'gift', address: 'a', username: 'Alice', giftAmount: 1000, giftCurrency: 'DHB', timestamp: '2026-01-01T00:01:00Z' },
    ] });
    mock.watch.mockReturnValue({ leave: mock.leave });
    mock.watchGifts.mockReturnValue({ leave: mock.leave });
    mock.watchRoom.mockReturnValue({ leave: mock.leave });
    const { result } = renderHook(() => useStreamChatJoins('stream-a'));
    await waitFor(() => expect(result.current).toHaveLength(2));
    expect(result.current.map((m) => m.type)).toEqual(['join', 'gift']);
    act(() => mock.watchGifts.mock.calls[0][1]({ amount: 50, address: 'b', username: 'Bob', message: 'gg', transactionHash: '0xdead' }));
    expect(result.current).toHaveLength(3);
    expect(result.current[2]).toMatchObject({ type: 'gift', giftAmount: 50, username: 'Bob', message: 'gg', id: 'gift:0xdead' });
    act(() => mock.watchRoom.mock.calls[0][1]({ type: 'tipConfirmed', paidAmount: 49, address: 'b', transactionHash: '0xdead' }));
    expect(result.current[2]).toMatchObject({ username: 'Bob', giftAmount: 49 });
    // A join from the same sender right after does not swallow the gift.
    act(() => mock.watch.mock.calls[0][1]({ address: 'a', username: 'Alice', avatarImageUrl: 'avatars/a.jpg' }));
    expect(result.current).toHaveLength(3);
    const react = mock.watchRoom.mock.calls[0][1];
    act(() => {
      for (let i = 0; i < 20; i++) react({ type: 'reaction', reactionType: 'HEART', taps: 5, user: { address: 'a' } });
      react({ type: 'reaction', reactionType: 'HOT', user: { address: 'a' } });
      react({ type: 'reaction', reactionType: 'HEART', user: { address: 'b' } });
    });
    expect(result.current).toHaveLength(6);
    expect(result.current[3]).toMatchObject({ taps: 100, reactionEmoji: '❤️' });
  });

  it('brings the like lines back when a viewer returns to the live', async () => {
    mock.fetch.mockImplementation(async (_id: string, params: { type?: string }) => params.type === 'REACTION'
      ? { result: [
        { id: 'r1', type: 'reaction', address: 'b', reactionEmoji: '❤️', taps: 6, timestamp: '2026-01-01T00:01:00Z' },
        { id: 'r2', type: 'reaction', address: 'b', reactionEmoji: '❤️', taps: 4, timestamp: '2026-01-01T00:01:02Z' },
      ] }
      : { result: [
        { id: 'j', type: 'join', address: 'b', timestamp: '2026-01-01T00:00:00Z' },
        { id: 'g', type: 'gift', address: 'b', giftAmount: 5, timestamp: '2026-01-01T00:02:00Z' },
      ] });
    const { result } = renderHook(() => useStreamChatJoins('stream-a', true));
    await waitFor(() => expect(result.current).toHaveLength(3));
    expect(result.current.map((m) => m.type)).toEqual(['join', 'reaction', 'gift']);
    expect(result.current[1]).toMatchObject({ taps: 10, reactionEmoji: '❤️' });
    expect(mock.fetch).toHaveBeenCalledWith('stream-a', expect.objectContaining({ exclude: expect.arrayContaining(['REACTION']) }));
  });

  it('loads replay history without subscribing and clears it when switching streams', async () => {
    mock.fetch.mockResolvedValue({ result: [{ id: 'old', type: 'join', address: 'a', timestamp: '2026-01-01T00:00:00Z' }] });
    const { result, rerender } = renderHook(({ id }) => useStreamChatJoins(id, true), { initialProps: { id: 'a' } });
    await waitFor(() => expect(result.current).toHaveLength(1));
    mock.fetch.mockReturnValue(new Promise(() => {}));
    rerender({ id: 'b' });
    expect(result.current).toEqual([]);
    expect(mock.watch).not.toHaveBeenCalled();
  });

  it('shows a gifted-subscription checkout as one line', async () => {
    mock.fetch.mockResolvedValue({ result: [] });
    mock.watch.mockReturnValue({ leave: mock.leave });
    mock.watchGifts.mockReturnValue({ leave: mock.leave });
    mock.watchRoom.mockReturnValue({ leave: mock.leave });
    const { result } = renderHook(() => useStreamChatJoins('stream-a'));
    await waitFor(() => expect(mock.fetch).toHaveBeenCalled());
    await waitFor(() => expect(result.current).toHaveLength(0));
    act(() => mock.watchRoom.mock.calls[0][1]({ type: 'tipConfirmed', paidAmount: 5, address: 'x', transactionHash: '0x1' }));
    act(() => mock.watchRoom.mock.calls[0][1]({ type: 'giftSub', user: { address: 'c', username: 'Cy' }, count: 10, recipients: [] }));
    expect(result.current).toHaveLength(2);
    expect(result.current[0]).toMatchObject({ type: 'gift', giftAmount: 5 });
    expect(result.current[1]).toMatchObject({ type: 'giftSub', giftCount: 10, username: 'Cy', address: 'c' });
  });
});
