import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { visualActivity } from '@/lib/visual-activity';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef, useState } from 'react';
import { LiveFeedPreview } from '@/components/app/cards/LiveFeedPreview';
import type { PreviewAudienceHandoff } from '@/components/app/live/live-audience-profile';
import { closeLiveMini, getLiveMini } from '@/lib/live-mini';

vi.mock('react-router-dom', () => ({ useLocation: () => ({ pathname: '/app' }) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true, walletAddress: 'viewer' }) }));
vi.mock('@/hooks/use-video-fullscreen', () => ({
  useVideoFullscreen: () => ({ isFullscreen: false, toggleFullscreen: vi.fn() }),
}));

beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', class {
    observe() {}
    disconnect() {}
  });
});
afterEach(() => { closeLiveMini(); cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const urls = ['https://live.dehub.io/example/index.m3u8'];

describe('live feed controls', () => {
  it('keeps hearts and their values inside the reacting preview alongside other lives', () => {
    const { container } = render(<>
      <LiveFeedPreview urls={urls} />
      <button data-live-like />
      <LiveFeedPreview urls={urls} selfReaction={{ type: 'HEART', weight: 14, nonce: 1 }} />
    </>);
    const [first, second] = container.querySelectorAll('video');
    const layer = second.parentElement!.querySelector('[data-live-reaction-layer]')!;
    expect(layer.classList.contains('overflow-hidden')).toBe(true);
    expect(layer.classList.contains('pointer-events-none')).toBe(true);
    expect(layer.querySelector('[data-live-reaction="HEART"]')).not.toBeNull();
    expect(layer.querySelector('[data-live-reaction-value]')?.textContent).toBe('+14');
    expect(first.parentElement!.querySelector('[data-live-reaction]')).toBeNull();
    expect(document.querySelectorAll('[data-live-reaction][data-own]')).toHaveLength(1);
    expect(layer.querySelector('[data-own]')).not.toBeNull();
  });

  it('hands off a playing preview when opening a profile and leaves a paused preview alone', async () => {
    const handoff = createRef<PreviewAudienceHandoff>();
    const live = { path: '/app/post/123', title: 'Live set', host: 'Host' };
    const { container } = render(<LiveFeedPreview urls={urls} streamId="stream-123" isOwner audienceHandoff={handoff} />);
    await handoff.current?.(live);
    expect(getLiveMini()).toBeNull();

    Object.defineProperty(container.querySelector('video'), 'paused', { configurable: true, value: false });
    await handoff.current?.(live);
    expect(getLiveMini()).toMatchObject({ ...live, streamId: 'stream-123', urls, mode: 'video' });
  });

  it('controls the actual live video and reflects playback events without a scrubber', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    const { container } = render(<LiveFeedPreview urls={urls} controlsVisible />);
    const video = container.querySelector('video')!;
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(play.mock.instances[0]).toBe(video);
    Object.defineProperty(video, 'paused', { configurable: true, value: false });
    fireEvent.playing(video);
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(pause.mock.instances[0]).toBe(video);
    fireEvent.pause(video);
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
    expect(screen.queryByRole('slider')).toBeNull();
    expect(video.controls).toBe(false);
  });

  it('has one sound control that changes the live element and disappears with the row', () => {
    function Card({ controlsVisible }: { controlsVisible: boolean }) {
      const [muted, setMuted] = useState(true);
      return <LiveFeedPreview urls={urls} controlsVisible={controlsVisible} muted={muted} onToggleMute={() => setMuted(value => !value)} />;
    }
    const { container, rerender } = render(<Card controlsVisible />);
    const video = container.querySelector('video')!;
    expect(video.muted).toBe(true);
    expect(screen.getAllByRole('button', { name: 'Unmute' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Unmute' }));
    expect(video.muted).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Mute' }));
    expect(video.muted).toBe(true);
    rerender(<Card controlsVisible={false} />);
    expect(screen.queryByRole('button', { name: 'Unmute' })).toBeNull();
  });
});

it('pauses an audible preview during a broadcast and rejects a late playing event', () => {
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  const { container } = render(<LiveFeedPreview urls={urls} muted={false} />);
  const video = container.querySelector('video')!;
  fireEvent.playing(video);
  expect(pause).not.toHaveBeenCalled();
  let release!: () => void;
  act(() => { release = visualActivity.holdLivePublisher(); });
  try {
    expect(pause.mock.instances).toContain(video);
    pause.mockClear();
    fireEvent.playing(video);
    expect(pause.mock.instances).toContain(video);
  } finally {
    act(() => release());
  }
  pause.mockClear();
  fireEvent.playing(video);
  expect(pause).not.toHaveBeenCalled();
});
