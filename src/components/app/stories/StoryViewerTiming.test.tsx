import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { useRefreshStoryShelf } from '@/hooks/use-story-shelf';
import { StoryViewer } from './StoryViewer';
import { markStoryViewed, addStoryComment, getStoryComments, type ShelfEntry } from '@/lib/api/dehub/stories';
import { markActivityViewed } from '@/lib/activity-viewed';
import { sendStoryReply } from './story-reply';

const { auth } = vi.hoisted(() => ({ auth: { isAuthenticated: false, walletAddress: 'viewer' } }));
vi.mock('@/contexts/AuthContext', async () => ({ useAuth: () => auth, AuthContext: (await import('react')).createContext(null) }));
vi.mock('@/lib/activity-viewed', async load => ({
  ...await load<typeof import('@/lib/activity-viewed')>(), markActivityViewed: vi.fn(),
}));
vi.mock('./story-reply', () => ({ sendStoryReply: vi.fn() }));
vi.mock('@/lib/api/dehub/stories', async (load) => ({
  ...await load<typeof import('@/lib/api/dehub/stories')>(),
  addStoryComment: vi.fn(),
  getStoryComments: vi.fn(),
  markStoryViewed: vi.fn().mockResolvedValue(undefined),
}));

afterEach(() => {
  auth.isAuthenticated = false;
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});
vi.mock('@/hooks/use-story-shelf', () => ({ useRefreshStoryShelf: vi.fn(() => vi.fn()) }));

function entry(address: string, ids: string[]): ShelfEntry {
  const createdAt = new Date(Date.now() - 3600000).toISOString();
  return {
    author: { address, username: address, displayName: address, avatarImageUrl: null },
    own: false, following: false, seen: false, latestAt: createdAt,
    items: ids.map(id => ({
      id, address, type: 'video', mediaUrl: '/video.mp4', mentions: [], createdAt,
      posterUrl: null, overlayUrl: null, width: null, height: null, durationMs: 10000,
      muted: true, caption: null, song: null, allowReplies: true, viewed: false, liked: false,
      audience: 'everyone', status: 'ready', expiresAt: new Date(Date.now() + 3600000).toISOString(),
    })),
  };
}

it.each([false, true])('cancels a horizontal preview without counting it (before layout=%s)', beforeLayout => {
  auth.isAuthenticated = true;
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  const client = new QueryClient();
  const view = render(<MemoryRouter><QueryClientProvider client={client}>
    <StoryViewer entries={[entry('first', ['one', 'two']), entry('second', ['three'])]}
      startAuthor={0} startItem={1} onClose={vi.fn()} />
  </QueryClientProvider></MemoryRouter>);
  const dialog = view.getByRole('dialog');
  const page = dialog.querySelector<HTMLElement>('[data-sv-page]')!;
  const animation = { cancel: vi.fn(), onfinish: null as (() => void) | null };
  const animate = vi.fn(() => animation);
  Object.defineProperties(page, { animate: { value: animate }, clientWidth: { value: 400 },
    getBoundingClientRect: { value: () => ({ width: 400, height: 800 }) } });
  const pointer = (type: string, x: number) => {
    const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: 200 });
    Object.defineProperty(event, 'isPrimary', { value: true });
    fireEvent(dialog, event);
  };
  pointer('pointerdown', 200);
  if (beforeLayout) {
    act(() => {
      pointer('pointermove', 180);
      pointer('pointercancel', 180);
    });
    expect(animate).not.toHaveBeenCalled();
  } else {
    pointer('pointermove', 180);
    expect(page.style.translate).toBe('380px 0');
    fireEvent.loadedData(page.querySelector('video')!);
    pointer('pointercancel', 180);
    act(() => animation.onfinish!());
  }
  expect(dialog.getAttribute('aria-label')).toBe('first');
  fireEvent.loadedData(page.querySelector('video')!);
  expect(markStoryViewed).toHaveBeenCalledWith('two');
  expect(markStoryViewed).not.toHaveBeenCalledWith('three');
  expect(markActivityViewed).not.toHaveBeenCalledWith(['story:three']);
  view.unmount();
  play.mockRestore();
  pause.mockRestore();
  client.clear();
});

