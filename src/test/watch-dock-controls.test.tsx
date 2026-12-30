// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { WatchDock } from '@/components/app/WatchDock';
import { adoptWatchAudio, dockVideoForRestore, dockWatch, getDock } from '@/lib/watch-dock';
import { claimHandoffVideo, releaseHandoffVideo } from '@/lib/video-handoff';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(), verify: vi.fn(), client: { getQueryCache: () => ({ subscribe: () => () => {} }) },
}));
vi.mock('react-router-dom', () => ({ useNavigate: () => mocks.navigate }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_key: string, label: string) => label }) }));
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => mocks.client }));
vi.mock('@/lib/api/dehub', () => ({ getNFTInfo: mocks.verify }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({}) }));
vi.mock('@/contexts/ThemeContext', () => ({ useAppTheme: () => ({ theme: 'immersive' }) }));
vi.mock('@/hooks/use-is-desktop', () => ({ useIsDesktopViewport: () => true }));
vi.mock('@/hooks/use-kids-mode', () => ({ useKidsModeLock: () => false }));
vi.mock('@/lib/hls-vod', () => ({ clearVideoSource: vi.fn() }));
vi.mock('@/lib/video-playback-manager', () => ({ videoPlaybackManager: {
  register: vi.fn(), unregister: vi.fn(), stop: vi.fn(), play: vi.fn(), playMuted: vi.fn(), claimAudio: vi.fn(),
} }));

afterEach(cleanup);

async function start(id: string, duration = 95) {
  render(<WatchDock />);
  const { el, token } = claimHandoffVideo(id, document.createElement('div'));
  Object.defineProperty(el, 'duration', { value: duration });
  el.play = vi.fn().mockResolvedValue(undefined);
  el.pause = vi.fn();
  await act(async () => {
    dockWatch({ id, path: '/app/post/' + id }, el, true);
    releaseHandoffVideo(id, token);
  });
  return el;
}

it('drives the pooled video and restores its route without seeking again', async () => {
  mocks.verify.mockResolvedValue({ tokenId: 7, visibility: 'public' });
  const video = await start('7');
  fireEvent.change(screen.getByLabelText('Seek'), { target: { value: '38' } });
  fireEvent.timeUpdate(video);
  expect(screen.getByText('0:38 / 1:35')).toBeTruthy();
  fireEvent.keyDown(screen.getByLabelText('Seek'), { key: 'ArrowRight' });
  expect(video.currentTime).toBe(43);
  fireEvent.keyDown(screen.getByLabelText('Seek'), { key: 'ArrowLeft' });
  fireEvent.change(screen.getByLabelText('Volume'), { target: { value: '0.3' } });
  expect(video.volume).toBeCloseTo(0.3);
  fireEvent.click(screen.getByText('Mute'));
  expect(video.muted).toBe(true);
  fireEvent.click(screen.getByText('Play'));
  expect(video.play).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByText('Restore'));
  expect(mocks.navigate).toHaveBeenCalledWith('/app/post/7');
  expect(video.currentTime).toBe(38);
  fireEvent.click(screen.getByText('Close'));
  expect(video.pause).toHaveBeenCalled();
  expect(getDock()).toBeNull();
});

it('stops playback when a public post becomes private', async () => {
  mocks.verify.mockResolvedValue({ tokenId: 8, visibility: 'direct' });
  const video = await start('8');
  expect(video.pause).toHaveBeenCalled();
  expect(getDock()).toBeNull();
});

it('restores zero volume, reports hours and displays discontinuous buffers', async () => {
  mocks.verify.mockResolvedValue({ tokenId: 9, visibility: 'public' });
  const video = await start('9', 7200);
  video.currentTime = 3661;
  await act(async () => {
    video.volume = 0;
    video.muted = false;
  });
  Object.defineProperty(video, 'buffered', { value: {
    length: 2, start: (i: number) => i * 3600, end: (i: number) => i * 3600 + 1800,
  } });
  fireEvent.progress(video);
  expect(screen.getByText('1:01:01 / 2:00:00')).toBeTruthy();
  const segments = document.querySelectorAll<HTMLElement>('[data-mini-timeline] i');
  expect(segments).toHaveLength(2);
  expect(segments[1].style.left).toBe('50%');
  expect(segments[1].style.width).toBe('25%');
  fireEvent.click(screen.getByRole('button', { name: 'Unmute' }));
  expect(video.volume).toBe(1);
  expect(video.muted).toBe(false);
});

it('owns Home and End on the seek range, including a fractional end time', async () => {
  mocks.verify.mockResolvedValue({ tokenId: 10, visibility: 'public' });
  const video = await start('10', 95.27);
  const seek = screen.getByLabelText('Seek');
  fireEvent.change(seek, { target: { value: '18' } });
  expect(fireEvent.keyDown(seek, { key: 'Home' })).toBe(false);
  expect(video.currentTime).toBe(0);
  expect(seek.getAttribute('aria-valuetext')).toBe('0:00 / 1:35');
  expect(fireEvent.keyDown(seek, { key: 'End' })).toBe(false);
  expect(video.currentTime).toBe(95.27);
  expect(fireEvent.keyDown(seek, { key: 'Tab' })).toBe(true);
});

it.each([
  { id: '11', paused: true, muted: true },
  { id: '12', paused: false, muted: false },
  { id: '13', paused: false, muted: true },
  { id: '14', paused: true, muted: false },
])('restores at 18s with paused=$paused and muted=$muted', async ({ id, paused, muted }) => {
  mocks.verify.mockResolvedValue({ tokenId: Number(id), visibility: 'public' });
  const video = await start(id);
  Object.defineProperty(video, 'paused', { value: paused });
  fireEvent.change(screen.getByLabelText('Seek'), { target: { value: '18' } });
  fireEvent.change(screen.getByLabelText('Volume'), { target: { value: '0.3' } });
  fireEvent.volumeChange(video);
  if (muted) fireEvent.click(screen.getByText('Mute'));
  fireEvent.click(screen.getByText('Restore'));
  expect(mocks.navigate).toHaveBeenLastCalledWith('/app/post/' + id);
  const slot = document.createElement('div');
  expect(dockVideoForRestore(id, slot)).toBeNull();
  slot.dataset.watchPage = '';
  expect(dockVideoForRestore('other', slot)).toBeNull();
  const restored = dockVideoForRestore(id, slot);
  expect(restored).toBe(video);
  let claim!: ReturnType<typeof claimHandoffVideo>;
  act(() => { claim = claimHandoffVideo(id, slot); });
  expect(getDock()).toBeNull();
  expect(claim.el).toBe(video);
  expect(adoptWatchAudio(claim.el, restored, true)).toEqual({ muted, level: 0.3 });
  expect(video.currentTime).toBe(18);
  expect(video.muted).toBe(muted);
  expect(video.volume).toBeCloseTo(0.3);
  expect(video.paused).toBe(paused);
  expect(video.dataset.userPaused === 'true').toBe(paused);
  expect(video.play).not.toHaveBeenCalled();
  expect(video.pause).not.toHaveBeenCalled();
  releaseHandoffVideo(id, claim.token);
});

it('still opens a silent feed preview with sound when requested', () => {
  const video = document.createElement('video');
  video.muted = true;
  expect(adoptWatchAudio(video, null, true)).toEqual({ muted: false, level: null });
  expect(video.muted).toBe(false);
});
