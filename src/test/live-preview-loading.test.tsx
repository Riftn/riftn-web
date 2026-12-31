import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveFeedPreview } from '@/components/app/cards/LiveFeedPreview';

vi.mock('@/components/app/cards/LiveEndedMedia', () => ({ LiveEndedMedia: () => <div>Poster</div> }));
// The gift layer has its own test (live-video-gifts).
vi.mock('@/components/app/live/LiveVideoGifts', () => ({ default: () => null }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true, walletAddress: 'viewer' }) }));
const presence = vi.hoisted(() => ({ join: vi.fn(), leave: vi.fn(), observe: vi.fn(() => ({ leave: vi.fn() })), playback: vi.fn((_id: string, _callback: (paused: boolean) => void, _ended?: () => void) => ({ leave: vi.fn() })) }));
vi.mock('@/lib/api/dehub/stream-presence', () => ({
  joinStreamPresence: presence.join,
  watchStreamReactions: presence.observe,
  watchStreamPlayback: presence.playback,
}));

const recoverMediaError = vi.hoisted(() => vi.fn());
vi.mock('hls.js', () => ({
  default: class {
    static isSupported = () => true;
    static Events = { ERROR: 'error' };
    on = vi.fn();
    loadSource = vi.fn();
    attachMedia = vi.fn();
    recoverMediaError = recoverMediaError;
    destroy = vi.fn();
  },
}));

let visibility: IntersectionObserverCallback;
beforeEach(() => {
  vi.clearAllMocks();
  presence.join.mockReturnValue({ leave: presence.leave });
  vi.stubGlobal('RTCPeerConnection', undefined);
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: IntersectionObserverCallback) { visibility = callback; }
    observe() {}
    disconnect() {}
  });
  vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('probably');
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function mount(streamId?: string, isOwner = false) {
  const result = render(<MemoryRouter><LiveFeedPreview streamId={streamId} isOwner={isOwner} urls={['https://example.com/live.m3u8']} /></MemoryRouter>);
  act(() => visibility([{ isIntersecting: true, intersectionRatio: 1 } as IntersectionObserverEntry], {} as IntersectionObserver));
  return result.container.querySelector('video')!;
}

describe('live preview loading feedback', () => {
  it.each(['native', 'hls.js'])('recovers frozen %s video while audio and dropped frames advance', async (path) => {
    vi.useFakeTimers();
    if (path === 'hls.js') vi.mocked(HTMLMediaElement.prototype.canPlayType).mockReturnValue('');
    const video = mount();
    await act(async () => { await vi.dynamicImportSettled(); });
    const quality = { totalVideoFrames: 100, droppedVideoFrames: 0 };
    Object.defineProperties(video, {
      paused: { value: false },
      videoWidth: { value: 1920 },
      videoHeight: { value: 1080 },
      getVideoPlaybackQuality: { value: () => quality },
    });
    const recover = path === 'native' ? vi.spyOn(video, 'load').mockClear() : recoverMediaError;
    const tick = () => {
      video.currentTime += 2;
      quality.totalVideoFrames += 60;
      quality.droppedVideoFrames += 60;
      act(() => { vi.advanceTimersByTime(2000); });
    };
    if (path === 'hls.js') {
      act(() => { vi.advanceTimersByTime(8000); });
      expect(recover).not.toHaveBeenCalled();
    }
    quality.totalVideoFrames++;
    tick(); // Establish a picture.
    tick();
    expect(recover).not.toHaveBeenCalled();
    tick();
    expect(recover).toHaveBeenCalledOnce();
  });

  it('releases the old playlist during a broadcast pause and reopens the master on resume', async () => {
    const video = mount('stream-a');
    await waitFor(() => expect(presence.playback).toHaveBeenCalled());
    const playback = presence.playback.mock.calls[0][1];
    await waitFor(() => expect(video.getAttribute('src')).toBe('https://example.com/live.m3u8'));
    expect(screen.getByText('LIVE').querySelector('[data-live-dot]')).toBeVisible();
    act(() => playback(true));
    expect(video.hasAttribute('src')).toBe(false);
    expect(video.load).toHaveBeenCalled();
    expect(screen.getByRole('status', { name: 'Live paused' })).toBeVisible();
    expect(screen.queryByText('LIVE')).toBeNull();
    act(() => playback(false));
    await waitFor(() => expect(video.getAttribute('src')).toBe('https://example.com/live.m3u8'));
    expect(screen.queryByRole('status', { name: 'Live paused' })).toBeNull();
    expect(screen.getByText('LIVE').querySelector('[data-live-dot]')).toBeVisible();
  });
  it('swaps to the ended state the moment the room says the broadcast is over', async () => {
    mount('stream-a');
    await waitFor(() => expect(presence.playback).toHaveBeenCalled());
    const ended = presence.playback.mock.calls[0][2]!;
    act(() => ended());
    expect(screen.getByText('Poster')).toBeVisible();
    expect(screen.queryByText('LIVE')).toBeNull();
    expect(document.querySelector('video')).toBeNull();
  });
  it('joins on actual playback and leaves when paused or scrolled out of view', async () => {
    const video = mount('stream-a');
    expect(presence.join).not.toHaveBeenCalled();
    fireEvent.playing(video);
    await waitFor(() => expect(presence.join).toHaveBeenCalledWith('stream-a', expect.any(Function), false));
    fireEvent.pause(video);
    expect(presence.leave).toHaveBeenCalledTimes(1);
    fireEvent.playing(video);
    await waitFor(() => expect(presence.join).toHaveBeenCalledTimes(2));
    act(() => visibility([{ isIntersecting: false, intersectionRatio: 0 } as IntersectionObserverEntry], {} as IntersectionObserver));
    expect(presence.leave).toHaveBeenCalledTimes(2);
  });

  it('subscribes the host to reactions without adding them to the audience', async () => {
    const video = mount('stream-a', true);
    fireEvent.playing(video);
    await waitFor(() => expect(presence.observe).toHaveBeenCalledWith('stream-a', expect.any(Function)));
    expect(presence.join).not.toHaveBeenCalled();
  });
  it('stays visible through play intent until frames play, and returns while buffering', () => {
    const video = mount();
    expect(screen.getByRole('status')).toBeVisible();
    fireEvent.play(video);
    expect(screen.getByRole('status')).toBeVisible();
    fireEvent.playing(video);
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.waiting(video);
    expect(screen.getByRole('status')).toBeVisible();
    fireEvent.pause(video);
    expect(screen.getByText('Live paused')).toBeVisible();
  });

  it('clears feedback when autoplay is refused', async () => {
    vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValue(new DOMException('Blocked', 'NotAllowedError'));
    mount();
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
  });

  it('does not animate offscreen previews', () => {
    mount();
    act(() => visibility([{ isIntersecting: false, intersectionRatio: 0 } as IntersectionObserverEntry], {} as IntersectionObserver));
    expect(screen.queryByRole('status')).toBeNull();
  });
});
