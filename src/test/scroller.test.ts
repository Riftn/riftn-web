import { SCROLLER_COLORS, SCROLLER_MONO_HUE, onAccent, scrollerAccent, scrollerColor } from '@/lib/scroller-colors';
import { scrollerRooms } from '@/lib/live-shorts';
import type { LiveStream } from '@/types/feed.types';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { toReelShort } from '@/lib/profile-reel';
import { isVideoSlide } from '@/lib/short-video';
import { isBuildingTheme, isSetupTheme } from '@/lib/building-theme';
import { expect, it } from 'vitest';
import { effectiveTheme } from '@/contexts/ThemeContext';
import { LIGHT_PAIRS, SCROLLER_LIGHT, isLightChoice, usesRoundProfileAvatar } from '@/lib/theme-light';

const read = (path: string) => readFileSync(resolve(__dirname, '..', path), 'utf8');

it('uses the original artwork without replacing the media navigation or its motion', () => {
  const bar = read('components/app/MobileBottomNav.tsx');
  expect(bar).not.toContain('MediaGlyph');
  expect(bar).toContain("icon: Shorts, label: 'Shorts'");
  expect(bar).toContain('media ? <Plus size={scroller ? 26 : 23}');
  expect(bar).toContain('popNavGlyph(e.currentTarget)');
  expect(read('components/app/navigation/ScrollerMenu.tsx')).toContain('cut-icons/message-envelope');
  expect(read('components/app/profile/ScrollerProfileMenu.tsx')).toContain('cut-icons/menu');
  expect(read('components/app/navigation/ImmersiveHeader.tsx')).toContain('cut-icons/add');
  expect(read('styles/immersive-pages.css')).not.toContain('[data-kit-island-icon]');
});

it('opens LIVE on a room on air and carries on into the replays', () => {
  const room = { id: 'room', isLive: true, playbackUrl: 'room.m3u8' } as LiveStream;
  const replay = { id: 'new', isLive: false, replayUrl: 'new.mp4' } as LiveStream;
  const old = { ...replay, id: 'old', replayUrl: 'old.mp4' };
  expect(scrollerRooms([replay, room, old, room, replay])).toEqual([room, replay, old]);
  expect(scrollerRooms([room, { ...replay, isLocked: true }])).toEqual([room]);
  expect(scrollerRooms([{ ...room, isLocked: true }, replay, old, replay])).toEqual([]);
  expect(scrollerRooms([replay, old])).toEqual([]);
});

it('keeps the profile drawer on filtered destinations and flat page tabs', () => {
  const drawer = read('components/app/profile/ScrollerProfileMenu.tsx');
  expect(drawer).toContain("filterNavItems(NAV_ITEMS, query, t, canManageAgents(walletAddress))");
  expect(drawer).toContain('useKidsModeLock()');
  expect(drawer).toContain('side: "right"');
  expect(drawer).toContain('!w-[85vw]');
  expect(drawer).toContain('data-on-media data-keep-dark');
  expect(drawer).not.toContain('open && <DrawerRows');
  expect(drawer).toContain('onTouchCancel=');
  expect(drawer).toContain('drag.x = point.clientX');
  expect(read('styles/scroller-pages.css')).toMatch(/\[data-scroller-tabs\] \[role="tablist"\][\s\S]*aria-selected="true"[^}]*box-shadow: inset 0 -2px var\(--scroller-accent/);
});

