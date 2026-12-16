import { SCROLLER_COLORS, scrollerColor } from '@/lib/scroller-colors';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isBuildingTheme } from '@/lib/building-theme';
import { expect, it } from 'vitest';

const read = (path: string) => readFileSync(resolve(__dirname, '..', path), 'utf8');

it('offers Scroller and loads its own theme sheet', () => {
  expect(read('pages/app/SettingsPage.tsx')).toContain("value: 'scroller'");
  expect(read('lib/theme-css.ts')).toContain("import('@/styles/scroller.css')");
  expect(read('styles/scroller.css')).toContain('[data-theme="scroller"] [data-comment-sheet]');
});

it('keeps kids and pinned posts on the standard feed and restricts Following', () => {
  expect(read('components/app/feeds/HomeFeed.tsx')).toMatch(/theme === 'scroller' && !kids[^;]+!props.pinnedPostId/);
  expect(read('pages/app/HomePage.tsx')).toContain("scrollerVisible={pageActive && activeTab === 'home' && !searchOpen}");
  const feed = read('components/app/feeds/ScrollerFeed.tsx');
  expect(feed).toContain('followingOnly: following');
  expect(feed).toContain('if (following) return posts');
  expect(feed).toContain('useVerticalOptOuts');
});

it('marks unfinished themes in Settings and excludes them from first-run choices', () => {
  const options = read('pages/app/SettingsPage.tsx').split('const THEME_OPTIONS = [')[1].split('];')[0];
  const names = [...options.matchAll(/value: '([^']+)'/g)].map(match => match[1]);
  expect(names.slice(-2)).toEqual(['scroller', 'immersive']);
  expect(names.filter(isBuildingTheme)).toEqual(['colourful', 'scroller', 'immersive']);
  expect(names.filter(value => !isBuildingTheme(value))).toContain('system');
  expect(read('components/app/login/LoginProfileStep.tsx')).toContain('!isBuildingTheme(value)');
  expect(read('components/app/settings/ThemePreviewCard.tsx')).toContain('isBuildingTheme(value) &&');
});

it('reserves phone navigation space and keeps all rail controls available', () => {
  const css = read('styles/scroller.css');
  expect(css).toContain('[data-scroller-rail]');
  expect(css).not.toMatch(/\[data-(?:scroller-rail|shorts-actions|slide-author)\][^{]*:last-child[^{}]*\{[^}]*display:\s*none/);
  expect(read('components/app/cards/ShortsViewer.tsx')).toContain('data-scroller-save');
  expect(css).toContain('[data-scroller-dock]');
  expect(css).toContain('--kit-primary-bg: var(--scroller-accent)');
});

it('shares post actions and keeps the desktop feed separate from fullscreen and mini mode', () => {
  const viewer = read('components/app/cards/ShortsViewer.tsx');
  const feed = read('components/app/feeds/ScrollerFeed.tsx');
  expect(viewer).toContain('!!scrollerHeader && !isMobile && !isFullscreen && !mini.minimized');
  expect(viewer).toContain('{actionRail(false, true)}');
  expect(viewer).toContain('{actionRail(inInfo)}');
  expect(viewer).toContain('className="scroller-thread" data-shorts-scrollable');
  expect(feed).toContain('className="scroller-menu" data-shorts-scrollable');
  expect(feed).toContain('encodeURIComponent(q)');
  expect(read('pages/app/ExplorePage.tsx')).toContain("theme === 'scroller' && !mobileViewport");
});

it('resolves saved Scroller colors and falls back to lime for missing or unknown values', () => {
  expect(scrollerColor().hex).toBe('#C1FF39');
  expect(scrollerColor(-1)).toBe(scrollerColor());
  expect(new Set(SCROLLER_COLORS.map(c => c.hue)).size).toBe(SCROLLER_COLORS.length);
  for (const color of SCROLLER_COLORS) {
    expect(scrollerColor(color.hue)).toBe(color);
    const channels = [1, 3, 5].map(i => parseInt(color.hex.slice(i, i + 2), 16) / 255)
      .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    const luminance = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
    expect((luminance + 0.05) / 0.05).toBeGreaterThan(7);
  }
});

it('isolates each feed source and cancels a pending hold when scrolling', () => {
  const feed = read('components/app/feeds/ScrollerFeed.tsx');
  const viewer = read('components/app/cards/ShortsViewer.tsx');
  expect(read('components/app/feeds/HomeFeed.tsx')).not.toContain('scroller-return');
  expect(feed).toContain('key={String(following) + postType}');
  expect(feed).toContain('onFeedMenu={openMenu}');
  expect(viewer).toContain('if (menuOpen && holdOwnsGesture.current) event.stopPropagation()');
  expect(viewer).toContain('event.clientY - start.y) > 10');
  expect(viewer).toContain('!scrollerHeader && isMobile && currentIndex === 0');
});
