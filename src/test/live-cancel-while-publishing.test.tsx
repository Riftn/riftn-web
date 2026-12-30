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

const picker = vi.hoisted(() => vi.fn());
vi.mock('@/lib/livepeer/display-capture', async (original) => ({ ...(await original<object>()), requestDisplayCapture: picker }));

import { useLiveHandoff } from '@/features/post/hooks/useLiveHandoff';
import { withDevice } from '@/features/post/lib/live-devices';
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

const screen = () => {
  const track = { stop: vi.fn(), readyState: 'live', kind: 'video' };
  return { track, stream: { getTracks: () => [track], getVideoTracks: () => [track], getAudioTracks: () => [track] } };
};

it('hands the picked screen to the broadcast without stopping it', async () => {
  const picked = screen();
  picker.mockResolvedValue(picked.stream);
  const { result } = mount();
  await act(async () => { expect(await result.current.pickScreen()).toBe(true); });
  act(() => result.current.goOnAir(stream));
  act(() => result.current.dropScreen());
  expect(result.current.liveStream?.screen).toBe(picked.stream);
  expect(picked.track.stop).not.toHaveBeenCalled();
});

it('stops sharing when the live never starts', async () => {
  const picked = screen();
  picker.mockResolvedValue(picked.stream);
  const { result, rerender } = mount();
  await act(async () => { await result.current.pickScreen(); });
  rerender({ open: false });
  expect(picked.track.stop).toHaveBeenCalled();
});

it('does not publish when the screen picker is dismissed', async () => {
  picker.mockRejectedValue(new DOMException('no', 'NotAllowedError'));
  const { result } = mount();
  await act(async () => { expect(await result.current.pickScreen()).toBe(false); });
});

it('shows the camera or the screen, never both', () => {
  expect(withDevice({ camera: true, mic: true }, 'screen', true)).toEqual({ camera: false, mic: true, screen: true });
  expect(withDevice({ camera: false, mic: true, screen: true }, 'camera', true)).toEqual({ camera: true, mic: true, screen: false });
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

it.each([
  ['finished', () => calls.getLiveStream.mockResolvedValue({ status: 'ENDED' })],
  ['deleted', () => calls.getLiveStream.mockRejectedValue(Object.assign(new Error('Stream not found'), { httpStatus: 404 }))],
])('stops waiting for a live that was %s without a word', async (_what, answer) => {
  vi.useFakeTimers();
  answer();
  const { result } = renderHook(() => useLivePlaybackFeedback('s7', true, true, 'LIVE'));
  await act(async () => { await vi.advanceTimersByTimeAsync(12_500); });
  expect(result.current.waitingTooLong).toBe(true);
  expect(result.current.broadcastEnded).toBe(false);
  await act(async () => { await vi.advanceTimersByTimeAsync(20_500); });
  expect(result.current.broadcastEnded).toBe(true);
});

it('keeps waiting when the status could not be read', async () => {
  vi.useFakeTimers();
  calls.getLiveStream.mockRejectedValue(Object.assign(new Error('busy'), { httpStatus: 503 }));
  const { result } = renderHook(() => useLivePlaybackFeedback('s7', true, true, 'LIVE'));
  await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
  expect(result.current.broadcastEnded).toBe(false);
});