it.each([false, true])('animates only changes of author (reduced=%s)', reduced => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduced && query.includes('prefers-reduced-motion') }));
  const client = new QueryClient();
  const view = render(<MemoryRouter><QueryClientProvider client={client}>
    <StoryViewer entries={[entry('first', ['one', 'two']), entry('second', ['three'])]}
      startAuthor={0} startItem={0} onClose={vi.fn()} />
  </QueryClientProvider></MemoryRouter>);
  const snapshot = vi.spyOn(document.querySelector('[data-sv-page]')!, 'cloneNode');
  const cancel = vi.fn();
  const animate = vi.fn(() => ({ cancel }));
  Object.defineProperty(document.querySelector('[data-sv-page]')!, 'animate', { value: animate });
  fireEvent.keyDown(document.body, { key: 'ArrowRight' });
  expect(animate).not.toHaveBeenCalled();
  fireEvent.keyDown(document.body, { key: 'ArrowRight' });
  expect(view.getByRole('dialog').getAttribute('aria-label')).toBe('second');
  fireEvent.keyDown(document.body, { key: 'ArrowLeft' });
  expect(view.getByRole('dialog').getAttribute('aria-label')).toBe('first');
  expect(snapshot).toHaveBeenCalledTimes(reduced ? 0 : 2);
  expect(animate).toHaveBeenCalledTimes(reduced ? 0 : 2);
  expect(cancel).toHaveBeenCalledTimes(reduced ? 0 : 1);
  view.unmount();
  client.clear();
});

it('tracks existing Moments per author when advancing, rewinding and switching creators', () => {
  const client = new QueryClient();
  const view = render(<MemoryRouter><QueryClientProvider client={client}>
    <StoryViewer entries={[entry('first', ['one', 'two', 'three']), entry('second', ['four'])]}
      startAuthor={0} startItem={1} onClose={vi.fn()} />
  </QueryClientProvider></MemoryRouter>);
  const tracks = () => [...document.querySelectorAll<HTMLElement>('[data-sv-timing] > span')]
    .map(track => track.dataset.played === 'true' ? 'complete' : track.querySelector('i')?.style.transform ?? 'pending');
  expect(tracks()).toEqual(['complete', 'scaleX(0)', 'pending']);
  const video = document.querySelector('video')!;
  Object.defineProperty(video, 'duration', { value: 10 });
  video.currentTime = 4;
  fireEvent.timeUpdate(video);
  expect(tracks()).toEqual(['complete', 'scaleX(0.4)', 'pending']);
  fireEvent.keyDown(document.body, { key: 'ArrowLeft' });
  expect(tracks()).toEqual(['scaleX(0)', 'pending', 'pending']);
  for (let i = 0; i < 3; i++) fireEvent.keyDown(document.body, { key: 'ArrowRight' });
  expect(tracks()).toEqual(['scaleX(0)']);
  view.unmount();
  client.clear();
});


it.each([false, true])('keeps private replies and comments separate (docked=%s)', async (docked) => {
  auth.isAuthenticated = true;
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: docked && query.includes('min-width'), addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.mocked(sendStoryReply).mockResolvedValue('sent');
  vi.mocked(getStoryComments).mockResolvedValue({ comments: [], commentCount: 0, allowComments: true, next: null });
  vi.mocked(addStoryComment).mockResolvedValue({
    id: 'comment', text: 'Public', createdAt: new Date().toISOString(),
    author: entry('viewer', ['mine']).author,
    canDelete: true, isCreator: false,
  });
  const client = new QueryClient();
  const author = entry('author', ['moment']);
  author.items[0].commentCount = 3;
  const view = render(<MemoryRouter><QueryClientProvider client={client}>
    <StoryViewer entries={[author]} startAuthor={0} startItem={0} onClose={vi.fn()} />
  </QueryClientProvider></MemoryRouter>);

  expect(getStoryComments).not.toHaveBeenCalled();
  expect(view.queryByPlaceholderText(/^Add a comment/)).toBeNull();
  const message = view.getByPlaceholderText('Reply');
  fireEvent.change(message, { target: { value: 'Private' } });
  fireEvent.keyDown(message, { key: 'Enter' });
  await waitFor(() => expect(message).toHaveValue(''));
  expect(sendStoryReply).toHaveBeenCalledTimes(1);
  expect(sendStoryReply).toHaveBeenCalledWith(expect.objectContaining({ id: 'moment' }), 'Private', expect.any(String));
  expect(addStoryComment).not.toHaveBeenCalled();

  fireEvent.click(view.getByRole('button', { name: 'Comments' }));
  const comment = await view.findByPlaceholderText(/^Add a comment/);
  expect(comment.closest('[data-sv-page] [data-inline-comments]')).toBeTruthy();
  fireEvent.change(comment, { target: { value: 'Public' } });
  fireEvent.keyDown(comment, { key: 'Enter' });
  await waitFor(() => expect(addStoryComment).toHaveBeenCalledWith('moment', 'Public', undefined));
  expect(sendStoryReply).toHaveBeenCalledTimes(1);
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(view.queryByPlaceholderText(/^Add a comment/)).toBeNull();
  expect(view.getByRole('button', { name: 'Comments' })).toHaveFocus();
  view.unmount();
  client.clear();
});

