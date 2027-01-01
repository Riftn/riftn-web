import { useLayoutEffect } from 'react';
import { rowOwner, saveActivityRow } from '@/lib/activity-first-paint';
import { badgeImage } from '@/lib/staking-badges';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { expectedShelfSeat } from '@/lib/story-shelf-seat';
import { ImmersiveDesktopContext } from '@/lib/feed-view-mode';
import { StoryShelf } from './StoryShelf';
import { useStoriesStore } from '@/store/storiesStore';
import { markActivityViewed } from '@/lib/activity-viewed';
import { setActivityBarHidden, setActivityItemsHidden, setActivityView } from '@/lib/activity-shelf-preferences';

vi.mock('./useExtraActivity', () => ({ useExtraActivity: () => ({ rows: prefs.rows, tv: prefs.tv, openTv: vi.fn(), openSquare: actions.openSquare, loading: false }) }));
vi.mock('@/hooks/use-game-lobbies', async original => ({ ...await original<object>(), useGameLobbies: () => prefs.rooms, useGameLobbiesLoading: () => false }));
vi.mock('@/hooks/use-square-now', () => ({ useSquareCrowd: () => ({ square: prefs.square, loading: false }) }));
const prefs = vi.hoisted(() => ({ guest: false, storiesEnabled: true, fetching: false, hiddenBadge: false, extra: 0, rows: [] as unknown[], tv: null as unknown, square: null as unknown, rooms: [] as unknown[], ownStory: false, onAir: false }));
const actions = vi.hoisted(() => ({ openLive: vi.fn(), openSquare: vi.fn(), block: vi.fn() }));
vi.mock('@/hooks/use-block-author', () => ({ useBlockAuthor: () => ({ blockAuthor: actions.block }) }));
vi.mock('@/hooks/use-badge-balance', () => ({
  useBadgeBalance: (address: string) => ({
    displayName: address === 'host' ? 'Stage Host' : undefined,
    hideBadgeAndBalance: prefs.hiddenBadge,
  }),
  useBadgeVisual: () => ({ url: badgeImage('Dolphin'), name: 'Dolphin' }),
}));
vi.mock('@/hooks/use-stories-enabled', () => ({ useStoriesEnabled: () => prefs }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: !prefs.guest, walletAddress: prefs.guest ? null : 'owner' }) }));
vi.mock('@/hooks/use-home-post-filter', () => ({ useHomeMatureAllowed: () => false }));
let desktop = false;
vi.mock('@/hooks/use-is-desktop', () => ({ useIsDesktopViewport: () => desktop }));
vi.mock('@/hooks/use-kids-mode', () => ({ useKidsModeLock: () => false }));
vi.mock('@/hooks/use-global-drop-zone', () => ({ useGlobalDropZone: () => ({ openPostModal: vi.fn() }) }));
vi.mock('@/components/app/feeds/LiveNowBar', () => ({
  useLiveNowItems: () => ({ items: [{ wallet: 'host', id: '1', kind: 'stage', title: 'Live now' }, ...(prefs.onAir ? [{ wallet: 'Owner', id: '6b2a692a735fe7767824e663', tokenId: 7, kind: 'stream', title: 'My show', playbackUrls: ['x'] }] : [])], open: actions.openLive }),
  faceUrlOf: () => null,
}));
vi.mock('@/hooks/use-story-shelf', () => ({
  useStoryShelf: (hosts: string) => ({ isFetching: prefs.fetching, data: { askedHosts: hosts, liveHosts: ['host', 'minter', 'late', 'soon', 'owner'], shelf: [...(prefs.ownStory ? [{
    own: true, author: { address: 'owner', username: 'owner' }, latestAt: new Date().toISOString(),
    items: [{ id: 'mine', status: 'ready', type: 'photo', mediaUrl: '/mine.jpg' }],
  }] : []), {
    author: { address: 'reader', username: 'creator', displayName: 'River Song' }, latestAt: new Date().toISOString(), items: [
      { id: 'seen', status: 'ready', type: 'photo', mediaUrl: '/seen.jpg', viewed: true },
      { status: 'ready', type: 'video', mediaUrl: '/private.mp4', posterUrl: '/mature.jpg', isMature: true },
      { id: 'clip', status: 'ready', type: 'video', mediaUrl: '/clip.mp4', posterUrl: '/opening.jpg' },
    ],
  }, ...Array.from({ length: prefs.extra }, (_, i) => ({
    author: { address: 'friend' + i, username: 'friend' + i },
    items: [{ id: 'photo' + i, status: 'ready', type: 'photo', mediaUrl: '/photo.jpg' }],
  }))] } }),
}));

