import { act, cleanup, render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ActivityPage } from './ActivityPage';
import type { ActivityPlay } from './activity-play';

const author = { address: '0x1', username: 'botflix', displayName: 'Botflix TV', avatarImageUrl: null } as never;
const page = (type: 'tv' | 'replay') => ({ kind: type, title: 'Botflix TV', detail: null, show: { type, url: 'https://tv.example/live.m3u8' } }) as unknown as ActivityPlay;
const play = vi.fn(async () => undefined as void);
const pause = vi.fn();

beforeEach(() => {
  play.mockReset().mockResolvedValue(undefined);
  pause.mockReset();
  const video = HTMLMediaElement.prototype;
  vi.spyOn(video, 'canPlayType').mockReturnValue('maybe');
  vi.spyOn(video, 'play').mockImplementation(play);
  vi.spyOn(video, 'pause').mockImplementation(pause);
  vi.spyOn(video, 'load').mockImplementation(() => undefined);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function open(type: 'tv' | 'replay') {
  const refused = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
  const ui = (covered: boolean) => (
    <MemoryRouter><QueryClientProvider client={client}>
      <ActivityPage play={page(type)} cover={null} author={author} muted={false} covered={covered} onReady={() => undefined} onSoundRefused={refused} />
    </QueryClientProvider></MemoryRouter>
  );
  const view = render(ui(false));
  const video = view.container.querySelector('video')!;
  return { video, refused, cover: async (covered: boolean) => { await act(async () => { view.rerender(ui(covered)); }); } };
}

it('lets go of the channel under the TV page, and Back opens it again with its sound', async () => {
  const { video, cover, refused } = open('tv');
  expect(video.getAttribute('src')).toContain('live.m3u8');
  await cover(true);
  expect(pause).toHaveBeenCalled();
  expect(video.hasAttribute('src')).toBe(false);
  play.mockClear();
  await cover(false);
  expect(video.getAttribute('src')).toContain('live.m3u8');
  expect(play).toHaveBeenCalled();
  expect(video.muted).toBe(false);
  expect(refused).not.toHaveBeenCalled();
});

it('pauses a replay under a page and keeps its place', async () => {
  const { video, cover } = open('replay');
  await cover(true);
  expect(pause).toHaveBeenCalledTimes(1);
  expect(video.getAttribute('src')).toContain('live.m3u8');
  play.mockClear();
  await cover(false);
  expect(play).toHaveBeenCalledTimes(1);
});

it('plays on without sound, and says so, only when the browser refuses it', async () => {
  const { video, cover, refused } = open('tv');
  await cover(true);
  play.mockRejectedValueOnce(new DOMException('no', 'NotAllowedError'));
  await cover(false);
  expect(refused).toHaveBeenCalledTimes(1);
  expect(video.muted).toBe(true);
});
