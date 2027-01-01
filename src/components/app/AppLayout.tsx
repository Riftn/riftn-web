import { useImmersiveViewerOpen } from '@/lib/immersive-viewer';
import { useTranslation as _useCopy } from 'react-i18next';
import { NotificationsDrawer } from './NotificationsDrawer';
import { MagneticDockEntry } from './MagneticDockEntry';
import React, { Suspense, useState, useEffect, useRef, useLayoutEffect, useSyncExternalStore, type ReactNode } from 'react';
import { hasEncoderLive, watchEncoderLive } from '@/lib/encoder-live';
import { Outlet, useLocation, useMatch, useNavigationType } from 'react-router-dom';
import { AppSidebar } from '@/lib/sidebar-code';
import { MobileHeader } from './navigation/MobileHeader';
import { useAuth } from '@/contexts/AuthContext';
import { MobileBottomNav } from '@/lib/bottom-nav-code';
import '@/styles/nav-gold.css';
import { PageIsland } from '@/components/app/page-kit/PageKit';
import { scrollerPageKey, scrollerPageLayout, scrollerPageWidth } from '@/lib/scroller-pages';
import { useOpenCreatePage } from '@/features/post/page/useOpenCreatePage';
import { useImmersiveShellDesktop, useIsDesktopViewport } from '@/hooks/use-is-desktop';

// The right rail (search, chat, trending, suggestions) renders only from lg up
// and already returned null below that — but as a static import its code sat
// in every phone's entry bundle. Lazy, and mounted only on a desktop viewport,
// so a phone never downloads it. Desktop kicks the fetch off here, at module
// evaluation, so the chunk is in flight before React mounts and the rail
// arrives a beat behind the rest of the shell instead of a round trip later.
import { isPhoneWelcome, supportsPhoneWelcome, isWelcomeFocused, useWelcomeFocus } from '@/hooks/use-welcome-focus';
import { HomeRightSidebarSkeleton } from './PageSkeletons';
const loadRightSidebar = () => import('./RightSidebar').then(m => ({ default: m.RightSidebar }));
const RightSidebar = React.lazy(loadRightSidebar);
// First-visit Home already reserves the covered rail. Leave its chat
// and discovery modules off the critical path until that rail is requested.
if (typeof window !== 'undefined' && window.matchMedia?.('(min-width: 1024px)').matches && !isWelcomeFocused()) {
  loadRightSidebar().catch(() => { /* React.lazy retries on render */ });
}

/**
 * Same width as the rail's root (RightSidebar.tsx: `w-72 xl:w-80`),
 * so the column layout is final from the first commit. With a null fallback
 * the middle column briefly took the rail's width too and snapped back when
 * the chunk landed — a visible jump of the welcome panel on every desktop
 * first visit, and Lighthouse desktop scored it as 0.125 of layout shift.
 */
// Draws the same rail skeleton as the boot HTML and the shell fallback, so
// the rail never blanks out between them and the real rail (it used to be an
// empty spacer here: skeleton → blank → skeleton-ish → real).
const RailPlaceholder = HomeRightSidebarSkeleton;

function BottomNavigation() {
  const desktop = useIsDesktopViewport();
  // Keep a composer opened on a narrow window alive when it is resized.
  const [mounted, setMounted] = useState(!desktop);
  useEffect(() => { if (!desktop) setMounted(true); }, [desktop]);
  return !desktop || mounted ? <Suspense fallback={null}><MobileBottomNav /></Suspense> : null;
}

function DesktopRightRail() {
  const waiting = useWelcomeFocus();
  const { pathname } = useLocation();
  const isDesktop = useIsDesktopViewport();
  // Reserve the column immediately on widening, even while React is
  // preparing the desktop rail in the background.
  const emptyRail = <div aria-hidden="true" className="hidden lg:block w-72 xl:w-80 shrink-0" />;
  if (!isDesktop) return emptyRail;
  if (waiting && pathname === '/') return <RailPlaceholder />;
  // The rail sits beside every page and draws the public chat, outside the
  // pages' own boundaries: a fault in it leaves this column empty, not the site.
  return (
    <ErrorBoundary label="RightRail" resetKey={pathname} fallback={emptyRail}>
      <Suspense fallback={<RailPlaceholder />}>
        <ProfileRimColors />
        <RightSidebar />
      </Suspense>
    </ErrorBoundary>
  );
}
import { StickyNavHideSync } from './StickyNavHideSync';
import { PillRouteMotion } from './PillRouteMotion';
import { GlobalDropZoneProvider, useGlobalDropZone } from '@/hooks/use-global-drop-zone';
// Direct import, NOT the '@/hooks' barrel: the barrel re-exports every hook
// (TV player, etc.), so importing it here would drag all of them — and their
// dependencies — into the eager entry bundle. This once cost 540 kB of hls.js.
import { RadioPlayerProvider } from '@/hooks/use-radio-player';
import { ActiveRadio, ActiveUpload, SignedInSession } from './SessionSurfaces';
import { CoinPlacementProvider } from '@/hooks/use-coin-placement';
import { SidebarCollapseProvider, useSidebarCollapse } from '@/contexts/SidebarCollapseContext';
import { AutoplayProvider } from '@/contexts/AutoplayContext';
import { AnimationsProvider } from '@/contexts/AnimationsContext';
import { ShortsEnabledProvider } from '@/contexts/ShortsEnabledContext';
import { OnboardingChecklistProvider } from '@/contexts/OnboardingChecklistContext';
import { PiPProvider } from '@/contexts/PiPContext';
import { ChartPiPProvider } from '@/contexts/ChartPiPContext';
import { FloatingPiPOverlay } from '@/components/app/tv/FloatingPiPOverlay';
import { useStoriesStore } from '@/store/storiesStore';
import { FloatingChartPiPOverlay } from '@/components/app/charts/FloatingChartPiPOverlay';
import { NewMemberRegistrar } from '@/components/app/NewMemberRegistrar';
// Lazy: both are self-timed prompts that open seconds after load at the
// earliest, so they have no business in the entry chunk.
const UserFeedbackSurvey = React.lazy(() =>
  import('@/components/app/UserFeedbackSurvey').then(m => ({ default: m.UserFeedbackSurvey }))
);
const ShippedFeatureNotificationModal = React.lazy(() =>
  import('@/components/app/ShippedFeatureNotificationModal').then(m => ({ default: m.ShippedFeatureNotificationModal }))
);
// Lazy: the post composer is heavy (media handling) and only needed when the
// user opens it. Create controls warm it on pointer/keyboard intent.
const PostModal = React.lazy(() =>
  import('@/features/post/PostModal').then(m => ({ default: m.PostModal }))
);
// Direct import, not the radio barrel — the barrel would drag the whole radio
// suite (fullscreen visualizer, station cards, …) into the always-mounted chunk.
// Lazy as well: it renders nothing until a station is playing, which takes a
// tap, so there is no reason to parse it before first paint.
const RadioMiniPlayer = React.lazy(() =>
  import('@/components/app/radio/RadioMiniPlayer').then(m => ({ default: m.RadioMiniPlayer }))
);
// Only fetched once a video post is actually being prepared.
const PostProcessingDock = React.lazy(() => import('@/components/app/PostProcessingDock'));
// The live you minimised: hls.js and the window only load once one is.
const LiveMiniPlayer = React.lazy(() => import('@/components/app/live/LiveMiniPlayer'));
import { useLiveMini } from '@/lib/live-mini';
import { StageMiniPlayer } from '@/components/app/spaces/StageMiniPlayer';
import { StoriesHost } from '@/components/app/stories/lazy-viewer';
import { StageRecordingMiniPlayer } from '@/components/app/stages/StageRecordingMiniPlayer';
import { useAudioPostPoppedOut } from '@/lib/audio-post-popout';
import { SinglePostPage } from '@/lib/preload-post-page';

