import { feedTabsFor } from '@/constants/app.constants';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('Immersive watch mode', () => {
  it('uses the active clip shape and releases the slot for fullscreen, mini and comments', () => {
    const viewer = readFileSync('src/components/app/cards/ShortsViewer.tsx', 'utf8');
    expect(viewer).toContain("theme === 'immersive' && isMobile");
    expect(viewer).toContain('!isFullscreen && !showComments && !mini.minimized');
    expect(viewer).toContain('slideRatio?.id === currentShort?.id');
    expect(viewer).toContain('watchLayout={watchLayout && !short.isShort}');
    const slide = readFileSync('src/components/app/cards/VideoSlide.tsx', 'utf8');
    expect(slide).toMatch(/const watch = .*watchLayout.*videoRatio > 1/);
    expect(slide).toContain('const glowStage = !watch &&');
    expect(viewer).toContain('onClick={mini.minimize}');
  });
});

describe('Immersive feed and post routes', () => {
  it('reserves the phone bar before the whole feed, including the first activity row', () => {
    const css = readFileSync('src/index.css', 'utf8');
    const header = readFileSync('src/components/app/navigation/FeedIslandCapsule.tsx', 'utf8');
    const home = readFileSync('src/pages/app/HomePage.tsx', 'utf8');
    expect(header).toContain('const home = isHomeFeedRoute(pathname)');
    expect(home).toContain('data-home-feed-body data-feed-swallow-bounds');
    expect(css).toMatch(/\[data-home-feed-body\] \{\s*padding-top: calc\(env\(safe-area-inset-top, 0px\) \+ 100px\)/);
    expect(css).toMatch(/\[data-home-feed-body\].*\[data-cinematic-first\] \{\s*padding-top: 0 !important/);
    expect(home).toContain('feedTabsFor(isPhoneWidth, shortsEnabled, islandTopBar)');
    expect(header).toContain('feedTabsFor(phone, shortsEnabled, flatHeader)');
    expect(header).toContain("tab.value === 'videos') ? 'videos' : 'shorts') : tabValue");
    expect(header).toContain('aria-pressed={selectedTab === value}');
  });

  it('combines Videos into Shorts on phones and keeps both on wider screens', () => {
    const values = (phone: boolean, shorts: boolean, immersive: boolean) =>
      feedTabsFor(phone, shorts, immersive).map(tab => tab.value);
    const all = ['home', 'shorts', 'images', 'videos', 'music', 'live', 'text'];
    expect(values(false, true, true)).toEqual(all);
    expect(values(true, true, true)).toEqual(all.filter(tab => tab !== 'videos'));
    for (const phone of [true, false]) {
      expect(values(phone, false, true)).toEqual(all.filter(tab => tab !== 'shorts'));
    }
    expect(values(true, true, false)).toEqual(['home', 'shorts', 'images', 'text', 'music', 'live']);
    expect(values(false, true, false)).toEqual(all.slice(0, -1));
  });

  it('keeps library actions in the title grid and gives Cinema a phone back destination', () => {
    const css = readFileSync('src/styles/immersive-responsive.css', 'utf8');
    expect(css).toContain('[data-im-path=bookmarks] [data-im-actions] { grid-area: 1 / 3 / 3 / 4; }');
    const cinema = readFileSync('src/pages/CinemaPage.tsx', 'utf8');
    expect(cinema).toContain("<PageIsland back backFallback={filmId ? '/cinema' : '/app/explore'}");
  });

  it('keeps ordinary shared video links out of the phone Shorts viewer', () => {
    const page = readFileSync('src/pages/app/SinglePostPage.tsx', 'utf8');
    expect(page).toContain("theme !== 'immersive' || vertical");
    expect(page).toContain("!(theme === 'immersive' && isVideoPost)");
    expect(page).toContain('video?.isShort || (video?.storedAspect ?? 1) < 1');
  });
});
