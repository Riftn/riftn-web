import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { immersiveDestination, immersivePath } from '@/lib/immersive-destinations';

import { compactGuide } from '../lib/immersive-guide';
import { freshThemeVisit, guestThemePreview } from '../lib/guest-theme-preview';

it('leaves existing choices alone even after logout clears the active theme', () => {
  expect(freshThemeVisit(() => null)).toBe(true);
  for (const [key, value] of [
    ['dehub.theme', 'glass'], ['dehub.defaultTheme', 'winter'], ['dehub.defaultTheme', 'system'],
    ['dehub.prefs.lastWallet', 'stored'], ['dehub.winterNotice', '1'],
  ]) expect(freshThemeVisit(name => name === key ? value : null)).toBe(false);
  expect(freshThemeVisit(() => { throw new Error('Storage unavailable'); })).toBe(false);
});

it('applies Immersive only to an explicit guest link and preserves profile previews', () => {
  const search = '?tab=posts&previewTheme=immersive';
  for (const path of ['/app', '/docs/overview', '/app/explore', '/app/settings', '/alex']) {
    expect(guestThemePreview(path, search, false, false)).toBe('immersive');
    expect(guestThemePreview(path, search, true, false)).toBeUndefined();
    expect(guestThemePreview(path, search, false, true)).toBeUndefined();
    expect(guestThemePreview(path, '', false, false)).toBeUndefined();
  }
  expect(guestThemePreview('/alex', '?previewTheme=scroller', false, false)).toBe('scroller');
  expect(guestThemePreview('/app', '?previewTheme=scroller', false, false)).toBeUndefined();
  expect(guestThemePreview('/alex', '?previewTheme=unknown', false, false)).toBeUndefined();
});

const source = (name: string) => readFileSync(resolve(__dirname, '..', name), 'utf8');

it('keeps the loading width and mounted guide on the same saved or responsive mode', () => {
  expect(compactGuide(null, false, '/app', '')).toBe(false);
  expect(compactGuide(null, true, '/settings', '')).toBe(true);
  expect(compactGuide(null, false, '/messages', '?chat=42')).toBe(true);
  expect(compactGuide(false, true, '/messages', '?chat=42')).toBe(false);
  expect(compactGuide(true, false, '/profile', '')).toBe(true);
  expect(source('components/app/AppLayout.tsx')).toContain('compactGuide(readCompact()');
  expect(source('components/app/navigation/ImmersiveNavigation.tsx')).toContain('compactGuide(compact, narrow');
});

describe('Immersive desktop paths', () => {
  it('keeps the docs drawer and return label mounted through both transitions', () => {
    const css = source('styles/immersive-shell.css');
    const docs = source('components/DocsLayout.tsx');
    expect(docs).toContain('node.inert = imDocs && !sidebarOpen');
    expect(docs).toContain('(imDocs || sidebarOpen) && <div data-im-scrim');
    expect(css).toContain('visibility: hidden; pointer-events: none');
    expect(css).not.toMatch(/\[data-docs-sidebar\]:not\(\[data-im-open\]\)\s*\{[^}]*display:\s*none/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: no-preference\)\s*\{\s*html\[data-im-standalone\][^{]*\{\s*transition: translate/);
    expect(css).toContain('max-width var(--im-guide-motion), margin-inline-start var(--im-guide-motion)');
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

  it('moves the shared guide and the fixed composer together without flipping row direction', () => {
    const shell = source('styles/immersive-shell.css');
    const composer = source('features/post/page/create-page.css');
    expect(shell).toContain('[data-im-guide] { transition: width var(--im-guide-motion)');
    expect(shell).toContain('min-height var(--im-guide-motion)');
    expect(shell).not.toMatch(/\[data-im-guide\]\[data-compact\][^{]*\{[^}]*flex-direction:/);
    expect(composer).toContain('transition: left var(--im-guide-motion)');
    for (const css of [shell, composer]) expect(css).toContain('(prefers-reduced-motion: no-preference)');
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
    expect(source('pages/app/MessagesPage.tsx')).toContain('<div data-fsc-list>{listColumn}</div>');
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