// Mounted app-wide so a popped-out track survives navigation, but it renders
// nothing until somebody pops one out — and until then its panel and waveform
// were being parsed before first paint. Same treatment as the radio player's
// fullscreen visualiser: reached only once there is a track to show.
const AudioPostMiniPlayer = React.lazy(() =>
  import('@/components/app/audio/AudioPostMiniPlayer').then((m) => ({
    default: m.AudioPostMiniPlayer,
  })),
);
// Spotify's corner player, same gate: nothing loads until a Spotify card's
// Play is pressed.
const SpotifyMiniPlayer = React.lazy(() =>
  import('@/components/app/spotify/SpotifyMiniPlayer').then((m) => ({
    default: m.SpotifyMiniPlayer,
  })),
);
import { useSpotifyPlayer } from '@/lib/spotify-player';
import { AudioSpacesModal } from '@/components/app/spaces/AudioSpacesModal';
import { MinimizedAIChats } from '@/components/app/MinimizedAIChats';
import { DmDockMount } from '@/components/app/chat/DmDockMount';

import { PersistentPageCache, isCachedPageRoute } from './PersistentPageCache';
// Asked for beside this frame when the site opens on one of these pages (App.tsx).
export { preloadCachedPage } from './PersistentPageCache';
import { useOwnProfileUrl } from '@/hooks/use-own-profile-url';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { immersiveShortsEntry } from '@/lib/immersive-shorts';
import { isHomeFeedRoute } from '@/lib/home-routes';
import { useFeedWide, ImmersiveDesktopContext, ImmersiveTabletContext, useWidthColumns, type FeedViewMode } from '@/lib/feed-view-mode';
import { useAppTheme } from '@/contexts/ThemeContext';
import { immersiveDestination, immersivePath } from '@/lib/immersive-destinations';
import { compactGuide, readCompact } from '@/lib/immersive-guide';
import { ImmersiveSearchProvider } from './navigation/ImmersiveSearch';
import { useRetainedPost, type RetainedPostEntry } from '@/lib/retained-post-surface';
import { useQueryClient } from '@tanstack/react-query';
import { openedPostTokenId } from '@/lib/post-cache';
import { RetainedPostDock } from '@/components/app/feeds/RetainedPostSurface';
import { LiveRoomLoading, QuietPostLoading } from '@/components/app/QuietPostLoading';
import { opensLiveRoom } from '@/lib/live-room-route';
import '@/pages/app/watch-post.css';
import { getDocumentScrollTop, scrollDocumentTo } from '@/lib/document-scroll';
import { rememberScroll, restoreDocumentScroll, savedScroll } from '@/lib/back-scroll';
import { revealNavChrome } from '@/hooks/use-scroll-direction';
import { GlobalFeedNav } from './GlobalFeedNav';
import { ProfileRimColors } from './ProfileRimColors';
import { GlobalFeedNavProvider } from '@/contexts/GlobalFeedNavContext';
import { useFeedSwallowClip } from '@/hooks/use-feed-swallow-clip';
import { useStageAlerts } from '@/hooks/use-stage-alerts';
import { usePublicChatAlerts } from '@/hooks/use-public-chat-alerts';
import { usePublicChatReadSync } from '@/hooks/use-public-chat-unread';
import { cn } from '@/lib/utils';
import { KidsModeGate } from '@/components/app/KidsModeGate';
import { NewYearGate } from '@/components/app/new-year/NewYearGate';
import { XmasSnowGate } from '@/components/app/christmas/xmas-decor-lazy';
// "Show when I'm online" presence — mounted for the whole session so the
// green dot on Messages is right wherever this person is. Lazy: nothing on
// first paint needs it.
const OnlinePresenceHost = React.lazy(() => import('@/components/app/OnlinePresenceHost'));
// The shorts feed a phone opens by swiping up out of a fullscreen video. Lazy
// and mounted only from the first swipe on: the viewer and its five feed
// queries are nothing to anyone who never makes the gesture.
const BrainrotFeedHost = React.lazy(() => import('@/components/app/BrainrotFeedHost'));
// Only while a team member is helping run someone's account (lib/team-session.ts).
// Only after a refresh in the middle of a live.
const EncoderLiveHost = React.lazy(() => import('@/components/app/live/EncoderLiveHost'));
const LiveResumeHost = React.lazy(() => import('@/components/app/live/LiveResumeHost'));
const liveWasLeft = (() => { try { return !!sessionStorage.getItem('riftn.live-resume'); } catch { return false; } })();
// Something shared from another app into the installed site (lib/shared-in).
const SharedInHost = React.lazy(() => import('@/components/app/SharedInHost'));
const TeamSessionPill = React.lazy(() => import('@/components/app/TeamSessionPill'));
const teamSessionLive = (() => { try { return !!localStorage.getItem('dehub_team_session'); } catch { return false; } })();
import { useBrainrotEverOpened } from '@/lib/brainrot-feed';
import { wrapUpInApp } from '@/lib/year-wrap';
import { InAppShellContext } from './PageBonesLoader';