it('previews three bio lines until More reveals the banner and full text', () => {
  const header = read('components/app/profile/ProfileHeader.tsx');
  expect(header).toContain("theme === 'scroller' && !expanded ? 'line-clamp-3' : 'block'");
  expect(header).toContain("theme !== 'scroller' || expanded");
  expect(header).toContain('prefers-reduced-motion: reduce');
  expect(header).toContain('node.animate([{ height: before.height');
  expect(header).toContain("const anchor = info.querySelector('[data-profile-name]') ?? info");
  expect(header).toContain('anchor.getBoundingClientRect().top - box.top');
  expect(read('styles/media-layouts.css')).toMatch(/\[data-profile-expand\]\s*\{[^}]*min-height: 44px/);
  expect(header).toContain('exit.animate([current ?? visible, hidden]');
  expect(header).toContain('exit?.remove()');
  expect(read('components/app/cards/VideoSlide.tsx')).toContain('absolute left-0 bottom-1/2 mb-2');
});

  it('keeps the media menu solid and the footer above the device inset', () => {
    const header = read('components/app/navigation/MobileHeader.tsx');
    expect(header).toContain("const mediaMenu = islandBar || theme === 'scroller'");
    expect(header).toContain('glass={!mediaMenu}');
    expect(header).toContain('data-media-menu={mediaMenu ? theme : undefined}');
    expect(header).toContain('0.625rem_+_env(safe-area-inset-bottom,0px)');
    expect(read('styles/media-layouts.css')).toMatch(/\[data-media-menu\]\s*\{[^}]*backdrop-filter: none/);
  });

it('keeps both media profile tab bars out of the glass panel surface', () => {
  expect(read('pages/app/ProfilePage.tsx')).toContain('data-page-bento={mediaProfile ? undefined : true} data-feed-nav data-profile-single-row');
  expect(read('styles/media-layouts.css')).toContain('[data-profile-tabs][data-media-tabs] > [data-profile-single-row]::before');
});

it('places Scroller identity and counts beside the avatar', () => {
  expect(usesRoundProfileAvatar(SCROLLER_LIGHT)).toBe(false);
  expect(usesRoundProfileAvatar('scroller')).toBe(true);
  expect(usesRoundProfileAvatar('immersive')).toBe(true);
  const skeleton = read('components/app/PageSkeletons.tsx');
  expect(skeleton).toContain("usesRoundProfileAvatar(themeChoice) ? 'rounded-full' : 'rounded-avatar'");
  expect(skeleton).toMatch(/data-profile-seed-avatar.*avatarShape/);
  expect(skeleton).toMatch(/data-profile-skeleton-avatar.*avatarShape/);
  const header = read('components/app/profile/ProfileHeader.tsx');
  expect(header).toContain('const roundAvatar = usesRoundProfileAvatar(themeChoice)');
  expect(header).toContain('data-round-avatar={roundAvatar || undefined}');
  expect(header).toContain('rx={roundAvatar ? "50%" : "20%"}');
  const css = read('styles/media-layouts.css');
  expect(css).toContain('[data-round-avatar] :is(button, img, .rounded-avatar)');
  expect(css).not.toContain('[data-media-profile] [data-profile-avatar]');
  expect(css).toContain('grid-area: 1 / 2 / 3 / 3');
  expect(css).toContain('[data-profile-body] > [data-profile-counts]');
  expect(css).toContain('grid-area: 2 / 1');
});

it('keeps one live player across discovery and the first full room', () => {
  const css = read('styles/scroller.css');
  expect(css).toContain('height: var(--discovery-height)');
    expect(css).toContain('var(--room-scroll, 0px) - var(--discovery-height)');
    expect(css).toContain('.scroller-live-intro + .scroller-live-room .scroller-live-picture');
  const live = read('components/app/feeds/ScrollerLive.tsx');
  expect(live).toContain('intro.current?.offsetHeight');
  expect(live).toContain('isActive preview={!expanded}');
  expect(live).toContain('className="scroller-live-create" onClick={openSetup}');
  expect(live).toContain('disabled={query.isFetching}');
  expect(read('features/post/components/ScheduleSheet.tsx')).toContain("compact={kind === 'live'}");
  expect(live).not.toContain('room.replayUrl');
  expect(read('components/app/cards/LiveSwipeSlide.tsx')).toContain('roomPreview={preview}');
  expect(css).toContain('scroll-snap-stop: always');
  expect(read('components/app/feeds/ScrollerLive.tsx')).toContain('expanded ? rooms : rooms.slice(0, 1)');
  expect(read('components/app/feeds/ScrollerFeed.tsx')).toContain('className="scroller-categories"');
});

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