// The context menu is code-split; load it once so the first menu test does not
// race a cold import against findByRole's one-second wait on slow machines.
beforeAll(() => import('./ActivityShelfMenu'));

it('keeps empty seats over the first row of a visit, draws it in once, then leaves the plain tiles', async () => {
  vi.useFakeTimers();
  const timeline = Object.getOwnPropertyDescriptor(document, 'timeline');
  try {
    Object.defineProperty(document, 'timeline', { configurable: true, value: { currentTime: 1750 } });
    const first = render(<StoryShelf />);
    expect(first.container.querySelector<HTMLElement>('[data-story-shelf]')?.style.getPropertyValue('--st-phase')).toBe('250ms');
    const drawn = () => document.querySelectorAll('[data-story-tile][data-paint]');
    const seats = () => document.querySelectorAll('[data-activity] > [data-st-seat]');
    expect(seats().length).toBeGreaterThan(0);
    await act(async () => { await vi.advanceTimersByTimeAsync(1250); });
    expect(drawn().length).toBeGreaterThan(0);
    expect((drawn()[1] as HTMLElement).style.getPropertyValue('--st-i')).toBe('1');
    act(() => { vi.advanceTimersByTime(2000); });
    expect(drawn()).toHaveLength(0);
    expect(seats()).toHaveLength(0);
    first.unmount();
    // Coming back to Home shows it at once.
    render(<StoryShelf />).unmount();
    expect(drawn()).toHaveLength(0);
  } finally {
    if (timeline) Object.defineProperty(document, 'timeline', timeline);
    else Reflect.deleteProperty(document, 'timeline');
    vi.useRealTimers();
  }
});

