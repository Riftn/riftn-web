import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => ({
  remove: vi.fn(),
  deletePost: vi.fn(() => Promise.resolve({ result: true })),
  endLiveStream: vi.fn(() => Promise.resolve({ result: true })),
  getLiveStream: vi.fn(),
  paused: null as null | ((paused: boolean) => void),
}));
vi.mock('@/hooks/use-optimistic-posts', () => ({ useOptimisticPosts: () => ({ removeOptimisticPost: calls.remove }) }));
vi.mock('@/lib/api/dehub/content', () => ({ deletePost: calls.deletePost }));
vi.mock('@/lib/api/dehub/livestream', () => ({ endLiveStream: calls.endLiveStream, getLiveStream: calls.getLiveStream }));
vi.mock('@/lib/api/dehub/stream-presence', () => ({
  watchStreamPlayback: (_id: string, onPaused: (paused: boolean) => void) => {
    calls.paused = onPaused;
    return { leave: () => undefined };
  },
}));

import { useLiveHandoff } from '@/features/post/hooks/useLiveHandoff';
import { useLivePlaybackFeedback } from '@/hooks/use-live-playback-feedback';

const devices = { camera: true, mic: false };
const stream = { tokenId: '7', streamId: 's7', streamKey: 'k', ingestUrl: '', playbackUrl: '' };
const mount = () => renderHook(({ open }) => useLiveHandoff(open, devices), { initialProps: { open: true } });

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => { vi.useRealTimers(); });

it('goes on air when the composer is still open', () => {
  const { result } = mount();
  act(() => result.current.goOnAir(stream));
  expect(result.current.liveStream).toEqual({ ...stream, devices });
  expect(calls.deletePost).not.toHaveBeenCalled();
});

it('takes the post down when the composer was closed while publishing', () => {
  const { result, rerender } = mount();
  const published = result.current.goOnAir; // held by the publish in flight
  rerender({ open: false });
  act(() => published(stream));
  expect(result.current.liveStream).toBeNull();
  expect(calls.remove).toHaveBeenCalledWith('7');
  expect(calls.deletePost).toHaveBeenCalledWith('7');
  expect(calls.endLiveStream).toHaveBeenCalledWith('s7');
  rerender({ open: true });
  expect(result.current.liveStream).toBeNull();
});

it('does the same when the composer is gone altogether', () => {
  const { result, unmount } = mount();
  const published = result.current.goOnAir;
  unmount();
  published(stream);
  expect(calls.deletePost).toHaveBeenCalledWith('7');
});

it('clears "paused" for a viewer who missed the live coming back', async () => {
  vi.useFakeTimers();
  calls.getLiveStream.mockResolvedValue({ status: 'LIVE' });
  const { result } = renderHook(() => useLivePlaybackFeedback('s7', false, true, 'LIVE'));
  await vi.waitFor(() => expect(calls.paused).not.toBeNull());
  act(() => calls.paused!(true));
  expect(result.current.broadcastPaused).toBe(true);
  await act(async () => { await vi.advanceTimersByTimeAsync(10_500); });
  expect(result.current.broadcastPaused).toBe(false);
  expect(result.current.broadcastEnded).toBe(false);
});
