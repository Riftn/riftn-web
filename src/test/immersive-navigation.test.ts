import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { immersiveDestination, immersivePath } from '@/lib/immersive-destinations';

const source = (name: string) => readFileSync(resolve(__dirname, '..', name), 'utf8');

describe('Immersive desktop paths', () => {
  it('groups the guide without drawing separators at arbitrary pinned destinations', () => {
    const guide = source('components/app/navigation/ImmersiveNavigation.tsx');
    expect(guide).toContain("['/app', '/shorts', livePath, '/arcade', radioPath]");
    expect(guide).toContain("item.path === '/arcade' ? 'Riftn Games'");
    expect(guide).toContain('data-im-guide-heading');
    expect(guide).toContain('isAuthenticated && walletAddress && !collapsed');
    const subscriptions = source('components/app/navigation/ImmersiveSubscriptions.tsx');
    expect(subscriptions).toContain('isLiveSubscription(plan)');
    expect(subscriptions).toContain('profilePath(person.username || person.address)');
    expect(subscriptions).not.toContain('useLiveNowItems');
    expect(source('styles/immersive-responsive.css')).not.toContain('0 -7px 0 -6px');
  });

  it('targets Public Chat and pinned direct and group rows inside the desktop inbox', () => {
    const messages = source('pages/app/MessagesPage.tsx');
    const css = source('styles/immersive-pages.css');
    expect(messages).toContain('data-public-chat-row');
    expect(messages).toContain('data-pinned={roomPinnedAt(chat)');
    expect(messages).toContain('data-pinned={pinnedAt(conv)');
    expect(css).toContain('[data-im-inbox] [data-fsc-list]');
    expect(css).toContain('[data-public-chat-row] > [data-keep-dark]');
    expect(css).toContain('[data-chat-row][data-pinned] [data-chat-row-pinned]');
    expect(css).toContain('[data-chat-row][data-pinned] [data-group-chat-row]');
  });

  it.each(['/', '/app', '/app/', '/auth/confirm', '/overlay/key', '/app/state-gallery', '/r/code/video/42'])(
    'keeps the existing surface at %s', path => expect(immersiveDestination(path)).toBeNull(),
  );

  it.each([
    ['/app/settings/', 'settings', '/profile'],
    ['/app/messages', 'inbox', '/app'],
    ['/messages', 'inbox', '/app'],
    ['/communities/room', 'thread', '/communities'],
    ['/app/communities/join/invite', 'feature', '/communities'],
    ['/app/book/slug/2', 'reader', '/book/slug'],
    ['/post/34/reactions', 'people', '/post/34'],
    ['/app/post/34/duets', 'grid', '/post/34'],
    ['/posts/42/b/7', 'thread', '/posts/42/b'],
    ['/work/post', 'form', '/work'],
    ['/bounty/16/edit', 'form', '/bounty/16'],
    ['/stages/18', 'player', '/stages'],
    ['/app/video/99', 'player', '/videos'],
    ['/app/wallet', 'wallet', '/profile'],
    ['/docs/developers/mini-apps', 'reader', '/docs'],
    ['/arcade/kings-gambit/online', 'stage', '/arcade'],
    ['/apps/dev', 'editor', '/apps'],
    ['/apps/dev/run', 'stage', '/apps/dev'],
    ['/alex', 'channel', '/explore'],
  ])('resolves %s without losing identifiers', (path, layout, parent) => {
    expect(immersiveDestination(path)).toMatchObject({ layout, parent });
  });

  it('only strips complete app segments', () => {
    expect(immersivePath('/apps/dev/')).toBe('/apps/dev');
    expect(immersivePath('/app/explore')).toBe('/explore');
  });

  it('gives desktop sections, controls and empty states their own surfaces', () => {
    const kit = source('components/app/page-kit/PageKit.tsx');
    const css = source('styles/immersive-shell.css');
    for (const name of ['section', 'action', 'button', 'empty', 'tabs']) {
      expect(kit).toContain('data-im-' + name);
      expect(css).toContain('[data-im-' + name);
    }
    const tabs = kit.split('function ImmersiveTabs')[1].split('function DefaultTabs')[0];
    expect(tabs).not.toContain('useTabIndicator');
    expect(tabs).toContain('ArrowRight');
    expect(tabs).toContain('ArrowLeft');
  });

  it('keeps the docs drawer dismissible and additional destinations pinnable', () => {
    expect(source('components/DocsLayout.tsx')).toContain('!sidebarOpen || (isDesktop && !imDocs)');
    const guide = source('components/app/navigation/ImmersiveNavigation.tsx');
    expect(guide).toContain('filterNavItems(directory');
    expect(guide).toContain('SEARCH_ONLY_ITEMS.filter');
  });

  it('keeps desktop controls separate from the synced rail and the Home inbox', () => {
    const guide = source('components/app/navigation/ImmersiveNavigation.tsx');
    expect(guide).not.toContain('useSidebarCollapse');
    expect(guide).not.toContain('useNavOrderEditor');
    // Every row prints its label, open or collapsed, so a hover label only repeats it.
    expect(guide).not.toContain('title=');
    expect(guide).toContain('filterNavItems(');
    expect(guide).toContain('immersive.desktop.pins.');
    expect(source('components/app/navigation/ImmersiveHeader.tsx')).not.toContain('to="/app/messages"');
    expect(source('components/app/AppSidebar.tsx')).toContain("const independent = !!useImmersiveDesktop();");
    expect(source('pages/app/SettingsPage.tsx')).toContain('<select data-im-categories');
    expect(source('pages/app/MessagesPage.tsx')).toContain('<ImmersiveChatList>{listColumn}</ImmersiveChatList>');
    const list = source('components/app/chat/ImmersiveChatList.tsx');
    expect(list).toContain('role="separator"');
    expect(list).toContain('setPointerCapture(event.pointerId)');
    expect(list).toContain('onDoubleClick={() => setWidth(null)}');
    expect(list).toContain("event.key === 'ArrowLeft'");
    expect(source('styles/immersive-shell.css')).toContain('var(--chat-list-width, clamp(320px, 28vw, 400px))');
  });
});