it('keeps names and word tags up to six on phones, then faces only with Create kept', () => {
  prefs.storiesEnabled = true;
  prefs.extra = 4;
  try {
    const view = render(<StoryShelf />);
    const row = () => screen.getByRole('group', { name: 'Activity' });
    expect(row()).toHaveAttribute('data-up', '6');
    expect(row()).not.toHaveAttribute('data-avatars-only');
    expect(row().querySelectorAll('[data-st-line] [data-st-tag]')).toHaveLength(6);
    expect(row().querySelector('[data-st-face-tag]')).toBeNull();
    expect(row().querySelector('[data-kind="create"]')).toBeTruthy();
    // One more while someone looks: the row keeps its shape, the next one is faces.
    prefs.extra = 5;
    view.rerender(<StoryShelf />);
    expect(row()).toHaveAttribute('data-up', '7');
    expect(row()).not.toHaveAttribute('data-avatars-only');
    view.unmount();
    render(<StoryShelf />);
    expect(row()).toHaveAttribute('data-avatars-only');
    expect(row().querySelectorAll('[data-st-face-tag]')).toHaveLength(7);
    expect(row().querySelector('[data-kind="create"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: '@creator' })).toBeTruthy();
  } finally {
    prefs.extra = 0;
  }
});

it('names every tile when the row is faces only, never by wallet', () => {
  prefs.storiesEnabled = true;
  prefs.extra = 6;
  const row = { kind: 'scheduledStage', id: 's1', wallet: 'minter', at: new Date(Date.now() + 9e6).toISOString(), open: vi.fn() };
  prefs.rows = [{ ...row, name: 'Night Owl' }];
  try {
    const view = render(<StoryShelf />);
    const tiles = () => [...view.container.querySelectorAll('button[data-story-tile]')];
    expect(screen.getByRole('button', { name: 'Night Owl, Stage' })).toBeTruthy();
    expect(tiles().filter(tile => !tile.getAttribute('aria-label')?.trim())).toEqual([]);
    prefs.rows = [{ ...row, name: '0x06da979225262715ed57449d0573329a1e685140' }];
    view.rerender(<StoryShelf />);
    expect(screen.getByRole('button', { name: 'Someone, Stage' })).toBeTruthy();
  } finally {
    prefs.extra = 0;
    prefs.rows = [];
  }
});

it('keeps full pills up to twelve on desktop', () => {
  prefs.storiesEnabled = true;
  prefs.extra = 5;
  desktop = true;
  try {
    const view = render(<StoryShelf />);
    const row = () => screen.getByRole('group', { name: 'Activity' });
    expect(row()).not.toHaveAttribute('data-avatars-only');
    expect(row().querySelector('[data-kind="create"]')).not.toBeNull();
    view.unmount();
    prefs.extra = 11;
    render(<StoryShelf />);
    expect(row()).toHaveAttribute('data-avatars-only');
  } finally {
    prefs.extra = 0;
    desktop = false;
  }
});

it('keeps full pills up to 25 on Immersive desktop, and still six on phones', () => {
  const tree = (key: string) => <ImmersiveDesktopContext.Provider key={key} value={{ mode: 'list', select: vi.fn(), post: false }}><StoryShelf /></ImmersiveDesktopContext.Provider>;
  const busy = () => view.container.querySelector('[data-story-shelf]')?.hasAttribute('data-avatars-only');
  desktop = true;
  prefs.extra = 23;
  const view = render(tree('25'));
  try {
    expect(busy()).toBe(false);
    prefs.extra = 24;
    view.rerender(tree('26'));
    expect(busy()).toBe(true);
    desktop = false;
    prefs.extra = 5;
    view.rerender(tree('phone'));
    expect(busy()).toBe(true);
  } finally {
    desktop = false;
    prefs.extra = 0;
  }
});

it('keeps Moment media off the shelf, opens Moments on tap, and keeps lives when Stories are hidden', () => {
  prefs.storiesEnabled = true;
  const view = render(<StoryShelf />);
  const activity = screen.getByRole('group', { name: 'Activity' });
  expect(activity.querySelector('button[role="listitem"]')).toBeNull();
  const moment = screen.getByRole('button', { name: '@creator' });
  expect(moment.querySelector('[data-st-stack], img[src="/seen.jpg"], img[src="/opening.jpg"]')).toBeNull();
  expect(moment.querySelector('[data-st-name]')?.textContent).toBe('@creator');
  fireEvent.click(moment);
  expect(useStoriesStore.getState().viewer?.entries[1].items.map(item => item.id)).toEqual(['seen', 'clip']);
  useStoriesStore.setState({ viewer: null });
  prefs.storiesEnabled = false;
  view.rerender(<StoryShelf />);
  expect(screen.queryByRole('button', { name: '@creator' })).toBeNull();
  expect(view.container.querySelector('[data-kind="me"]')).toBeNull();
  expect(screen.getByRole('button', { name: 'Live now' })).toBeTruthy();
});

it('opens the stage context menu from the keyboard and joins the selected stage', async () => {
  prefs.storiesEnabled = true;
  render(<StoryShelf />);
  fireEvent.keyDown(screen.getByRole('button', { name: 'Live now' }), { key: 'F10', shiftKey: true });
  expect(await screen.findByRole('menuitem', { name: 'Hide live' })).toBeTruthy();
  expect(screen.queryByRole('menuitem', { name: 'Hide story' })).toBeNull();
  fireEvent.click(screen.getByRole('menuitem', { name: 'Join' }));
  expect(actions.openLive).toHaveBeenCalledWith(expect.objectContaining({ id: '1', kind: 'stage' }));
});

it('hides a story without hiding live activity and can restore the full bar', async () => {
  prefs.storiesEnabled = true;
  const view = render(<StoryShelf />);
  try {
    fireEvent.contextMenu(screen.getByRole('button', { name: '@creator' }));
    expect(await screen.findByRole('menuitem', { name: 'Watch' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Hide or mute' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Block Creator' })).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Hide story' }));
    expect(screen.queryByRole('button', { name: '@creator' })).toBeNull();
    const live = screen.getByRole('button', { name: 'Live now' });
    fireEvent.contextMenu(live);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Hide activity bar' }));
    expect(screen.queryByRole('button', { name: 'Live now' })).toBeNull();
    expect(view.container.querySelector('[data-create-ask]')).toBeTruthy();
    expect(expectedShelfSeat()).toBe('ask');
    expect(view.container.querySelector('[data-story-shelf]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Show activity bar' })).toBeNull();
    act(() => setActivityBarHidden(false));
    expect(screen.getByRole('button', { name: 'Live now' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '@creator' })).toBeNull();
  } finally {
    view.unmount();
    setActivityBarHidden(false);
    setActivityItemsHidden(['story:seen', 'story:clip'], false);
  }
});

it('shows Moment handles and live display names with visible badges', () => {
  prefs.storiesEnabled = true;
  prefs.hiddenBadge = false;
  const view = render(<StoryShelf />);
  for (const name of ['@creator', 'Stage Host']) {
    const caption = screen.getByText(name).parentElement;
    expect(caption?.querySelector('img')).toHaveAttribute('alt', 'Dolphin');
  }
  expect(screen.queryByText('River Song')).toBeNull();
  prefs.hiddenBadge = true;
  view.rerender(<StoryShelf />);
  expect(screen.queryByAltText('Dolphin')).toBeNull();
});

it('offers the look the row does not have, and keeps the choice however busy it gets', async () => {
  const busy = () => screen.getByRole('group', { name: 'Activity' }).hasAttribute('data-avatars-only');
  const pick = async (name: string) => {
    fireEvent.contextMenu(screen.getByRole('group', { name: 'Activity' }));
    fireEvent.click(await screen.findByRole('menuitem', { name }));
  };
  try {
    const view = render(<StoryShelf />);
    expect(busy()).toBe(false);
    await pick('Compact activity bar');
    expect(busy()).toBe(true);
    await pick('Expand activity info');
    expect(busy()).toBe(false);
    prefs.extra = 20;
    view.rerender(<StoryShelf />);
    expect(busy()).toBe(false);
  } finally {
    prefs.extra = 0;
    act(() => setActivityView('auto'));
  }
});

it('hides the word tags from the menu while the row is faces only, and keeps the rings', async () => {
  act(() => setActivityView('faces'));
  try {
    render(<StoryShelf />);
    const row = () => screen.getByRole('group', { name: 'Activity' });
    const tags = () => row().querySelectorAll('[data-st-face-tag]').length;
    const faces = row().querySelectorAll('[data-activity] [data-st-avatar]').length;
    expect(tags()).toBe(faces);
    fireEvent.contextMenu(row());
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Hide tags' }));
    expect(tags()).toBe(0);
    expect(row()).toHaveAttribute('data-tags-hidden');
    expect(row().querySelectorAll('[data-activity] [data-st-avatar]')).toHaveLength(faces);
    fireEvent.contextMenu(row());
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Show tags' }));
    expect(tags()).toBe(faces);
    // Full pills say the kind in words, so there is nothing to hide there.
    act(() => setActivityView('full'));
    fireEvent.contextMenu(row());
    await screen.findByRole('menuitem', { name: 'Compact activity bar' });
    expect(screen.queryByRole('menuitem', { name: 'Hide tags' })).toBeNull();
  } finally {
    act(() => setActivityView('auto'));
  }
});

it('commits cold phone seats before the lists and restores saved activity immediately', () => {
  const firstPaint: boolean[] = [];
  function Visit() {
    useLayoutEffect(() => {
      firstPaint.push(!!document.querySelector('[data-story-shelf][aria-busy="true"]'));
    }, []);
    return <StoryShelf />;
  }
  prefs.guest = true;
  vi.stubGlobal('IntersectionObserver', class {});
  document.documentElement.dataset.phoneWelcome = 'on';
  localStorage.removeItem('riftn.activityRow');
  localStorage.removeItem('dehub.shelfShown');
  try {
    const cold = render(<Visit />);
    expect(firstPaint).toEqual([true]);
    expect(cold.container.querySelector('[data-activity]')).toBeTruthy();
    cold.unmount();
    saveActivityRow(rowOwner(null, false), { live: [], rooms: [], extras: [], tv: null, storiesEnabled: true });
    render(<Visit />);
    expect(firstPaint).toEqual([true, false]);
  } finally {
    prefs.guest = false;
    delete document.documentElement.dataset.phoneWelcome;
    localStorage.removeItem('riftn.activityRow');
    localStorage.removeItem('dehub.shelfShown');
    vi.unstubAllGlobals();
  }
});

it('draws the row once, when every list is in, then keeps it up while they refresh', () => {
  localStorage.removeItem('riftn.activityRow');
  prefs.fetching = true;
  try {
    const view = render(<StoryShelf />);
    const tiles = () => view.container.querySelectorAll('[data-activity]').length;
    expect(view.container.querySelectorAll('[data-st-loading]').length).toBeGreaterThan(0);
    expect(tiles()).toBe(0);
    prefs.fetching = false;
    view.rerender(<StoryShelf />);
    expect(view.container.querySelectorAll('[data-st-loading]')).toHaveLength(0);
    expect(tiles()).toBe(2);
    prefs.fetching = true;
    view.rerender(<StoryShelf />);
    expect(tiles()).toBe(2);
  } finally {
    prefs.fetching = false;
  }
});

it('puts what is on air first, then the rest closest to now', () => {
  const row = (id: string, kind: string, minutes: number) => ({
    id, kind, wallet: id, name: id, at: new Date(Date.now() + minutes * 60_000).toISOString(), open: vi.fn(),
  });
  prefs.rows = [row('late', 'replay', -600), row('soon', 'scheduledStage', 30)];
  try {
    const { container } = render(<StoryShelf />);
    expect([...container.querySelectorAll('[data-story-tile] [data-st-tag]')].map(tag => tag.textContent)).toEqual(['Stage', 'Story', 'Stage', 'Replay']);
  } finally {
    prefs.rows = [];
  }
});

it('shows your own live as your tile, with your Moments behind it', () => {
  prefs.ownStory = true;
  try {
    const view = render(<StoryShelf />);
    expect(view.container.querySelector('[data-kind="me"]')).not.toBeNull();
    prefs.onAir = true;
    view.rerender(<StoryShelf key="live" />);
    expect(view.container.querySelector('[data-kind="me"]')).toBeNull();
    const tags = [...view.container.querySelectorAll('[data-story-tile] [data-st-tag]')].map(tag => tag.textContent);
    expect(tags).toEqual(['Live', 'Stage', 'Story']);
    const openViewer = vi.fn();
    const before = useStoriesStore.getState().openViewer;
    useStoriesStore.setState({ openViewer });
    view.rerender(<StoryShelf key="open" />);
    fireEvent.click(view.container.querySelectorAll('[data-story-tile][data-kind="live"]')[0]);
    useStoriesStore.setState({ openViewer: before });
    const [playlist, index] = openViewer.mock.calls[0];
    expect(playlist[index].author.address).toBe('owner');
    expect(playlist[index].items[0].activity).toMatchObject({ heart: '7', live: { tokenId: 7 } });
    expect(playlist[index].items[1].id).toBe('mine');
  } finally {
    prefs.ownStory = false;
    prefs.onAir = false;
  }
});

it('puts live TV after everything else and before the replays, with who is watching', () => {
  const at = new Date(Date.now() - 60_000).toISOString();
  prefs.rows = [
    { id: 'r1', kind: 'replay', wallet: 'late', name: 'Rae', at, open: vi.fn() },
    { id: 'm1', kind: 'mint', wallet: 'minter', name: 'Otto', at: new Date(Date.now() - 36e5).toISOString(), open: vi.fn() },
  ];
  prefs.tv = { id: 'ch-1', name: 'Botflix TV', streamUrl: 'https://x/tv.m3u8', watching: 1200 };
  try {
    const view = render(<StoryShelf />);
    const kinds = () => [...view.container.querySelectorAll('[data-activity]')].map(tile => tile.getAttribute('data-activity'));
    expect(kinds().slice(-3)).toEqual(['mint', 'tv', 'replay']);
    const tile = () => view.container.querySelector('[data-activity="tv"]');
    expect(tile()).toHaveTextContent('Botflix TV');
    expect(tile()).toHaveTextContent('1.2K watching');
    // Always on, so watching it never takes its ring away.
    act(() => markActivityViewed(['tv:ch-1']));
    expect(tile()).toHaveAttribute('data-seen', 'false');
    prefs.tv = { id: 'ch-1', name: 'Botflix TV', streamUrl: 'https://x/tv.m3u8', watching: null };
    view.rerender(<StoryShelf />);
    expect(tile()).not.toHaveTextContent('watching');
  } finally {
    prefs.rows = [];
    prefs.tv = null;
  }
});

it('takes the ring off anything already viewed and leaves its word tag', () => {
  prefs.rows = [{ id: 'm1', kind: 'mint', wallet: 'minter', name: 'Otto', at: new Date().toISOString(), open: vi.fn() }];
  try {
    const { container } = render(<StoryShelf />);
    const tile = (kind: string) => container.querySelector(`[data-activity="${kind}"]`);
    for (const kind of ['moment', 'mint']) expect(tile(kind)).toHaveAttribute('data-seen', 'false');
    act(() => markActivityViewed(['mint:m1', 'stage:1']));
    for (const kind of ['stage', 'mint']) {
      expect(tile(kind)).toHaveAttribute('data-seen', 'true');
      expect(tile(kind)?.querySelector('[data-st-tag]')).toBeTruthy();
    }
    // One of their two Stories is still new, so that ring stays until the last one.
    expect(tile('moment')).toHaveAttribute('data-seen', 'false');
    act(() => markActivityViewed(['story:clip']));
    expect(tile('moment')).toHaveAttribute('data-seen', 'true');
  } finally {
    prefs.rows = [];
  }
});

it('moves Stories you have watched behind everything else', () => {
  prefs.rows = [{ id: 'm1', kind: 'mint', wallet: 'minter', name: 'Otto', at: new Date(Date.now() - 36e5).toISOString(), open: vi.fn() }];
  try {
    const { container } = render(<StoryShelf />);
    const faces = () => [...container.querySelectorAll('[data-activity]')].map(tile => tile.getAttribute('data-activity') + ':' + tile.getAttribute('data-seen'));
    act(() => markActivityViewed(['story:clip']));
    expect(faces()[faces().length - 1]).toBe('moment:true');
    expect(faces().findIndex(face => face.startsWith('mint'))).toBeLessThan(faces().length - 1);
  } finally {
    prefs.rows = [];
  }
});

it('keeps the ring on a live after it was watched, for as long as it is on', () => {
  prefs.onAir = true;
  try {
    const { container } = render(<StoryShelf />);
    act(() => markActivityViewed(['stream:6b2a692a735fe7767824e663']));
    expect(container.querySelector('[data-activity="stream"]')).toHaveAttribute('data-seen', 'false');
  } finally {
    prefs.onAir = false;
  }
});

it('shows Moment details and live rooms and keeps the word tags separate from avatars', () => {
  prefs.storiesEnabled = true;
  const { container } = render(<StoryShelf />);
  for (const kind of ['live', 'person']) {
    const tile = container.querySelector(`[data-kind="${kind}"]`);
    expect(tile?.querySelector('[data-st-line]')).toBeTruthy();
    expect(tile?.querySelector('[data-st-tag="solid"]')).toBeTruthy();
    expect(tile?.querySelector('[data-st-avatar]')).toBeTruthy();
    expect(tile?.querySelector('[data-st-label]')).toBeTruthy();
  }
  // Every ring is the same plain circle, live or not.
  expect(container.querySelector('[data-live-orbit]')).toBeNull();
  // Your own tile only shows with a Moment up; the Create tile leads the row.
  expect(container.querySelector('[data-kind="me"]')).toBeNull();
  expect(screen.getByRole('button', { name: 'Create' })).toHaveAttribute('aria-haspopup', 'menu');
});

it('reserves both rows on immersive home and clears the extra space on ordinary home', () => {
  prefs.storiesEnabled = true;
  const view = render(<StoryShelf showCreateAboveActivity />);
  expect(view.container.querySelector('[data-create-ask]')).toBeTruthy();
  expect(view.container.querySelector('[data-story-shelf]')).toBeTruthy();
  expect(expectedShelfSeat()).toBe('both');
  view.rerender(<StoryShelf />);
  expect(expectedShelfSeat()).toBe('row');
});

describe('a place with many people in it', () => {
  const face = (address: string) => ({ address, name: '@' + address, avatar: `/${address}.png` });
  const room = (host: string, more: object) => ({ code: 'ABCDEF', name: 'Floor', host: '@' + host, hostAddress: host, hostAvatar: null, players: 1, max: 16, ...more });
  afterEach(() => { prefs.square = null; prefs.rooms = []; act(() => setActivityItemsHidden(['square', 'lobby:ABCDEF'], false)); });
  const tile = (kind: string) => document.querySelector<HTMLElement>(`[data-kind="place"][data-activity="${kind}"]`);

  it.each([1, 2, 3])('shows %i public pictures', people => {
    prefs.square = { people, halls: [], faces: ['host', 'late', 'soon'].slice(0, people).map(face) };
    render(<StoryShelf />);
    expect(tile('square')!.querySelectorAll('[data-st-crowd] > img')).toHaveLength(people);
  });

  it('shows the square once with public pictures and one total', () => {
    // 'stranger' did not pass the check for this reader.
    prefs.square = { people: 1240, halls: [], faces: ['host', 'minter', 'stranger', 'late', 'soon'].map(face) };
    render(<StoryShelf />);
    expect(tile('square')!.querySelectorAll('[data-st-crowd] > img')).toHaveLength(3);
    expect(tile('square')!.innerHTML).not.toContain('stranger');
    expect(tile('square')!.querySelector('[data-st-crowd] > b')).toBeNull();
    expect(tile('square')).toHaveAccessibleName('Town Hall, Square, 1.2K here');
    // The people in it keep their own tiles.
    expect(screen.getByRole('button', { name: 'Live now' })).toBeInTheDocument();
  });

  it('shows the picture of the square and the number when nobody can be shown', () => {
    prefs.square = { people: 2, halls: [], faces: [{ ...face('host'), avatar: null }] };
    render(<StoryShelf />);
    expect(tile('square')!.querySelector('[data-st-crowd] > img')).toHaveAttribute('src', expect.stringContaining('/square/door'));
    expect(tile('square')).toHaveAccessibleName('Town Hall, Square, 2 here');
  });

  it('opens its page first, and walks in from there', () => {
    prefs.square = { people: 2, halls: [{ name: 'ann', title: 'What next?' }], faces: [face('host'), face('late')] };
    render(<StoryShelf />);
    fireEvent.click(tile('square')!);
    const { entries, author } = useStoriesStore.getState().viewer!;
    const page = entries[author].items[0].activity!;
    expect(page).toMatchObject({ kind: 'square', title: 'What next?', share: '/square', show: { players: 2, max: Infinity } });
    act(() => page.main.run());
    expect(actions.openSquare).toHaveBeenCalledOnce();
  });

  it('gathers everyone on a floor of HQ, and leaves someone alone in a game their own tile', () => {
    prefs.rooms = [
      room('host', { code: 'ABCDEF-host', hqFloor: 'ABCDEF', players: 3 }), room('late', { code: 'ABCDEF-late', hqFloor: 'ABCDEF', players: 3 }),
      room('soon', { code: 'GHJKL' }),
    ];
    render(<StoryShelf />);
    expect(document.querySelectorAll('[data-kind="place"]')).toHaveLength(1);
    expect(tile('lobby')).toHaveAccessibleName('Riftn HQ, Lobby, 3/16');
    expect(tile('lobby')!.querySelector('[data-st-crowd]')!.children).toHaveLength(3);
    expect(screen.getByRole('button', { name: '@soon, Chartopia, 1/16' })).toBeInTheDocument();
  });

  it('can be hidden from the row', () => {
    prefs.square = { people: 2, halls: [], faces: [face('host')] };
    render(<StoryShelf />);
    act(() => setActivityItemsHidden(['square'], true));
    expect(tile('square')).toBeNull();
  });
});
