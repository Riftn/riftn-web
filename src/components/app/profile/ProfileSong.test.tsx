import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';
import { ProfileSong } from './ProfileSong';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/lib/audio-post-playback', () => ({
  getAudioPostPlaybackState: () => ({ isPlaying: false }),
  useAudioPostPlayback: () => ({ isPlaying: false }),
  pauseAudioPost: vi.fn(),
}));

const customs = { profileSong: JSON.stringify({ u: 'https://example.org/song.mp3', t: 'Song', p: 1 }) };
const page = (active: boolean) => (
  <CachedPageActiveContext.Provider value={active}>
    <ProfileSong customs={customs} />
  </CachedPageActiveContext.Provider>
);

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('pauses a manually started song on return to the feed, even with play pending', () => {
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => new Promise<void>(() => {}));
  const { container, rerender } = render(page(true));
  const pause = vi.spyOn(container.querySelector('audio')!, 'pause').mockImplementation(() => {});
  fireEvent.click(container.querySelector('button')!);
  expect(play).toHaveBeenCalledOnce();
  pause.mockClear();
  rerender(page(false));
  expect(pause).toHaveBeenCalled();
  expect(container.querySelector('audio')).toBeNull();
});

it('cancels delayed autoplay when the profile is hidden', () => {
  vi.useFakeTimers();
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  const { rerender } = render(page(true));
  rerender(page(false));
  act(() => { vi.advanceTimersByTime(1000); });
  expect(play).not.toHaveBeenCalled();
});