it('updates the accessible progress control without rendering the viewer again', () => {
  const client = new QueryClient();
  const view = render(<MemoryRouter><QueryClientProvider client={client}>
    <StoryViewer entries={[entry('first', ['one'])]} startAuthor={0} startItem={0} onClose={vi.fn()} />
  </QueryClientProvider></MemoryRouter>);
  const video = document.querySelector('video')!;
  Object.defineProperty(video, 'duration', { value: 20 });
  vi.mocked(useRefreshStoryShelf).mockClear();
  for (const seconds of [2, 4, 6]) {
    video.currentTime = seconds;
    fireEvent.timeUpdate(video);
    expect(view.getByRole('slider')).toHaveAttribute('aria-valuetext', `${seconds * 5}%`);
  }
  expect(useRefreshStoryShelf).not.toHaveBeenCalled();
  view.unmount();
  client.clear();
});

it('uses native landscape dimensions and seeks within or between Moments', () => {
  const client = new QueryClient();
  const author = entry('first', ['one', 'two']);
  Object.assign(author.items[0], { width: 720, height: 1280 });
  const view = render(<MemoryRouter><QueryClientProvider client={client}>
    <StoryViewer entries={[author]} startAuthor={0} startItem={0} onClose={vi.fn()} />
  </QueryClientProvider></MemoryRouter>);
  const video = document.querySelector('video')!;
  Object.defineProperties(video, {
    duration: { value: 20 }, videoWidth: { value: 1920 }, videoHeight: { value: 1080 },
  });
  fireEvent.loadedMetadata(video);
  expect(video.style.objectFit).toBe('contain');
  expect(video.style.objectPosition).toBe('center');
  const slider = document.querySelector('[data-sv-timing] input')!;
  fireEvent.change(slider, { target: { value: '750' } });
  expect(video.currentTime).toBe(15);
  fireEvent.change(slider, { target: { value: '250' } });
  expect(video.currentTime).toBe(5);
  const first = document.querySelector('[data-sv-timing] > span')!;
  fireEvent.click(document.querySelector('[data-sv-timing] button')!);
  expect(first.getAttribute('data-played')).toBe('true');
  fireEvent.click(first.querySelector('button')!);
  expect(first.querySelector('input')).toBeTruthy();
  view.unmount();
  client.clear();
});

it('lets the post opened over it play, and takes playback back on return', () => {
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  const paused = vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockReturnValue(false);
  const live = document.body.appendChild(document.createElement('video'));
  const client = new QueryClient();
  const entries = [entry('first', ['one'])];
  const ui = (covered: boolean) => <MemoryRouter><QueryClientProvider client={client}>
    <StoryViewer entries={entries} startAuthor={0} startItem={0} covered={covered} onClose={vi.fn()} />
  </QueryClientProvider></MemoryRouter>;
  const stopped = () => {
    pause.mockClear();
    live.dispatchEvent(new Event('play'));
    return pause.mock.contexts.includes(live);
  };
  const view = render(ui(false));
  expect(stopped()).toBe(true);
  view.rerender(ui(true));
  expect(stopped()).toBe(false);
  view.rerender(ui(false));
  expect(stopped()).toBe(true);
  view.unmount();
  expect(stopped()).toBe(false);
  client.clear();
  live.remove();
  pause.mockRestore();
  paused.mockRestore();
});
