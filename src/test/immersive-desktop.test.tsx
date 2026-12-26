import { useImmersiveShellDesktop } from '@/hooks/use-is-desktop';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, fireEvent, render, renderHook } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import {
  ImmersiveDesktopContext, ImmersiveTabletContext, immersiveColumnsFor, listColumnsFor,
  useFeedViewMode, useFeedViewModes, useWidthColumns, writeFeedViewModes,
} from '@/lib/feed-view-mode';
import { ImmersiveHeader } from '@/components/app/navigation/ImmersiveHeader';
import { closeChatInbox, registerChatInboxMinimize } from '@/hooks/use-chat-inbox-dock';
import { useMinimizedChats } from '@/hooks/use-minimized-chats';

it('keeps shared controls flat when Immersive is active', () => {
  const css = readFileSync(resolve('src/index.css'), 'utf8');
  const controls = css.match(/html\[data-theme="immersive"\] \{[^}]*--control-sheen:[^}]*\}/)?.[0];
  expect(controls).toContain('--control-sheen: none !important');
  expect(controls).toContain('--control-shadow: none !important');
});

vi.mock('@/contexts/ThemeContext', () => ({ useAppTheme: () => ({ theme: 'immersive' }) }));
const mocks = vi.hoisted(() => ({ toggle: vi.fn(), history: vi.fn() }));
vi.mock('@/components/app/navigation/SidebarNavItem', () => ({ NAV_LABEL_KEYS: {} }));
vi.mock('@/constants/app.constants', () => ({ isKidsModePath: () => false }));
vi.mock('@/contexts/SidebarCollapseContext', () => ({
  useSidebarCollapse: () => ({ toggleCollapse: mocks.toggle, isCollapsed: false }),
}));
vi.mock('@/hooks/use-search-history', () => ({ useSearchHistory: () => ({ addToHistory: mocks.history }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/components/app/stories/StoryCreatePill', () => ({
  CreateMenu: ({ press, onPost }: { press: number; onPost: () => void }) =>
    <button type="button" onClick={onPost}>{`menu ${press}`}</button>,
}));
vi.mock('@/lib/overlay-open', () => ({ useAnyOverlayOpen: () => false }));
vi.mock('@/lib/comments-split', () => ({ closeCommentsSplit: () => false }));

afterEach(() => { localStorage.removeItem('feed-view-mode'); });

it('shares one width read through commit and refreshes columns on resize and page restore', () => {
  const original = Object.getOwnPropertyDescriptor(window, 'innerWidth')!;
  let width = 393;
  const read = vi.fn(() => width);
  Object.defineProperty(window, 'innerWidth', { configurable: true, get: read });
  const resize = (event = 'resize') => { act(() => { window.dispatchEvent(new Event(event)); }); };
  try {
    resize();
    const hook = renderHook(() => [useWidthColumns(listColumnsFor), useWidthColumns(immersiveColumnsFor)]);
    hook.rerender();
    expect(hook.result.current).toEqual([1, 1]);
    expect(read).toHaveBeenCalledTimes(1);
    width = 700;
    resize();
    expect(hook.result.current).toEqual([1, 2]);
    width = 1280;
    resize('pageshow');
    expect(hook.result.current).toEqual([4, 3]);
    expect(read).toHaveBeenCalledTimes(3);
    hook.unmount();
    width = 1024;
    resize();
    const next = renderHook(() => useWidthColumns(listColumnsFor));
    expect(next.result.current).toBe(3);
    next.unmount();
  } finally {
    Object.defineProperty(window, 'innerWidth', original);
    resize();
  }
});

it('keeps the synced phone view when Immersive changes the desktop presentation', () => {
  writeFeedViewModes({ home: 'grid', videos: 'grid' });
  const desktop = { mode: 'list' as const, select: vi.fn(), post: false };
  let active = true;
  const probe = renderHook(() => [useFeedViewMode(), useFeedViewModes().home], {
    wrapper: ({ children }) => (
      <ImmersiveDesktopContext.Provider value={active ? desktop : null}>{children}</ImmersiveDesktopContext.Provider>
    ),
  });
  expect(probe.result.current).toEqual(['list', 'grid']);
  active = false;
  probe.rerender();
  expect(probe.result.current).toEqual(['grid', 'grid']);
  probe.unmount();
});

it('preserves tablet view changes without changing the saved phone mode', () => {
  writeFeedViewModes({ home: 'posts', videos: 'posts' });
  const tablet = { mode: 'list' as 'list' | 'grid', select: vi.fn() };
  const probe = renderHook(() => [useFeedViewMode(), useFeedViewModes().home], {
    wrapper: ({ children }) => (
      <ImmersiveTabletContext.Provider value={tablet}>{children}</ImmersiveTabletContext.Provider>
    ),
  });
  expect(probe.result.current).toEqual(['list', 'posts']);
  tablet.mode = 'grid';
  probe.rerender();
  expect(probe.result.current).toEqual(['grid', 'posts']);
  probe.unmount();
});

it('keeps the other themes and narrow screens on their original column counts', () => {
  expect([390, 639, 640, 659, 768, 1023, 1024, 1199, 1200, 1440, 1680, 2200].map(immersiveColumnsFor))
    .toEqual([1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 4, 5]);
  expect(listColumnsFor(1440)).toBe(4);
});

it('opens the guide, offers the create options and sends one trimmed query to Explore', async () => {
  const create = vi.fn();
  function CurrentPath() {
    const { pathname, search } = useLocation();
    return <output>{pathname}{search}</output>;
  }
  const view = render(<MemoryRouter>
    <ImmersiveHeader post={false} onHome={vi.fn()} onCreate={create} onWarm={vi.fn()}
      connecting={false} signedIn actionLabel="Create" account={{ name: 'Viewer', avatar: null, unread: 4 }} />
    <CurrentPath />
  </MemoryRouter>);
  fireEvent.click(view.getByRole('button', { name: 'copy.041aefc44394' }));
  fireEvent.click(view.getByRole('button', { name: 'Create' }));
  // The options come first; Post in them opens the page's own composer.
  expect(create).not.toHaveBeenCalled();
  fireEvent.click(await view.findByRole('button', { name: 'menu 1' }));
  expect(mocks.toggle).toHaveBeenCalledOnce();
  expect(create).toHaveBeenCalledOnce();
  expect(view.getByRole('link', { name: 'nav.notifications' }).getAttribute('href')).toBe('/app/notifications');
  const form = view.getByRole('search');
  fireEvent.submit(form);
  expect(mocks.history).not.toHaveBeenCalled();
  fireEvent.change(view.getByRole('searchbox'), { target: { value: '  film & games  ' } });
  fireEvent.submit(form);
  expect(mocks.history).toHaveBeenCalledWith('film & games');
  expect(view.getByText('/app/explore?q=film%20%26%20games')).toBeTruthy();
  view.unmount();
});

it('uses the same watch layout for the feed overlay and a direct video link', () => {
  const read = (file: string) => readFileSync(resolve(__dirname, '..', file), 'utf8');
  const layout = read('components/app/AppLayout.tsx');
  expect(layout).toMatch(/const immersive = React\.useMemo\(\(\) => theme === 'immersive' && desktop\s*\?/);
  expect(layout).toMatch(/<ImmersiveDesktopContext.Provider[\s\S]*<SidebarHost \/>[\s\S]*<PersistentPageCache[\s\S]*<Outlet \/>[\s\S]*<\/ImmersiveDesktopContext.Provider>/);
  expect(layout).toContain('const feedWideShell = !!immersive ||');
  expect(read('pages/app/SinglePostPage.tsx')).toContain('data-immersive-watch={desktopWatch || undefined}');
  const pages = read('styles/immersive-pages.css');
  expect(pages).toContain('[data-feed-nav-outer]::before');
  expect(pages).toContain('[data-page-visible]');
  expect(read('pages/app/MessagesPage.tsx')).toContain("const routeBase = standalone ? '/chat' : '/app/messages'");
  expect(read('pages/app/MessagesPage.tsx')).toContain('inline={embedded}');
  expect(read('pages/app/SettingsPage.tsx')).toContain('data-im-categories');
  const profile = read('pages/app/ProfilePage.tsx');
  expect(profile).toContain("theme === 'immersive' || namedTabs || (colourfulTabs && !isTabsStuck)");
  expect(profile).toContain('!immersiveChannel && !mediaProfile && <TabBeam');
  const css = read('styles/immersive-desktop.css');
  expect(css).toContain('@media (min-width: 1024px)');
  expect(css).toContain('[data-post-overlay], [data-post-overlay-backdrop]');
  expect(css).toContain('[data-post-route] [data-home-tabs]');
  expect(css).toContain("[data-cached-page='settings']");
  expect(css).toContain('[data-feed-nav-outer][data-profile-tabs].sticky');
  expect(css).toContain('top: var(--im-height)');
});

it.each([
  ['Home', false, undefined],
  ['every other page', true, { collapsed: false, toggle: vi.fn(), parent: '/app', kids: false }],
])('opens, minimises and restores the Messages window from the button beside the bell on %s', (_page, post, guide) => {
  const minimize = vi.fn();
  const rail = renderHook(() => useMinimizedChats());
  const view = render(<MemoryRouter>
    <ImmersiveHeader post={post} guide={guide} onHome={vi.fn()} onCreate={vi.fn()} onWarm={vi.fn()}
      connecting={false} signedIn actionLabel="Create" account={{ name: 'Viewer', avatar: null, unread: 0, messages: 3 }} />
  </MemoryRouter>);
  const button = view.getByRole('button', { name: 'nav.messages' });
  expect(button.textContent).toBe('3');
  expect(button.getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(button);
  expect(button.getAttribute('aria-pressed')).toBe('true');
  registerChatInboxMinimize(minimize);
  fireEvent.click(button);
  expect(minimize).toHaveBeenCalledOnce();
  act(() => rail.result.current.addChat({ id: 'dm-dock-inbox', type: 'dm', title: 'Messages' }));
  expect(button.getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(button);
  expect(rail.result.current.chats).toEqual([]);
  expect(button.getAttribute('aria-pressed')).toBe('true');
  act(() => { registerChatInboxMinimize(null); closeChatInbox(); });
  view.unmount();
  rail.unmount();
});

it('switches the Immersive shell in both directions without waiting for the feed transition', () => {
  const media = Object.assign(new EventTarget(), { matches: true });
  const match = vi.spyOn(window, 'matchMedia').mockReturnValue(media as MediaQueryList);
  try {
    const shell = renderHook((enabled: boolean) => useImmersiveShellDesktop(enabled), { initialProps: true });
    expect(match).toHaveBeenCalledWith('(min-width: 1024px)');
    expect(shell.result.current).toBe(true);
    for (const width of [390, 1366, 1023, 1024]) {
      act(() => {
        media.matches = width >= 1024;
        media.dispatchEvent(new Event('change'));
      });
      expect(shell.result.current).toBe(width >= 1024);
    }
    shell.rerender(false);
    expect(shell.result.current).toBe(false);
    shell.unmount();
  } finally {
    match.mockRestore();
  }
});

it('keeps the directory after pinned links and distinguishes browse topics from search types', () => {
  const read = (file: string) => readFileSync(resolve(__dirname, '..', file), 'utf8');
  const nav = read('components/app/navigation/ImmersiveNavigation.tsx').split('<nav ref={menu}')[1].split('</nav>')[0];
  expect(nav.indexOf('pinned).map')).toBeLessThan(nav.indexOf('showModal()'));
  const explore = read('pages/app/ExplorePage.tsx');
  expect(explore).toContain("(phonePill || immersive) && !scrollerWall && exploreCategories.length");
  expect(explore).toContain("(scrollerWall || (!phonePill && !immersive)) && exploreCategories.length");
  expect(explore).toMatch(/theme === 'immersive' && phonePill\s+\? t\('common.search'\)/);
});

it('keeps a badge beside the name on Immersive desktop feed cards, in greys', () => {
  const card = readFileSync(resolve('src/components/app/feeds/FeedListCard.tsx'), 'utf8');
  const byline = card.match(/<span className="fvl-byline">[\s\S]*?<span className="fvl-meta">/)?.[0];
  expect(byline).toContain('<NameBadge address={face.wallet} badgeBalance={face.badgeBalance}');
  const css = readFileSync(resolve('src/styles/immersive-desktop.css'), 'utf8');
  expect(css).toMatch(/\.fvl-badge \{[^}]*filter: grayscale\(1\)/);
});
