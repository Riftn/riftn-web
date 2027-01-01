import { act, cleanup, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { TVChannel } from '@/lib/api/live-tv';
import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';
import { useTvPlayer } from '@/components/app/tv/use-tv-player';
import { tvSound } from '@/lib/tv-sound';
import { videoPlaybackManager } from '@/lib/video-playback-manager';
import { visualActivity } from '@/lib/visual-activity';

vi.mock('@/lib/analytics', () => ({ trackEvent: vi.fn() }));
vi.mock('@/lib/api/live-tv', () => ({ reportBrokenChannel: vi.fn() }));

const channel = { id: 'c1', name: 'One', country: 'UK', streamUrl: 'https://tv.example/live.m3u8' } as TVChannel;
let paused = true;
let loads = 0;
let hidden = false;

function Tv({ on = true }: { on?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const { status } = useTvPlayer(ref, channel, on);
  return <><video ref={ref} /><i>{status}</i></>;
}

beforeEach(() => {
  vi.useFakeTimers();
  paused = true; loads = 0; hidden = false;
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => (hidden ? 'hidden' : 'visible'));
  const video = HTMLMediaElement.prototype;
  vi.spyOn(video, 'canPlayType').mockReturnValue('maybe');
  vi.spyOn(video, 'paused', 'get').mockImplementation(() => paused);
  vi.spyOn(video, 'play').mockImplementation(async () => { paused = false; });
  vi.spyOn(video, 'pause').mockImplementation(() => { paused = true; });
  vi.spyOn(video, 'load').mockImplementation(() => {});
  vi.spyOn(video, 'src', 'set').mockImplementation(() => { loads++; });
});
afterEach(() => {
  cleanup();
  visualActivity.setCall(false, false);
  visualActivity.setFocused(true);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const start = () => {
  const ui = render(<Tv />);
  const video = ui.container.querySelector('video')!;
  let time = 100;
  Object.defineProperty(video, 'currentTime', { configurable: true, get: () => time, set: (v: number) => { time = v; } });
  act(() => { video.dispatchEvent(new Event('playing')); });
  return { ...ui, video, advance: (s: number) => { time += s; }, at: () => time };
};
const tab = (away: boolean) => act(() => { hidden = away; document.dispatchEvent(new Event('visibilitychange')); });

it('keeps playing when the tab is left or the window loses focus', () => {
  start();
  act(() => { visualActivity.setFocused(false); videoPlaybackManager.pauseAll('activity'); });
  expect(paused).toBe(false);
});

it('plays again, on live, when the browser stopped it in the background', () => {
  const { video, at } = start();
  tab(true);
  paused = true;
  Object.defineProperty(video, 'seekable', { configurable: true, value: { length: 1, end: () => 400 } });
  tab(false);
  expect(paused).toBe(false);
  expect(at()).toBe(397);
});

it('opens the stream again when it fell behind and the live edge is unknown', () => {
  start();
  tab(true);
  paused = true;
  act(() => { vi.advanceTimersByTime(20_000); });
  tab(false);
  expect(loads).toBe(2);
  expect(paused).toBe(false);
});

it('opens the stream again when the picture stays stuck after coming back', () => {
  const { advance } = start();
  tab(true); tab(false);
  advance(3);
  act(() => { vi.advanceTimersByTime(5000); });
  expect(loads).toBe(1);
  tab(true); tab(false);
  act(() => { vi.advanceTimersByTime(5000); });
  expect(loads).toBe(2);
});

it('opens a channel that died in the background again instead of showing an error', () => {
  const { video, container } = start();
  tab(true);
  act(() => { video.dispatchEvent(new Event('error')); });
  expect(container.textContent).toBe('loading');
  tab(false);
  act(() => { vi.advanceTimersByTime(600); });
  expect(container.textContent).toBe('loading');
  expect(loads).toBe(2);
});

it('opens the channel again when its stream ends or freezes while watched', () => {
  const { video } = start();
  act(() => { video.dispatchEvent(new Event('ended')); vi.advanceTimersByTime(600); });
  expect(loads).toBe(2);
  act(() => { video.dispatchEvent(new Event('playing')); video.dispatchEvent(new Event('waiting')); vi.advanceTimersByTime(16_000); });
  expect(loads).toBe(3);
});

it('shows the error screen for a channel that keeps dying', () => {
  const { video, container } = start();
  const die = () => act(() => { video.dispatchEvent(new Event('error')); });
  for (let i = 0; i < 3; i++) { die(); act(() => { vi.advanceTimersByTime(8000); }); }
  expect(container.textContent).toBe('loading');
  die();
  expect(container.textContent).toBe('error');
});

it('stops for a call and comes back by itself after it', () => {
  start();
  act(() => { visualActivity.setCall(true, true); videoPlaybackManager.pauseAll('activity'); });
  expect(paused).toBe(true);
  act(() => { visualActivity.setCall(false, false); vi.advanceTimersByTime(250); });
  expect(paused).toBe(false);
});

it('stays quiet behind another Riftn page and is live again when the viewer returns', () => {
  const page = (shown: boolean) => <CachedPageActiveContext.Provider value={shown}><Tv /></CachedPageActiveContext.Provider>;
  const { container, rerender } = render(page(true));
  act(() => { container.querySelector('video')!.dispatchEvent(new Event('playing')); });
  rerender(page(false));
  paused = true;
  act(() => { visualActivity.setFocused(false); visualActivity.setFocused(true); vi.advanceTimersByTime(20_000); });
  tab(true); tab(false);
  expect(paused).toBe(true);
  rerender(page(true));
  expect(paused).toBe(false);
  expect(loads).toBe(2);
});

it('opens with the sound the preview it was opened from had', () => {
  tvSound.off = false;
  expect(start().video.muted).toBe(false);
  cleanup();
  tvSound.off = true;
  expect(start().video.muted).toBe(true);
});