it('resolves the signed-in channel before the public Explore fallback and keeps a single desktop back control', () => {
  const guide = source('components/app/navigation/ImmersiveNavigation.tsx');
  expect(guide).toContain('isOwnProfilePath(pathname)');
  expect(guide).toContain("ownChannel ? '/profile' : path");
  const profile = source('pages/app/ProfilePage.tsx');
  expect(profile).toContain('!immersiveChannel && <CollapsingProfileHeader');
  expect(profile).toMatch(/isTabsStuck && <>\s*\{!immersiveChannel && <>[\s\S]*?data-profile-back-divider/);
});

it('keeps the tablet bar and feed clearance together on cached routes', () => {
  const header = source('components/app/navigation/FeedIslandCapsule.tsx');
  expect(header).toMatch(/data-phone-home-bar[^>]*lg:hidden/);
  expect(header).toContain('}, [pathname]);');
  expect(source('index.css')).toMatch(/@media \(max-width: 1023px\) \{\s*html\[data-theme="immersive"\] \[data-feed-island\]\[data-phone-home\]/);
});

it('orders both Shorts rails without relying on desktop-only aria-expanded', () => {
  const css = source('styles/immersive-responsive.css');
  const viewer = source('components/app/cards/ShortsViewer.tsx');
  const actions = ['span', '[data-shorts-comments]', '[data-scroller-share]', '[data-scroller-save]', '[data-scroller-tip]', '[data-shorts-info]'];
  actions.forEach((action, index) => {
    expect(css).toContain(`[data-scroller-rail] > ${action} { order: ${index - 3}; }`);
    expect(viewer).toContain(action.replace(/[\[\]]/g, ''));
  });
  expect(css).toContain('right: max(12px, env(safe-area-inset-right)); width: 52px');
});

it('keeps the browse header off the loading stage and leaves both controls accessible', () => {
  const feed = source('components/app/feeds/ShortsFeed.tsx');
  expect(feed).toContain('(browse || !shortsEnabled) && <header>');
  expect(feed).toContain('onClick={stage.leave}');
  expect(feed).toContain('onClick={stage.browse}');
  expect(feed).toContain('aria-busy="true">{controls}');
});