it('badges preview themes and offers every family in first-run setup', () => {
  const options = read('pages/app/SettingsPage.tsx').split('const THEME_OPTIONS = [')[1].split('];')[0];
  const names = [...options.matchAll(/value: '([^']+)'/g)].map(match => match[1]);
  expect(names.slice(-4)).toEqual(['scroller', 'scroller-light', 'immersive', 'immersive-light']);
  expect(names.filter(isBuildingTheme)).toEqual(['colourful', 'scroller', 'scroller-light', 'immersive', 'immersive-light']);
  expect(names.filter(value => !isSetupTheme(value))).toEqual(['colourful']);
  expect(read('components/app/login/LoginProfileStep.tsx')).toContain('filter(isSetupTheme)');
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

it('keeps quick actions, the mark and search above the same feed tabs on both widths', () => {
  const feed = read('components/app/feeds/ScrollerFeed.tsx');
  const header = feed.slice(feed.indexOf('const topRows ='), feed.indexOf('const header ='));
  expect(header).toMatch(/onClick=\{openMenu\}[\s\S]*riftn-icon-white\.svg[\s\S]*nav\.explore[\s\S]*\{categories\}/);
  expect(feed).toMatch(/className="scroller-categories"[^>]*>\s*\{liveButton\}/);
  expect(feed.match(/\{topRows\}/g)).toHaveLength(1);
  expect(feed).toContain('sideMenu ? <>{sideMenu}{topRows}</> : topRows');
});

it('shares post actions and keeps the desktop feed separate from fullscreen and mini mode', () => {
  const viewer = read('components/app/cards/ShortsViewer.tsx');
  const feed = read('components/app/feeds/ScrollerFeed.tsx');
  expect(viewer).toContain('const desktopFeed = (!!scrollerHeader || immersiveReel) && !isMobile && !isFullscreen && !mini.minimized');
  expect(viewer).toContain('data-scroller-desktop={desktopFeed && !immersiveReel ? "" : undefined}');
  expect(viewer).toContain('{actionRail(false, true)}');
  expect(viewer).toContain('{actionRail(inInfo)}');
  expect(viewer).toContain('className={immersiveReel ? "im-reel-thread" : "scroller-thread"} data-shorts-scrollable');
  const menu = read('components/app/navigation/ScrollerMenu.tsx');
  expect(menu).toContain('className="scroller-menu" data-shorts-scrollable');
  const css = read('styles/scroller.css');
  expect(css).toMatch(/button\.scroller-login\s*\{[^}]*color: var\(--scroller-ink-on\)/);
  expect(css).not.toMatch(/button\.scroller-login\s*\{[^}]*color: #000/);
  expect(menu).toContain('encodeURIComponent(q)');
  expect(read('pages/app/ExplorePage.tsx')).toContain("const scrollerWall = theme === 'scroller'");
});

it('resolves saved Scroller colors and falls back to black and white for missing or unknown values', () => {
  expect(SCROLLER_COLORS[0].hue).toBe(SCROLLER_MONO_HUE);
  expect(SCROLLER_COLORS[0].label).toBe('settings.scrollerMono');
  expect(scrollerColor().hex).toBe('#FFFFFF');
  expect(scrollerColor(-1)).toBe(scrollerColor());
  expect(scrollerColor(12345)).toBe(scrollerColor());
  expect(scrollerColor(79).hex).toBe('#C1FF39');
  // Black and white is ink with white labels on Scroller Light, white with black labels on Scroller.
  expect(scrollerAccent(undefined, true)).toMatchObject({ mono: true, hex: '#0B0B0D', ink: '#FFFFFF' });
  expect(scrollerAccent(undefined, false)).toMatchObject({ mono: true, hex: '#FFFFFF', ink: '#000000' });
  expect(scrollerAccent(79, true)).toMatchObject({ mono: false, hex: '#C1FF39', ink: '#000000' });
  expect(onAccent(scrollerColor(31).hex)).toBe('#000000');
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

it('uses one drawer for the current post and filters without removing the subtitle portal or timeline', () => {
  const viewer = read('components/app/cards/ShortsViewer.tsx');
  const feed = read('components/app/feeds/ScrollerFeed.tsx');
  expect(viewer).toContain('const menuOpen = shareSheetOpen || !!filtersOpen');
  expect(viewer).toContain('if (isLiveSlide) onFeedMenu();');
  expect(viewer).toContain('else setShareSheetOpen(true)');
  expect(viewer).toContain('shortEndedBlockedRef.current = menuOpen || showComments');
  expect(viewer).toContain('data-shorts-seek-slot');
  expect(viewer).toContain('phonePlayer || (!scrollerPost && !(side && isMobile))');
  expect(viewer).toMatch(/data-shorts-seek-slot[\s\S]*?data-shorts-tools[\s\S]*?data-shorts-time-slot[\s\S]*?data-shorts-caption-slot/);
  expect(viewer).toMatch(/data-slide-author[\s\S]*?isMobile && canFollow[\s\S]*?data-shorts-follow/);
  const slide = read('components/app/cards/VideoSlide.tsx');
  expect(slide).toContain('timeLayer && clipDuration > 0 && createPortal');
  expect(slide).toContain('Math.ceil((1 - fraction) * clipDuration)');
  expect(slide).toContain('onTimeTag?.(el.currentTime - clipOf(el).start)');
  expect(viewer).toContain("aria-label={t('videoPlayer.volume')} value={speakerSilent ? 0 : shortsVolume}");
  expect(viewer).toContain('filtersOpen || isLiveSlide ? feedOptions');
  expect(feed).toContain('feedOptions={options}');
  expect(feed).not.toContain('<dialog');
});

it('keeps the captions clear of the right rail in Scroller', () => {
  const css = read('styles/scroller.css');
  expect(css).toMatch(/\[data-scroller-caption\] \{\s+margin-right: 64px/);
  expect(css).toContain('[data-scroller-compact]');
  expect(css).toContain('var(--scroller-accent)');
});

it('keeps cast, download and remix off non-video posts with fallback video URLs', () => {
  const text = toReelShort({ tokenId: 42, postType: 'text', description: 'Two lines' }, 0);
  expect(text?.reelPost?.kind).toBe('text');
  expect(isVideoSlide(text)).toBe(false);
  const video = { tokenId: 43, postType: 'short', videoUrl: 'https://example.org/video.mp4' };
  expect(isVideoSlide(toReelShort(video, 0))).toBe(true);
  expect(isVideoSlide(toReelShort({ ...video, contentRating: 'mature' }, 0))).toBe(false);
  expect(isVideoSlide(toReelShort({ ...video, streamInfo: { isPayPerView: true } }, 0))).toBe(false);
  expect(isVideoSlide(toReelShort({ ...video, postType: 'feed-images', imageUrl: 'https://example.org/photo.jpg' }, 0))).toBe(false);
  const viewer = read('components/app/cards/ShortsViewer.tsx');
  expect(viewer).toContain('const playableVideo = isVideoSlide(currentShort)');
  expect(viewer).not.toContain('!!currentShort.videoUrl && !currentShort.imageUrls?.length');
});

it('carries Scroller through page controls and portal surfaces', () => {
  const css = read('styles/scroller.css');
  const light = css.split('html[data-theme="scroller"][data-system-tone="light"]:')[1];
  const plus = light.match(/\[data-bottom-nav\] \[data-nav-create\] > svg\s*\{([^}]*)\}/)?.[1] ?? '';
  expect(plus).toContain('color: var(--scroller-ink-on) !important');
  expect(plus).toContain('background: transparent !important');
  expect(plus).toContain('box-shadow: none !important');
  expect(light).toContain('[data-kit-island] > [data-nav-glass-backdrop] { --g-under: var(--scroller-panel); }');
  for (const marker of ['data-kit-section', 'data-menu-tile', 'data-chat-hold-sheet', 'data-theme-overlay', 'data-vaul-drawer', 'data-comment-tabs']) {
    expect(css).toContain(marker);
  }
  for (const name of ['sheet', 'dialog']) {
    expect(read('components/ui/' + name + '.tsx')).toContain('data-theme-overlay="' + name + '"');
  }
});

it('gives Scroller its own light mode and keeps the light toggle inside a theme', () => {
  expect(effectiveTheme(SCROLLER_LIGHT)).toBe('scroller');
  expect(isLightChoice(SCROLLER_LIGHT)).toBe(true);
  expect(LIGHT_PAIRS).toEqual({ system: 'system-light', minimal: 'light', scroller: 'scroller-light', immersive: 'immersive-light' });
  expect(read('styles/scroller.css')).toContain('html[data-theme="scroller"][data-system-tone="light"]');
  const toggle = read('hooks/use-theme-toggle.ts');
  expect(toggle).toContain('available');
  expect(toggle).not.toContain("'system-light'");
  expect(read('pages/app/SettingsPage.tsx')).toContain('{mode.available && (');
});

it('keeps Scroller search focus, follow states and horizontal tabs distinct', () => {
  const css = read('styles/scroller.css');
  expect(read('components/ui/tabs.tsx')).toContain('data-page-tabs');
  expect(css).toContain('[data-page-tabs][data-orientation="horizontal"]');
  expect(css).toContain('--search-depth-focus: inset 0 0 0 1px var(--scroller-accent)');
  expect(css).toContain('&[data-fc-follow]:enabled');
  expect(css).toContain('[data-on-media] *, [data-keep-dark], [data-keep-white], [data-media-tile]');
});

it('applies the phone layout choice without reserving a column for bottom actions', () => {
  const viewer = read('components/app/cards/ShortsViewer.tsx');
  expect(viewer).toContain("localStorage.setItem('shorts-button-position', next)");
  // Immersive keeps its own choice, on the side until the reader changes it.
  expect(viewer).toContain("localStorage.setItem('shorts-button-position-immersive', next)");
  expect(viewer).toContain("localStorage.getItem('shorts-button-position-immersive') !== 'bottom'");
  expect(viewer).toContain('data-scroller-rail={desktop || side ?');
  expect(viewer).toContain('data-scroller-compact={scrollerPost && side && !desktop');
  expect(read('styles/scroller.css')).toContain(':has([data-scroller-compact]) [data-scroller-caption]');
});

it('gives Scroller its own light mode and keeps the light toggle inside a theme', () => {
  expect(effectiveTheme(SCROLLER_LIGHT)).toBe('scroller');
  expect(isLightChoice(SCROLLER_LIGHT)).toBe(true);
  expect(LIGHT_PAIRS).toEqual({ system: 'system-light', minimal: 'light', scroller: 'scroller-light', immersive: 'immersive-light' });
  expect(read('styles/scroller.css')).toContain('html[data-theme="scroller"][data-system-tone="light"]');
  const toggle = read('hooks/use-theme-toggle.ts');
  expect(toggle).toContain('available');
  expect(toggle).not.toContain("'system-light'");
  expect(read('pages/app/SettingsPage.tsx')).toContain('{mode.available && (');
});

it('gives selectable preview themes the same localized badge and accessible status', () => {
  const picker = read('components/app/settings/ThemePreviewCard.tsx');
  expect(picker).toContain('isBuildingTheme(value) ? `${label}: ${previewLabel}` : label');
  expect(picker).toContain('>{previewLabel}</span>');
  expect(picker).not.toContain('settings.themeBuilding');
});

it('pairs selected filter ink with each chip and keeps Explore categories distinct', () => {
  const css = read('styles/scroller.css');
  const row = read('components/app/feeds/GlassFilterRow.tsx');
  expect(row).toContain('aria-pressed={isActive}');
  expect(row).toContain('data-filter-option');
  expect(css).toContain('[data-filter-option][aria-pressed="true"]');
  expect(css).toContain('[data-explore-category-underline]');
  expect(css).toContain('[data-kit-pill]:has([data-explore-pill-search])');
});

it('pages the desktop feed by keyboard and keeps the docked comments open between posts', () => {
  const viewer = read('components/app/cards/ShortsViewer.tsx');
  expect(viewer).toContain("e.key === 'ArrowDown' || e.key === 'PageDown'");
  expect(viewer).toContain("e.key === 'ArrowUp' || e.key === 'PageUp'");
  expect(viewer).toContain("e.key === 'm' || e.key === 'M'");
  expect(viewer).toContain("if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable) return;");
  expect(viewer).toContain('if (!keepCommentsRef.current) setShowComments(false);');
  expect(viewer).toContain('keepCommentsRef.current = desktopFeed;');
  expect(viewer).toContain('data-scroller-thread-open={desktopFeed && !immersiveReel && showComments');
  expect(viewer).toContain('data-im-thread={immersiveReel && desktopFeed && showComments');
  expect(viewer).toContain("t('comments.panelCount'");
  const css = read('styles/scroller.css');
  expect(css).toContain('[data-scroller-desktop][data-scroller-thread-open] { padding-right: calc(var(--pager-width) + var(--thread-width)); }');
  expect(css).toMatch(/\.scroller-thread \{\s+position: absolute;[^}]*left: calc\(100% \+ var\(--pager-width\)\)/);
  expect(css).toContain('@media (min-width: 768px) and (max-width: 1279px)');
  const en = JSON.parse(read('i18n/locales/en.json'));
  expect(en.comments.panelCount_other).toContain('{{formatted}}');
});

it('keeps one Live entry on desktop: the brand button, not a second rail link', () => {
  const feed = read('components/app/feeds/ScrollerFeed.tsx');
  expect(feed).toContain('{liveButton}');
  expect(feed).not.toContain('railLinks');
  expect(feed).toContain("{links.map(([path, Icon, label]) => <Link key={path} to={'/app/' + path} onClick={onClose}>");
});

it('moves the phone overlay with its own slide and gives photo songs the player row', () => {
  const viewer = read('components/app/cards/ShortsViewer.tsx');
  expect(viewer).toContain('data-shorts-overlay-slide');
  expect(viewer).toMatch(/<PagerSlide[^>]*?page=\{page\}[^>]*?data-shorts-overlay-slide[\s\S]*?style=\{\{ y: dragOffset \}\}[\s\S]*?phoneStack\(false\)/);
  expect(viewer).toContain('const phonePlayer = phoneVideo || (isMobile && photoSong)');
  expect(viewer).toContain('timeLayer={isActive && phonePlayer');
});

it('keeps one header across tab switches, with Following next to For You and Activity only on a second tap or hold', () => {
  const feed = read('components/app/feeds/ScrollerFeed.tsx');
  expect(feed).toContain('createPortal(header, host)');
  expect(feed).toContain('<HeaderSlot host={host}');
  expect(feed).not.toContain('scroller-activity-label');
  expect(feed).not.toContain('scroller-category-track');
  const row = feed.slice(feed.indexOf('const categories ='), feed.indexOf('const topRows ='));
  expect(row.indexOf("filters.following")).toBeLessThan(row.indexOf("filters.forYou"));
  expect(row.indexOf("filters.forYou")).toBeLessThan(row.indexOf('types.slice(1)'));
  expect(feed).toContain('HOLD_MS');
  expect(read('styles/scroller.css')).toContain('@keyframes scroller-enter-right');
});