interface AppLayoutContentProps {
  children?: ReactNode;
}

// Session storage keys
const POST_OVERLAY_ORIGIN_KEY = 'post-overlay-origin';

// The home feed is reachable at /app and at the clean feed-tab URLs
// (/videos, /shorts) — all backed by the same cached HomePage. Layout that's
// specific to the home feed (full-bleed mosaic, collapsed-mode global nav)
// must treat all of them the same. The route list is shared with
// LiveNowBar and HomeFeed — see lib/home-routes.

// The post layer tracks <main>'s live box (the gap between the sidebars) via the
// CSS vars published below — the same ones the login modal centers against.
const POST_LAYER_LEFT = 'var(--app-feed-layer-left, var(--app-main-left, 0px))';
const POST_LAYER_WIDTH = 'var(--app-feed-layer-width, var(--app-main-width, 100%))';

function PostOverlayEffects({
  overlayRef,
  postId,
}: {
  overlayRef: React.RefObject<HTMLDivElement>;
  postId: string | null;
}) {
  // Render this AFTER the overlay element: refs attach in tree order during
  // the layout pass, so only a later sibling sees the element here.
  useFeedSwallowClip(overlayRef, '[data-feed-nav]', []);
  useLayoutEffect(() => {
    if (overlayRef.current) overlayRef.current.scrollTop = 0;
  }, [overlayRef, postId]);
  // The open post is its own scroller; the page under it is the feed. A wheel
  // over the side rails (chat, trending, ads) used to fall through to that
  // hidden feed, so nothing on screen moved. Hand it to the post instead,
  // unless something under the pointer can scroll on its own.
  useEffect(() => {
    const onWheel = (event: WheelEvent) => {
      const overlay = overlayRef.current;
      if (!overlay || event.defaultPrevented || event.ctrlKey || !event.deltaY) return;
      const target = event.target instanceof Element ? event.target : null;
      if (!target || overlay.contains(target) || target.closest('[role="dialog"], [data-radix-popper-content-wrapper]')) return;
      for (let el: Element | null = target; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
        if (/(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1) return;
      }
      event.preventDefault();
      const step = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? overlay.clientHeight : 1;
      overlay.scrollBy({ top: event.deltaY * step });
    };
    window.addEventListener('wheel', onWheel, { passive: false });
    return () => window.removeEventListener('wheel', onWheel);
  }, [overlayRef]);
  return null;
}

function PostOverlayLoading() {
  const { pathname, state } = useLocation();
  // A live shows the ring its room opens with, not a feed post's outline first.
  const live = opensLiveRoom(pathname, state);
  return (
    <>
      <div aria-hidden data-post-overlay-backdrop className="fixed top-0 bottom-0 z-10" style={{ left: POST_LAYER_LEFT, width: POST_LAYER_WIDTH }} />
      <div data-post-overlay aria-busy="true" className={cn('fixed top-0 bottom-0 z-10', live ? 'pt-14' : 'pt-28')} style={{ left: POST_LAYER_LEFT, width: POST_LAYER_WIDTH }}>
        {live ? <LiveRoomLoading /> : <QuietPostLoading />}
      </div>
    </>
  );
}

function RetainedPostOverlay({ entry }: { entry: RetainedPostEntry }) {
  const ref = useRef<HTMLDivElement>(null);
  return <>
    <div aria-hidden data-post-overlay-backdrop className="fixed top-0 bottom-0 z-10" style={{ left: POST_LAYER_LEFT, width: POST_LAYER_WIDTH }} />
    <div ref={ref} data-post-overlay data-scroll-nav-source className="fixed top-0 bottom-0 z-10 overflow-y-auto overscroll-contain"
      style={{ left: POST_LAYER_LEFT, width: POST_LAYER_WIDTH, WebkitOverflowScrolling: 'touch' }}>
      <div data-post-rise className="pt-24 lg:pt-14 px-2 sm:px-3 pb-24">
        <RetainedPostDock entry={entry} />
        {/* The existing card is already visible; only its optional details await code/data. */}
        <ErrorBoundary compact resetKey={entry.id} label="Post">
          <Suspense fallback={null}><SinglePostPage inOverlay detailsOnly /></Suspense>
        </ErrorBoundary>
      </div>
    </div>
    {/* After the scroller, never inside or before it: React attaches a ref in
        the same pass that runs layout effects, in tree order, so an earlier
        sibling or a child sees this ref as null and the pill clip never
        attached (posts slid up past the pill on every canvas theme). */}
    <PostOverlayEffects overlayRef={ref} postId={entry.id} />
  </>;
}

// Reserve the same space as the saved guide before its lazy chunk arrives.
function ImmersiveGuideSpace() {
  const { pathname, search } = useLocation();
  const compact = compactGuide(readCompact(), window.innerWidth < 1312, immersivePath(pathname), search);
  return <div aria-hidden="true" className={compact ? 'w-[72px] shrink-0' : 'w-[240px] shrink-0'} />;
}

// Menu visibility is local to the sidebar. Keep its urgent updates out of
// the layout that owns the active route, retained pages and post overlays.
const SidebarHost = React.memo(function SidebarHost() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [phoneGuest] = useState(isPhoneWelcome);
  const { isAuthenticated } = useAuth();
  const { theme, themeChoice } = useAppTheme();
  const desktop = useIsDesktopViewport();
  const { isCollapsed } = useSidebarCollapse();
  // Standard guests open sign-in directly. Keep the header usable without
  // downloading the desktop rail, account menu and search registry.
  const viewerOpen = useImmersiveViewerOpen();
  if (viewerOpen && theme === 'immersive') return null;
  const header = <MobileHeader isOpen={false} onOpenChange={setSidebarOpen}>{null}</MobileHeader>;
  if (phoneGuest && !desktop && !isAuthenticated && !sidebarOpen &&
      supportsPhoneWelcome(theme) && themeChoice !== 'colourful') return header;
  const fallback = desktop && theme === 'immersive' ? <ImmersiveGuideSpace /> :
    desktop && theme === 'scroller' ? <div aria-hidden="true" className="scroller-menu-host" /> : desktop
    ? <div aria-hidden="true" className={isCollapsed ? 'w-[68px] shrink-0' : 'w-[231px] shrink-0'} />
    : header;
  return <Suspense fallback={fallback}><AppSidebar isOpen={sidebarOpen} onOpenChange={setSidebarOpen} /></Suspense>;
});

