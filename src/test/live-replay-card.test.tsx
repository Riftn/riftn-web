import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createReplayWatcher } from '@/lib/live-replay-watch';
import { __setLiveReplayWatcher, useLiveReplay } from '@/hooks/use-live-replay';
import { LiveEndedMedia } from '@/components/app/cards/LiveEndedMedia';
import { useLiveReplayItem } from '@/components/app/cards/live-replay-item';
import type { VideoItem } from '@/types/feed.types';

const fetchStream = vi.fn<(id: string) => Promise<unknown>>();
let resume: (() => void) | undefined;
const processing = (endedAt = new Date().toISOString()) => ({ status: 'ENDED', endedAt, recording: { status: 'processing' } });
const ready = { status: 'ENDED', recording: { status: 'ready', url: 'https://cdn.example/r.mp4', truncated: true } };

beforeEach(() => {
  vi.useFakeTimers();
  fetchStream.mockReset();
  __setLiveReplayWatcher(createReplayWatcher({
    fetchStream,
    isForeground: () => document.visibilityState !== 'hidden',
    onResume: callback => { resume = callback; return () => { resume = undefined; }; },
  }));
});
afterEach(() => { cleanup(); vi.useRealTimers(); __setLiveReplayWatcher(undefined); });

const liveVideo = (over: Partial<VideoItem> = {}): VideoItem => ({
  id: '10660', type: 'video', thumbnail: '', duration: '', title: 'Live', isLivePost: true, isLiveNow: false,
  livePlaybackUrls: ['https://live.example/hls/x/index.m3u8'], liveReplayRecord: processing(), ...over,
} as VideoItem);

describe('useLiveReplay', () => {
  it('is null while the stream is live', () => {
    const { result } = renderHook(() => useLiveReplay({ tokenId: '1', stream: {}, ended: false }));
    expect(result.current).toBeNull();
    expect(fetchStream).not.toHaveBeenCalled();
  });

  it('swaps in the replay once it is ready, without remounting', async () => {
    fetchStream.mockResolvedValueOnce(processing()).mockResolvedValue(ready);
    const { result } = renderHook(() => useLiveReplay({ tokenId: '1', stream: processing(), ended: true }));
    expect(result.current?.phase).toBe('pending');
    await act(() => vi.advanceTimersByTimeAsync(5_000));
    expect(result.current?.phase).toBe('pending');
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(result.current).toMatchObject({ phase: 'ready', url: 'https://cdn.example/r.mp4', truncated: true });
  });

  it('starts waiting when the stream ends in place, even with a stale record', async () => {
    fetchStream.mockResolvedValue(ready);
    const stale = { status: 'LIVE', updatedAt: new Date(Date.now() - 3 * 3600_000).toISOString() };
    const { result, rerender } = renderHook(({ ended }) => useLiveReplay({ tokenId: '2', stream: stale, ended }), { initialProps: { ended: false } });
    rerender({ ended: true });
    expect(result.current?.phase).toBe('pending');
    await act(() => vi.advanceTimersByTimeAsync(5_000));
    expect(result.current?.phase).toBe('ready');
  });

  it('does not carry one post\u2019s answer into a recycled card', async () => {
    fetchStream.mockImplementation(async id => (id === 'a' ? ready : processing()));
    const { result, rerender } = renderHook(({ id }) => useLiveReplay({ tokenId: id, stream: processing(), ended: true }), { initialProps: { id: 'a' } });
    await act(() => vi.advanceTimersByTimeAsync(5_000));
    expect(result.current?.phase).toBe('ready');
    rerender({ id: 'b' });
    expect(result.current?.phase).toBe('pending');
  });

  it('cleans up on unmount', async () => {
    fetchStream.mockResolvedValue(processing());
    const { unmount } = renderHook(() => useLiveReplay({ tokenId: '3', stream: processing(), ended: true }));
    unmount();
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(fetchStream).not.toHaveBeenCalled();
    expect(resume).toBeUndefined();
  });

  it('rechecks on resume after the tab was hidden', async () => {
    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    fetchStream.mockResolvedValue(ready);
    const { result } = renderHook(() => useLiveReplay({ tokenId: '4', stream: processing(), ended: true }));
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(fetchStream).not.toHaveBeenCalled();
    hidden.mockReturnValue('visible');
    await act(async () => { resume?.(); await vi.advanceTimersByTimeAsync(0); });
    expect(result.current?.phase).toBe('ready');
  });

  it('shows terminal states without polling', () => {
    const { result } = renderHook(() => useLiveReplay({ tokenId: '5', stream: { recording: { status: 'skipped' } }, ended: true }));
    expect(result.current?.phase).toBe('none');
    expect(fetchStream).not.toHaveBeenCalled();
  });
});

describe('useLiveReplayItem (feed card)', () => {
  it('leaves an ordinary video untouched', () => {
    const video = { id: '9', type: 'video', thumbnail: '', duration: '', title: 'v', videoUrl: 'https://cdn.example/v.mp4' } as VideoItem;
    const { result } = renderHook(() => useLiveReplayItem(video));
    expect(result.current.video).toBe(video);
    expect(result.current.replayPhase).toBeUndefined();
  });

  it('drops the dead live URL and reports pending, then becomes a playable video', async () => {
    fetchStream.mockResolvedValue(ready);
    const { result } = renderHook(() => useLiveReplayItem(liveVideo({ videoUrl: 'https://live.example/hls/x/index.m3u8' })));
    expect(result.current.video.videoUrl).toBeUndefined();
    expect(result.current.replayPhase).toBe('pending');
    await act(() => vi.advanceTimersByTimeAsync(5_000));
    expect(result.current.video.videoUrl).toBe('https://cdn.example/r.mp4');
    expect((result.current.video as VideoItem & { replayTruncated?: boolean }).replayTruncated).toBe(true);
  });

  it('flips a live card to the replay state when the room ends', () => {
    const { result } = renderHook(() => useLiveReplayItem(liveVideo({ isLiveNow: true })));
    expect(result.current.video.isLiveNow).toBe(true);
    act(() => result.current.onLiveEnded?.());
    expect(result.current.video.isLiveNow).toBe(false);
    expect(result.current.replayPhase).toBe('pending');
  });
});

describe('LiveEndedMedia', () => {
  it.each([
    ['pending', 'Preparing replay…'],
    ['none', 'No recording available'],
    ['failed', 'Recording unavailable'],
  ] as const)('labels %s', (replay, label) => {
    render(<LiveEndedMedia replay={replay} />);
    expect(screen.getByText(label)).toBeTruthy();
  });
  it('keeps the caller label once nothing is pending', () => {
    render(<LiveEndedMedia replay="expired" label="Stream ended" />);
    expect(screen.getByText('Stream ended')).toBeTruthy();
  });
});