const ImmersiveShorts = React.lazy(() => import('./feeds/ShortsFeed').then(module => ({ default: module.ImmersiveShorts })));

function AppLayoutContent({ children }: AppLayoutContentProps) {
  const { t: _copy } = _useCopy();
  const { isPostModalOpen, closePostModal, pendingFiles, clearPendingFiles, initialText, clearInitialText, initialCategory, clearInitialCategory, initialSound, clearInitialSound, openPostModal } = useGlobalDropZone();

  // A post written somewhere on this origin that has no composer of its own —
  // today that is Trenchstar opened straight at /trenchstar-game/, where the
  // game IS dehub.io but is not this React app and so cannot reach the modal.
  // It leaves the draft here and sends the tab to /app.
  //
  // In the ARCADE the same desk goes through the postMessage bridge instead:
  // that frame is an opaque origin, so it has no localStorage of ours to
  // write to, which is the whole reason the bridge exists.
  //
  // Only a fresh handoff counts. A draft that has sat in storage since some
  // other day must not ambush somebody with a composer they did not ask for.
  useEffect(() => {
    const KEY = 'dehub.compose.draft';
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(KEY);
      if (raw) localStorage.removeItem(KEY);
    } catch {
      return;
    }
    if (!raw) return;
    try {
      const draft = JSON.parse(raw) as { text?: unknown; at?: unknown };
      const text = typeof draft?.text === 'string' ? draft.text.slice(0, 500).trim() : '';
      const at = typeof draft?.at === 'number' ? draft.at : 0;
      if (text && Date.now() - at < 120_000) openPostModal(text);
    } catch {
      // Unparseable is nothing to act on, and it has already been cleared.
    }
  }, [openPostModal]);

  // PostModal mounts on first open, then stays mounted so its close animation
  // isn't cut short. Create controls and post cards warm their chunks on intent.
  const [postModalMounted, setPostModalMounted] = useState(false);
  useEffect(() => {
    if (isPostModalOpen) setPostModalMounted(true);
  }, [isPostModalOpen]);
  const { isCollapsed } = useSidebarCollapse();
  // Before any route matching below: /<your username> is your cached profile.
  useOwnProfileUrl();
  const location = useLocation();
  const queryClient = useQueryClient();
  const navigationType = useNavigationType();
  const mainRef = useRef<HTMLElement | null>(null);
  // Gate for the corner player's chunk — see its lazy import above.
  const hasPoppedOutAudio = useAudioPostPoppedOut();
  const spotifyOpen = useSpotifyPlayer().current !== null;
  const liveMiniOpen = useLiveMini() !== null;
  const encoderLive = useSyncExternalStore(watchEncoderLive, hasEncoderLive, () => false);
  const brainrotOpened = useBrainrotEverOpened();
  const storiesMounted = useStoriesStore(st => st.mounted);

  // "A stage you set a reminder for is starting soon / just started" — announced
  // wherever you are in the app, so it mounts with the shell rather than on the
  // stages page.
  useStageAlerts();

  // Public chat is opt-in and rate-limited by the reader — see the hook. Same
  // reason as the stage alerts above: it has to reach you wherever you are,
  // not only on the page that owns the feature.
  usePublicChatAlerts();
  usePublicChatReadSync();

  // Expose the middle panel's live bounds (the gap between the left/right
  // sidebars) as CSS vars so anything mounted outside AppLayout — the login
  // modal, login-flow toasts — can center itself in that zone instead of
  // the full viewport. Re-measured on every route and collapse change: the
  // ResizeObserver alone missed the width change a route like /dex makes to
  // <main>, so one visit left every sheet at the terminal's width until a
  // window resize. Vars are removed on unmount so they don't go stale on routes
  // without this layout (those fall back to viewport-wide CSS defaults).
  //
  // The trading terminal drops the right rail and widens the shell to 112rem,
  // so its <main> is most of the screen. Sheets and the login modal must not
  // follow it — they keep the column every other page has, centred where the
  // terminal's <main> sits: the 80rem shell minus the left sidebar and the
  // rail width for the current breakpoint (RightSidebar: w-72 xl:w-80).
  const sharedInWaiting = /[?&]sharedIn=/.test(location.search);
  const isWideMainRoute = location.pathname === '/dex' || location.pathname.startsWith('/dex/') || location.pathname === '/nftmarket' || location.pathname === '/app/nftmarket' || location.pathname === '/tv' || location.pathname === '/app/tv';
  // Books supplies its own right rail inside the standard shell.
  const isBooksRoute = /^\/(?:app\/)?(?:books|book\/[^/]+)\/?$/.test(location.pathname);
  // Stores, Ads and Careers use the whole width, with no right rail.
  const isShowroomRoute = /^\/(?:app\/)?(?:stores|ads|jobs|careers)(?:\/|$)/.test(location.pathname);
  // The Arcade street runs from the menu to the far edge of the screen.
  const isArcadeRoute = /^\/(?:app\/)?arcade\/?$/.test(location.pathname);
  // Avoid inheriting resize-driven variables through every feed card. One
  // rule also covers portals and overlays opened after the last resize.
  const boundsStyle = useRef<CSSStyleDeclaration | null>(null);
  useLayoutEffect(() => {
    const tag = document.createElement('style');
    tag.textContent = '.app-column-bounds, [data-post-overlay], [data-post-overlay-backdrop], [data-processing-dock-anchor], .signin-rift__stage {}';
    document.head.appendChild(tag);
    boundsStyle.current = (tag.sheet?.cssRules[0] as CSSStyleRule | undefined)?.style ?? null;
    return () => {
      boundsStyle.current = null;
      tag.remove();
    };
  }, []);
  // Disable browser's automatic scroll restoration globally
  useEffect(() => {
    if ('scrollRestoration' in history) {
      history.scrollRestoration = 'manual';
    }
  }, []);

  // Expose sidebar collapsed state on <html> for CSS theming (e.g., minimal mode grid)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-sidebar-collapsed', isCollapsed ? 'true' : 'false');
  }, [isCollapsed]);
  
  // Track if we're on a post overlay route
  const { theme } = useAppTheme();
  const desktop = useImmersiveShellDesktop(theme === 'immersive');
  // Immersive on a computer: the composer is a page, so opening it goes there.
  const openCreatePage = useOpenCreatePage();
  useEffect(() => {
    if (desktop && isPostModalOpen && document.querySelector('[data-im-guide]')) openCreatePage();
    // Only when it opens: leaving the page closes it (see PostModal).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [desktop, isPostModalOpen]);
  const shortsEntry = immersiveShortsEntry(theme, location.pathname, location.search);
  const imPath = theme === 'immersive' ? immersivePath(location.pathname) : '/';
  const destination = React.useMemo(() => immersiveDestination(imPath), [imPath]);
  const postMatch = useMatch('/app/post/:postId');
  const videoMatch = useMatch('/app/video/:tokenId');
  const shortPost = useMatch('/post/:postId');
  const shortVideo = useMatch('/video/:tokenId');
  // A shared link starts on a short address (/post/1) and only becomes /app/post/…
  // once the post is there. Its pill belongs on the page from the start, or it
  // pushes the post down when the address changes.
  const isPostRoute = !!(postMatch || videoMatch || shortPost || shortVideo || /^\/posts\/[^/]+$/.test(location.pathname));
  
  // Detect if this post was opened from the feed (overlay mode)
  const routeState = location.state as { fromFeed?: boolean } | null;
  const isFromFeed = !!routeState?.fromFeed;
  const isOverlayPost = isPostRoute && isFromFeed;
  
  // Track if we came from home page (for overlay behavior)
  const [cameFromHome, setCameFromHome] = useState(() => {
    return sessionStorage.getItem(POST_OVERLAY_ORIGIN_KEY) === 'home';
  });
  const prevPathRef = useRef<string | null>(null);

  // Remember whether the open post was reached from the home feed, and forget it
  // as soon as the user leaves the home↔post pair. Marking the origin is what
  // decides between the overlay (home stays mounted and visible underneath) and
  // a standalone post page, so a stale marker would stack home behind posts
  // opened from a profile or a community.
  //
  // There is deliberately no scroll bookkeeping here any more. The overlay is a
  // fixed layer with its own scroller (see below), so opening a post never moves
  // the feed's scroll position and there is nothing to save or restore — the feed
  // is simply still where the user left it when the overlay closes. The old
  // save/restore pair fought the browser with three rAFs, six timeouts and a
  // MutationObserver over the whole body for a full second after every back
  // navigation, which is what made returning to the feed lurch.
  useEffect(() => {
    const currentPath = location.pathname;
    const prevPath = prevPathRef.current;
    prevPathRef.current = currentPath;

    if (isPostRoute && isHomeFeedRoute(prevPath)) {
      setCameFromHome(true);
      sessionStorage.setItem(POST_OVERLAY_ORIGIN_KEY, 'home');
      return;
    }
    if (!isPostRoute && !isHomeFeedRoute(currentPath)) {
      setCameFromHome(false);
      sessionStorage.removeItem(POST_OVERLAY_ORIGIN_KEY);
    }
  }, [location.pathname, isPostRoute]);

  // Scroll to top when navigating between cached pages (not the home feed,
  // which keeps its position). `window.scrollTo` alone is a no-op in this app —
  // body is the scrolling element — hence the shared helper.
  //
  // Layout effect, not an effect: an effect runs after paint, so the incoming
  // page rendered one frame at the outgoing page's scroll offset and only then
  // snapped to the top. That single frame is the lurch people read as the app
  // stuttering on every navigation.
  // The feed hides with display:none behind a profile or any other page, so
  // the document loses its height and the scroll offset goes with it. Back
  // used to land at the top of the feed. Keep the last offset the reader
  // scrolled to and put it back, before paint, when the feed shows again.
  // (A post opened from the feed is an overlay over a still-visible feed and
  // never touches this offset.)
  const onHomeFeed = isHomeFeedRoute(location.pathname);
  const homeScrollTopRef = useRef(0);
  useEffect(() => {
    if (!onHomeFeed) return;
    // The URL moves on the tap, before this listener is removed, and the page
    // that replaces the feed can clamp the scroll on its way in.
    const save = (event: Event) => {
      if (event.target !== document && event.target !== document.body && event.target !== document.documentElement) return;
      if (isHomeFeedRoute(window.location.pathname)) homeScrollTopRef.current = getDocumentScrollTop();
    };
    document.addEventListener('scroll', save, { capture: true, passive: true });
    return () => document.removeEventListener('scroll', save, { capture: true });
  }, [onHomeFeed]);
  // Every history entry keeps its own scroll offset (lib/back-scroll), so
  // Back lands where the reader left that page: the feed under a post they
  // opened, a profile grid, Explore, a standalone post. Only the document
  // scroller counts; the post overlay and other inner scrollers own theirs.
  const scrollEntryKeyRef = useRef(location.key);
  useEffect(() => {
    const save = (e: Event) => {
      const t = e.target;
      if (t !== document && t !== document.body && t !== document.documentElement) return;
      rememberScroll(scrollEntryKeyRef.current, getDocumentScrollTop());
    };
    document.addEventListener('scroll', save, { capture: true, passive: true });
    return () => document.removeEventListener('scroll', save, { capture: true });
  }, []);

  const prevScrollPathRef = useRef(location.pathname);
  useLayoutEffect(() => {
    if (scrollEntryKeyRef.current === location.key) return;
    scrollEntryKeyRef.current = location.key;
    const prev = prevScrollPathRef.current;
    const curr = location.pathname;
    prevScrollPathRef.current = curr;

    // Arriving on a page always shows the header, bottom nav and page pill
    // (phones only): Back or a swipe back to the feed after a profile used to
    // keep them hidden from the scroll on the page you left. A query-only
    // push or replace (a feed filter, a picture id) is the same page.
    if (prev !== curr || navigationType === 'POP') revealNavChrome();

    // The overlay is its own scroller: never move the feed beneath it.
    if (showHomePagePersisted) return;

    // Back / Forward to an entry we have seen: put it back where it was.
    const saved = savedScroll(location.key);
    if (saved !== undefined) return restoreDocumentScroll(saved);

    // A fresh visit to the feed (Home tab, logo): the feed hides with
    // display:none behind other pages and loses its offset, so put back the
    // last place the reader scrolled it to.
    if (onHomeFeed) {
      if (isHomeFeedRoute(prev)) return;
      const top = homeScrollTopRef.current;
      return restoreDocumentScroll(top);
    }

    // A fresh visit to any other kept-alive page starts at its top, before
    // paint (an effect would show one frame at the old offset first).
    if (prev !== curr && isCachedPageRoute(curr)) {
      scrollDocumentTo(0);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per history entry
  }, [location.key]);


  
  const navigatingFromHomeToPost = isPostRoute && isHomeFeedRoute(prevPathRef.current);
  // Only persist home behind the post when navigation actually originated from home.
  // Posts opened from communities/profiles/explore must not stack home underneath.
  const cameFromHomeOverlay = sessionStorage.getItem(POST_OVERLAY_ORIGIN_KEY) === 'home';
  const showHomePagePersisted = isPostRoute && !!(postMatch || videoMatch) && isFromFeed && (navigatingFromHomeToPost || cameFromHomeOverlay || cameFromHome);
  // The feed drawn Wide or Grid (any tab) reads like a video site: the right
  // rail steps aside and the shell opens to the full width. Kept while a post
  // opened from that feed sits on top, so the feed behind it never re-lays out.
  const feedWide = useFeedWide();
  const [desktopMode, setDesktopMode] = useState<FeedViewMode>('list');
  // The guide and toolbar belong to the entire desktop app, including cached pages.
  const immersive = React.useMemo(() => theme === 'immersive' && desktop
    ? { mode: desktopMode, select: setDesktopMode, post: isPostRoute }
    : null, [theme, desktop, desktopMode, isPostRoute]);
  const tabletWidth = useWidthColumns(width => width >= 640 && width < 1024 ? 1 : 0);
  const tablet = React.useMemo(() => theme === 'immersive' && tabletWidth
    ? { mode: desktopMode, select: setDesktopMode } : null, [theme, tabletWidth, desktopMode]);
  // Scroller draws every desktop page in the full window beside its own menu.
  const scrollerShell = useImmersiveShellDesktop(theme === 'scroller');
  const feedWideShell = !!immersive || scrollerShell || (!!tablet && onHomeFeed) || (feedWide && (isHomeFeedRoute(location.pathname) || showHomePagePersisted));

  const hideFeedRail = !!shortsEntry || isWideMainRoute || isBooksRoute || isShowroomRoute || isArcadeRoute || feedWideShell;

  // A Wide/Grid feed widens <main> the same way: sheets, the login modal and
  // dialogs keep the normal column width, centred on the feed.
  useLayoutEffect(() => {
    const mainEl = mainRef.current;
    if (!mainEl || typeof ResizeObserver === 'undefined') return;

    const root = boundsStyle.current;
    if (!root) return;
    const standardColumnWidth = (rect: DOMRect) => {
      const shell = Math.min(window.innerWidth, 1280);
      const sidebar = rect.left - (mainEl.parentElement?.getBoundingClientRect().left ?? 0);
      const w = window.innerWidth;
      const rail = w >= 1280 ? 320 : w >= 1024 ? 288 : 0;
      return Math.max(0, shell - sidebar - rail);
    };
    // Only invalidate overlays when their bounds change.
    const write = (name: string, value: string) => {
      if (root.getPropertyValue(name) !== value) root.setProperty(name, value);
    };
    let panelWidth = -1;
    let viewportWidth = -1;
    const updateBounds = (entries: ResizeObserverEntry[]) => {
      // The narrow Home shell fills the viewport. The overlay defaults are
      // already correct there. The observer supplies both widths without
      // forcing another layout after the navigation has updated its styles.
      for (const entry of entries) {
        if (entry.target === mainEl) panelWidth = entry.borderBoxSize?.[0]?.inlineSize ?? -1;
        if (entry.target === document.documentElement) viewportWidth = entry.contentRect.width;
      }
      if (!hideFeedRail && location.pathname === '/' && viewportWidth > 0 && viewportWidth < 768 &&
          panelWidth === viewportWidth && isPhoneWelcome()) {
        if (root.length) root.cssText = '';
        return;
      }
      const rect = mainEl.getBoundingClientRect();
      const width = hideFeedRail ? Math.min(rect.width, standardColumnWidth(rect)) : rect.width;
      const left = isBooksRoute && !feedWideShell ? rect.left : rect.left + (rect.width - width) / 2;
      write('--app-main-left', `${left}px`);
      write('--app-main-width', `${width}px`);
      write('--app-main-center-x', `${left + width / 2}px`);
      // The post layer opened from a Wide feed covers the feed's full width,
      // so the feed behind it never shows at the sides.
      if (feedWideShell) {
        write('--app-feed-layer-left', `${rect.left}px`);
        write('--app-feed-layer-width', `${rect.width}px`);
      } else {
        root.removeProperty('--app-feed-layer-left');
        root.removeProperty('--app-feed-layer-width');
      }
    };

    // ResizeObserver supplies the initial size before paint after layout.
    const observer = new ResizeObserver(updateBounds);
    observer.observe(mainEl);
    // A centered column can move without changing its own width.
    observer.observe(document.documentElement);
    return () => {
      observer.disconnect();
    };
  }, [location.pathname, isCollapsed, feedWideShell]);

  // Swallow the post overlay (post card + related feed) at the home nav pill's
  // top edge under the glass themes — the pill peeks above this overlay, so its
  // content must cut off there just like the home feed does. Re-attaches when
  // the overlay mounts/unmounts. No-op when no pill is visible (mobile drawer /
  // standalone post route).
  const postOverlayRef = useRef<HTMLDivElement>(null);

  // The overlay is its own scroll container, so it opens at the top by
  // construction — no scroll-to-top race, and the feed's own scroll offset is
  // never touched. Post → post (a related video, a quoted post) reuses the same
  // layer, so reset it explicitly there, before paint.
  const overlayPostId = postMatch?.params.postId ?? videoMatch?.params.tokenId ?? shortPost?.params.postId ?? shortVideo?.params.tokenId ?? null;
  const retainedPost = useRetainedPost(overlayPostId);
  // Players are kept by token id, but a post opens at its readable address.
  // The feed saves which id that is before it navigates.
  const overlayMediaKey = openedPostTokenId(queryClient, overlayPostId);

  const isCached = isCachedPageRoute(location.pathname);
  // Messages owns its viewport and scrollable nav clearance, both for the
  // inbox and open chats. Outer padding would add a dead band below it.
  const isMessagesRoute = location.pathname === '/app/messages' || imPath === '/messages';
  // Dynamic routes: post overlay, single post, post info, or username profiles
  const isDynamicRoute = !shortsEntry && !isCached && !showHomePagePersisted;

  return (
    <div id="app-root" className="min-h-screen bg-black text-white overflow-x-clip">
      <NewYearGate />
      <ImmersiveDesktopContext.Provider value={immersive}>
      <ImmersiveTabletContext.Provider value={tablet}>
      <ImmersiveSearchProvider path={desktop && destination && !onHomeFeed ? imPath : undefined}>
      <div
        data-app-columns
        data-immersive-desktop={immersive?.mode}
        data-im-layout={destination?.layout}
        data-im-path={destination ? imPath.split('/')[1] : undefined}
        data-no-right-rail={hideFeedRail || undefined}
        data-scroller-shell={scrollerShell && !isHomeFeedRoute(location.pathname) ? scrollerPageLayout(location.pathname) : undefined}
        data-scroller-page={scrollerShell ? scrollerPageKey(location.pathname) : undefined}
        data-scroller-width={scrollerShell ? scrollerPageWidth(location.pathname) : undefined}
        className="flex w-full relative min-h-screen mx-auto"
        style={{
          // Full-bleed width only where the mosaic uses it (home feed).
          // Other pages keep the readable 80rem cap even when collapsed,
          // so long-form content doesn't stretch across ultrawide screens.
          //
          // Deliberately not transitioned. This carried
          // `transition-[max-width] duration-500`, and max-width is a layout
          // property: with the sidebar collapsed, every trip on or off the home
          // feed relaid out the whole visible page on every frame for half a
          // second — during the navigation that most needs to feel immediate.
          // `will-change` could not help either, since the property is not
          // compositable. The width now changes on the same frame as the route.
          maxWidth: immersive ? '100%' : isWideMainRoute ? '112rem' : feedWideShell || isArcadeRoute || (isCollapsed && (isHomeFeedRoute(location.pathname) || showHomePagePersisted)) ? '100%' : '80rem',
        }}
      >
        {!shortsEntry && <SidebarHost />}
        
         <main ref={mainRef} data-main-panel
          data-immersive-page={theme === 'immersive' && !onHomeFeed && !isPostRoute ? (isWideMainRoute ? 'wide' : 'standard') : undefined}
          data-post-route={isPostRoute ? '' : undefined} className={cn(
          "flex-1 min-h-screen lg:pt-0 lg:pb-0 min-w-0 w-full bg-black pt-11 relative",
          isMessagesRoute ? "pb-0" : "pb-16"
         )}>
          <GlobalFeedNavProvider>
            {/* Global feed nav — only shown on the home feed in collapsed mode.
                Rendered directly in <main>'s flow (no height-clamped wrapper) so
                its own `sticky top-0` pins to the viewport top and the feed
                scrolls cleanly behind its opaque bar, clipped at its bottom edge.
                A shorter sticky wrapper would bound the sticky travel and let the
                bar slide up instead of clipping. isCollapsed is desktop-only, so
                on mobile/tablet the home page's own tab bar shows instead. */}
            {(() => {
              if (theme === 'immersive') return null;
              const isHome = isHomeFeedRoute(location.pathname);
              if (isHome && isCollapsed) return <GlobalFeedNav />;
              // Directly-loaded post/video pages have no home feed mounted
              // underneath to supply the top pill, so render the shared feed nav
              // here (post variant) as their top chrome. Suppressed for the
              // from-feed overlay, which already shows the home pill above.
              if (isPostRoute && !showHomePagePersisted) return theme === 'scroller'
                ? <PageIsland back title={_copy('scrollerMenu.post', { defaultValue: 'Post' })} className="scroller-post-heading" />
                : <GlobalFeedNav postPage />;
              return null;
            })()}

            {/* Persistent page cache — all visited pages stay mounted */}
            {shortsEntry && <Suspense fallback={<div data-im-reel-loading aria-busy="true" />}>
              <ImmersiveShorts key={location.key} requested={shortsEntry.id} />
            </Suspense>}
            <PersistentPageCache
              suspendPages={!!shortsEntry}
              keepHomeVisible={showHomePagePersisted}
              overlayKey={overlayMediaKey}
              retainedPostKey={showHomePagePersisted && retainedPost ? overlayPostId : null}
            />
          </GlobalFeedNavProvider>
          
          {/* Post overlay — renders on top when viewing a post from home. The
              home page's sticky tab bar peeks above it (z-110 vs z-10) and its
              toggle swaps to a back button, which is what makes the transition
              feel seamless.

              This element IS the post view — a fixed layer pinned over the middle
              column with its own scroller. That is the whole trick. An in-flow
              (or absolutely positioned) overlay shares the page scroller with the
              feed mounted underneath it, so it opened at whatever offset the feed
              happened to be at and only snapped to the top afterwards — when a
              scroll-to-top fired at all. Owning the scroll means the post is at
              its top on the first paint, and the feed's position survives
              untouched for the trip back.

              It reaches to `top-0`, under the mobile header rather than below it:
              that header is translucent glass, so whatever sits beneath shows
              through it, and while you are reading a post that has to be the post
              — starting the layer at `top-11` left the home feed's text bleeding
              through the header. The post's own clearance padding keeps its
              content below the nav pill, and scrolling slides it under the glass
              exactly like the feed does. */}
          {showHomePagePersisted && retainedPost && <RetainedPostOverlay entry={retainedPost} />}
          {showHomePagePersisted && !retainedPost && (
            <Suspense fallback={<PostOverlayLoading />}>
              {/* Backing for the post layer, deliberately a separate element from
                  the scroller: the swallow clip cuts the scroller at the nav
                  pill's top edge, and a clipped background takes its fill with
                  it — leaving the feed visible through the translucent header
                  above the pill.

                  It is needed on every theme. The home feed stays MOUNTED AND
                  VISIBLE underneath (PersistentPageCache keeps it that way so its
                  sticky tab bar holds position), and it cannot be hidden with
                  CSS: feed thumbnails carry `transition-all`, and a running CSS
                  transition outranks even an `!important` visibility:hidden, so
                  one thumbnail always survives the hide and floats over the post.

                  NO COLOUR CLASS HERE — this is load-bearing. It shipped as
                  `bg-black`, which every theme's untagged-slab safety net matches
                  on `[class*='bg-black']`; those nets are scoped under #app-root,
                  so they carry an id and beat any plain re-declaration no matter
                  how many !importants it has. That turned this element — `fixed`,
                  full height, sized to the middle column — into a full-height
                  frosted panel behind the whole dedicated post page. The colour
                  now comes from `background-color: inherit` in index.css, which
                  resolves to <main>'s own background: black on the opaque themes,
                  paper on light, transparent on every canvas theme, automatically
                  and with no per-theme rule. Nothing class-based means no net can
                  ever match it again. */}
              <div
                aria-hidden
                data-post-overlay-backdrop
                className="fixed top-0 bottom-0 z-10"
                style={{ left: POST_LAYER_LEFT, width: POST_LAYER_WIDTH }}
              />
              <div
                ref={postOverlayRef}
                data-post-overlay
                // This layer, not the document, is what moves while a post is
                // open — the tag is what lets the mobile header and the sticky
                // pills ride its scroll (see use-scroll-direction).
                data-scroll-nav-source
                className="fixed top-0 bottom-0 z-10 overflow-y-auto overscroll-contain"
                style={{
                  left: POST_LAYER_LEFT,
                  width: POST_LAYER_WIDTH,
                  WebkitOverflowScrolling: 'touch',
                }}
              >
                <ErrorBoundary compact resetKey={location.pathname} label={_copy("copy.a5554622c655", { defaultValue: "Post" })}>
                  <SinglePostPage inOverlay />
                </ErrorBoundary>
              </div>
              {/* After the scroller so its ref is attached when the clip reads it. */}
              <PostOverlayEffects overlayRef={postOverlayRef} postId={overlayPostId} />
            </Suspense>
          )}

          {/* Dynamic routes (post pages, username profiles, etc.) use Outlet.
              These render OUTSIDE PersistentPageCache's per-page boundaries, so
              they get their own contained boundary — a throw while flicking
              through profile tabs must not white-screen the whole app, and
              resetKey=pathname lets it self-heal on the next navigation. */}
          {isDynamicRoute && (
            <ErrorBoundary compact resetKey={location.pathname}>
              <InAppShellContext.Provider value>{children || <Outlet />}</InAppShellContext.Provider>
            </ErrorBoundary>
          )}
        </main>

        {!hideFeedRail && <DesktopRightRail />}
      </div>
      </ImmersiveSearchProvider>
      </ImmersiveTabletContext.Provider>
      </ImmersiveDesktopContext.Provider>
      
      <NotificationsDrawer />
      <MagneticDockEntry />
      <BottomNavigation />
      {/* Slides each page's sticky nav pill away with the header and bottom
          nav — one subscription for the whole app, applied in CSS. */}
      <StickyNavHideSync />
      <PillRouteMotion />

      <ActiveRadio>
        <RadioMiniPlayer />
      </ActiveRadio>
      <StageMiniPlayer />
      <StageRecordingMiniPlayer />
      <ActiveUpload>
        <PostProcessingDock />
      </ActiveUpload>
      {hasPoppedOutAudio && (
        <Suspense fallback={null}>
          <AudioPostMiniPlayer />
        </Suspense>
      )}
      {spotifyOpen && (
        <Suspense fallback={null}>
          <SpotifyMiniPlayer />
        </Suspense>
      )}
      {liveMiniOpen && (
        <Suspense fallback={null}>
          <LiveMiniPlayer />
        </Suspense>
      )}
      <AudioSpacesModal />
      <MinimizedAIChats />
      {/* DMs opened from a profile, a listing or a share sheet dock here
          instead of navigating the reader off the page. */}
      <DmDockMount />
      <SignedInSession>
        <OnlinePresenceHost />
      </SignedInSession>
      {encoderLive && (
        <Suspense fallback={null}>
          <EncoderLiveHost />
        </Suspense>
      )}
      {liveWasLeft && (
        <Suspense fallback={null}>
          <LiveResumeHost />
        </Suspense>
      )}
      {teamSessionLive && (
        <Suspense fallback={null}>
          <TeamSessionPill />
        </Suspense>
      )}
      {brainrotOpened && (
        <Suspense fallback={null}>
          <BrainrotFeedHost />
        </Suspense>
      )}
      {storiesMounted && (
        <Suspense fallback={null}>
          <StoriesHost />
        </Suspense>
      )}
      
      {sharedInWaiting && (
        <Suspense fallback={null}>
          <SharedInHost />
        </Suspense>
      )}

      {postModalMounted && (
        <Suspense fallback={null}>
          <PostModal
            isOpen={isPostModalOpen}
            onClose={() => { closePostModal(); clearInitialText(); clearInitialCategory(); clearInitialSound(); }}
            initialFiles={pendingFiles}
            onFilesProcessed={clearPendingFiles}
            initialText={initialText}
            initialCategory={initialCategory}
            initialSound={initialSound}
          />
        </Suspense>
      )}
    </div>
  );
}

interface AppLayoutProps {
  children?: ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  return (
    <SidebarCollapseProvider>
      <AutoplayProvider>
        <AnimationsProvider>
          <ShortsEnabledProvider>
            <PiPProvider>
              <ChartPiPProvider>
                <RadioPlayerProvider>
                  <CoinPlacementProvider>
                    <GlobalDropZoneProvider>
                     {/* Inside the drop zone provider so the guided checklist's
                         "make your first post" step can open the composer, and
                         above the layout content so the rail bento, the
                         settings row and the profile chip all read one copy of
                         the progress row. */}
                     <OnboardingChecklistProvider>
                      {/* Inside the layout rather than around it, so the gate
                          sits under the router and can read the location — and
                          so the chrome is already mounted when it redirects,
                          which keeps the redirect a navigation rather than a
                          remount of the whole shell. */}
                      <KidsModeGate>
                        <AppLayoutContent>{children}</AppLayoutContent>
                      </KidsModeGate>
                      <FloatingPiPOverlay />
                      <FloatingChartPiPOverlay />
                      {!wrapUpInApp() && <SignedInSession>
                        <UserFeedbackSurvey />
                      </SignedInSession>}
                      <NewMemberRegistrar />
                      {!wrapUpInApp() && <SignedInSession>
                        <ShippedFeatureNotificationModal />
                      </SignedInSession>}
                      <XmasSnowGate />
                     </OnboardingChecklistProvider>
                    </GlobalDropZoneProvider>
                  </CoinPlacementProvider>
                </RadioPlayerProvider>
              </ChartPiPProvider>
            </PiPProvider>
          </ShortsEnabledProvider>
        </AnimationsProvider>
      </AutoplayProvider>
    </SidebarCollapseProvider>
  );
}
