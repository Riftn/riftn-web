import { useImmersivePage } from '@/components/app/navigation/ImmersiveSearch';
/**
 * Persistent Page Cache
 * =====================
 * Mounts pages on first visit and keeps them alive via CSS visibility toggling.
 * This ensures:
 * - Sidebars never re-render (they're outside this component)
 * - Revisited pages are instant (no re-mount, no data refetch)
 * - Smooth native-feel transitions between pages
 * - Skeleton loaders on first visit while lazy components load
 */

import React, { Suspense, useState, useEffect, useLayoutEffect, useMemo, useRef, useContext, useDeferredValue, memo, type ComponentType, type MutableRefObject, type ReactNode } from 'react';
import { useLocation, useParams, UNSAFE_LocationContext, UNSAFE_RouteContext } from 'react-router-dom';
import { BUY_PATHS } from '@/lib/buy-route';
import { useSidebarCollapse } from '@/contexts/SidebarCollapseContext';
import { lazyWithRetry, type PreloadableLazy } from '@/lib/lazy-with-retry';
import { openingPage } from '@/lib/opening-page';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { CopyGate, SkeletonAppear, placeholderSince } from './CopyGate';
import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';
import { RetainedPostActivityContext } from '@/lib/retained-post-surface';
import { HomePage } from '@/lib/home-page-code';
import { pauseMediaIn, pauseOffDocumentMediaIn, resumeMedia } from '@/lib/pause-media-in';
import { handoffVideoFor } from '@/lib/video-handoff';
import { isOwnHandlePath } from '@/lib/own-profile-path';
import {
  FeedBodySkeleton,
  FeedSkeleton,
  ExploreSkeleton as ExploreSkeletonDesktop,
  SeededProfileSkeleton,
  NotificationRowsSkeleton,
  NotificationsSkeleton as NotificationsSkeletonDesktop,
  LeaderboardSkeleton as LeaderboardSkeletonDesktop,
  SettingsSkeleton as SettingsSkeletonDesktop,
  FeaturesSkeleton as FeaturesSkeletonDesktop,
  GridSkeleton as GridSkeletonDesktop,
  GenericPageSkeleton as GenericPageSkeletonDesktop,
  withPhonePill,
} from './PageSkeletons';
import { withPageBones } from './PageBonesLoader';
import { ProfilePage } from '@/lib/profile-page-code';
import { withArcadeNight } from './arcade/ArcadeNight';
import { MessagesPageSkeleton } from './chat/MessagesPageSkeleton';

// Phones draw every page pill page's loading state as its real (empty) top
// pill, so the pill holds still between pages; desktop keeps each layout.
const ExploreSkeleton = withPhonePill(ExploreSkeletonDesktop);
const NotificationsSkeleton = withPhonePill(NotificationsSkeletonDesktop, NotificationRowsSkeleton);
const LeaderboardSkeleton = withPhonePill(LeaderboardSkeletonDesktop);
const SettingsSkeleton = withPhonePill(SettingsSkeletonDesktop);
const FeaturesSkeleton = withPhonePill(FeaturesSkeletonDesktop);
const GridSkeleton = withPhonePill(GridSkeletonDesktop);
const GenericPageSkeleton = withPhonePill(GenericPageSkeletonDesktop);
const BookmarksSkeleton = withPhonePill(FeedSkeleton, () => <FeedBodySkeleton count={3} />);

// Lazy page imports with chunk-load retry
const ExplorePage = lazyWithRetry(() => import('@/pages/app/ExplorePage'));
const NotificationsPage = lazyWithRetry(() => import('@/pages/app/NotificationsPage'));
const MessagesPage = lazyWithRetry(() => import('@/pages/app/MessagesPage'));
const LeaderboardPage = lazyWithRetry(() => import('@/pages/app/LeaderboardPage'));
const BookmarksPage = lazyWithRetry(() => import('@/pages/app/BookmarksPage'));
const SettingsPage = lazyWithRetry(() => import('@/pages/app/SettingsPage'));
const CommandCentrePage = lazyWithRetry(() => import('@/pages/app/CommandCentrePage'));
const MusicPage = lazyWithRetry(() => import('@/pages/app/MusicPage'));
const StagesPage = lazyWithRetry(() => import('@/pages/app/StagesPage'));
const TVPage = lazyWithRetry(() => import('@/pages/app/TVPage'));
const AssistantPage = lazyWithRetry(() => import('@/pages/app/AssistantPage'));
const BuyCoinsPage = lazyWithRetry(() => import('@/pages/app/BuyCoinsPage'));
const AgentsPage = lazyWithRetry(() => import('@/pages/app/AgentsPage'));
const FeaturesPage = lazyWithRetry(() => import('@/pages/app/FeaturesPage'));
const GovernancePage = lazyWithRetry(() => import('@/pages/app/GovernancePage'));
const DaoPage = lazyWithRetry(() => import('@/pages/app/DaoPage'));
const FullWalletPage = lazyWithRetry(() => import('@/pages/app/FullWalletPage'));
const CareersPage = lazyWithRetry(() => import('@/pages/app/CareersPage'));
const GlossaryPage = lazyWithRetry(() => import('@/pages/app/GlossaryPage'));
const StatsPage = lazyWithRetry(() => import('@/pages/app/StatsPage'));
const LiveStudioPage = lazyWithRetry(() => import('@/pages/app/LiveStudioPage'));
const PlannedPage = lazyWithRetry(() => import('@/pages/app/PlannedPage'));
const FeedbackPage = lazyWithRetry(() => import('@/pages/app/FeedbackPage'));
const StakingPage = lazyWithRetry(() => import('@/pages/app/StakingPage'));
const Top100CryptosPage = lazyWithRetry(() => import('@/pages/app/Top100CryptosPage'));
const CommunitiesPage = lazyWithRetry(() => import('@/pages/app/CommunitiesPage'));
const EventsPage = lazyWithRetry(() => import('@/pages/app/EventsPage'));
const StoresPage = lazyWithRetry(() => import('@/pages/app/StoresPage'));
const FractionsPage = lazyWithRetry(() => import('@/pages/app/FractionsPage'));
const UsernamesPage = lazyWithRetry(() => import('@/pages/app/UsernamesPage'));
const AccountsPage = lazyWithRetry(() => import('@/pages/app/AccountsPage'));
const WorkPage = lazyWithRetry(() => import('@/pages/app/WorkPage'));
const AffiliatePage = lazyWithRetry(() => import('@/pages/app/AffiliatePage'));
const AdsPage = lazyWithRetry(() => import('@/pages/app/AdsPage'));
const ArcadePage = lazyWithRetry(() => import('@/pages/app/ArcadePage'));


/** Sent by the Arcade street once it stands: its portal opens onto Home. */
const WARM_HOME = 'riftn:warm-home';

// Pages that get cached (mount-once, hide with CSS)
interface CachedPageConfig {
  key: string;
  path: string | string[];
  component: React.ComponentType<any> | React.LazyExoticComponent<any>;
  skeleton: React.ComponentType;
}

const CACHED_PAGES: CachedPageConfig[] = [
  // Home also serves the clean feed-tab URLs /videos and /shorts (HomePage
  // reads the path to pick the active tab), so the same cached instance backs
  // all three — no duplicate mount.
  { key: 'home', path: ['/', '/app', '/videos', '/images', '/shorts'], component: HomePage, skeleton: FeedSkeleton },
  { key: 'explore', path: ['/app/explore', '/explore'], component: ExplorePage, skeleton: withPageBones('explore', ExploreSkeleton) },
  { key: 'notifications', path: ['/app/notifications', '/notifications'], component: NotificationsPage, skeleton: withPageBones('notifications', NotificationsSkeleton) },
  { key: 'messages', path: ['/app/messages', '/messages'], component: MessagesPage, skeleton: MessagesPageSkeleton },
  { key: 'assistant', path: ['/app/assistant', '/assistant'], component: AssistantPage, skeleton: withPageBones('assistant', GenericPageSkeleton) },
  { key: 'leaderboard', path: ['/app/leaderboard', '/leaderboard'], component: LeaderboardPage, skeleton: withPageBones('leaderboard', LeaderboardSkeleton) },
  { key: 'bookmarks', path: ['/app/bookmarks', '/bookmarks'], component: BookmarksPage, skeleton: withPageBones('bookmarks', BookmarksSkeleton) },
  { key: 'settings', path: ['/app/settings', '/settings'], component: SettingsPage, skeleton: withPageBones('settings', SettingsSkeleton) },
  { key: 'command-centre', path: ['/app/command-centre', '/command-centre'], component: CommandCentrePage, skeleton: withPageBones('command-centre', GenericPageSkeleton) },
  { key: 'wallet', path: '/app/wallet', component: FullWalletPage, skeleton: withPageBones('wallet', GenericPageSkeleton) },
  // Bare aliases (/music, /tv, …) match the worker's canonical URLs — the bot
  // layer links and sitemaps the bare form, so the SPA must serve it too.
  // Every /app child now carries its twin, private pages included: the pair is
  // one cached instance either way, and without it dehub.io/<x> fell through to
  // the /:username catch-all and rendered an empty profile. `wallet` is the one
  // exception — a real account holds that handle, so /wallet stays a profile.
  // Requests and Affiliate draw their own headers, not the page pill.
  { key: 'music', path: ['/app/music', '/music'], component: MusicPage, skeleton: withPageBones('music', GridSkeletonDesktop) },
  { key: 'stages', path: ['/app/stages', '/stages'], component: StagesPage, skeleton: withPageBones('stages', GenericPageSkeleton) },
  { key: 'tv', path: ['/app/tv', '/tv'], component: TVPage, skeleton: withPageBones('tv', GridSkeleton) },
  { key: 'buy', path: BUY_PATHS, component: BuyCoinsPage, skeleton: withPageBones('buy', GenericPageSkeleton) },
  { key: 'agents', path: ['/app/agents', '/agents'], component: AgentsPage, skeleton: withPageBones('agents', GenericPageSkeleton) },
  { key: 'features', path: ['/build'], component: FeaturesPage, skeleton: withPageBones('features', FeaturesSkeletonDesktop) },
  { key: 'governance', path: ['/app/governance', '/governance'], component: GovernancePage, skeleton: withPageBones('governance', FeaturesSkeleton) },
  { key: 'dao', path: ['/app/dao', '/dao'], component: DaoPage, skeleton: withPageBones('dao', FeaturesSkeleton) },
  { key: 'careers', path: ['/app/jobs', '/jobs'], component: CareersPage, skeleton: withPageBones('careers', GenericPageSkeleton) },
  { key: 'glossary', path: ['/app/glossary', '/glossary'], component: GlossaryPage, skeleton: withPageBones('glossary', GenericPageSkeleton) },
  { key: 'stats', path: ['/stats', '/app/stats'], component: StatsPage, skeleton: withPageBones('stats', GenericPageSkeleton) },
  { key: 'live-studio', path: ['/live-studio', '/app/live-studio'], component: LiveStudioPage, skeleton: withPageBones('live-studio', GenericPageSkeleton) },
  { key: 'planned', path: ['/app/planned', '/planned'], component: PlannedPage, skeleton: withPageBones('planned', GenericPageSkeleton) },
  { key: 'feedback', path: ['/feedback', '/app/feedback'], component: FeedbackPage, skeleton: withPageBones('feedback', GenericPageSkeleton) },
  { key: 'stake', path: ['/app/stake', '/stake'], component: StakingPage, skeleton: withPageBones('stake', GenericPageSkeleton) },
  { key: 'top-100', path: ['/app/top-100', '/top-100'], component: Top100CryptosPage, skeleton: withPageBones('top-100', LeaderboardSkeleton) },
  { key: 'communities', path: ['/app/communities', '/communities'], component: CommunitiesPage, skeleton: withPageBones('communities', GenericPageSkeleton) },
  { key: 'events', path: ['/app/events', '/events'], component: EventsPage, skeleton: withPageBones('events', GenericPageSkeleton) },
  { key: 'stores', path: ['/app/stores', '/stores'], component: StoresPage, skeleton: withPageBones('stores', GenericPageSkeleton) },
  { key: 'fractions', path: ['/app/fractions', '/fractions'], component: FractionsPage, skeleton: withPageBones('fractions', GridSkeleton) },
  { key: 'usernames', path: ['/app/usernames', '/usernames'], component: UsernamesPage, skeleton: withPageBones('usernames', GridSkeleton) },
  { key: 'accounts', path: ['/app/accounts', '/accounts'], component: AccountsPage, skeleton: withPageBones('accounts', GridSkeleton) },
  { key: 'work', path: ['/app/work', '/work'], component: WorkPage, skeleton: withPageBones('work', GenericPageSkeleton) },
  { key: 'affiliate', path: ['/app/affiliate', '/affiliate'], component: AffiliatePage, skeleton: withPageBones('affiliate', GenericPageSkeletonDesktop) },
  { key: 'ads', path: ['/app/ads', '/ads'], component: AdsPage, skeleton: withPageBones('ads', GenericPageSkeleton) },
  { key: 'arcade', path: ['/arcade', '/app/arcade'], component: ArcadePage, skeleton: withArcadeNight(withPageBones('arcade', GridSkeleton)) },
  { key: 'profile', path: ['/app/profile', '/profile'], component: ProfilePage, skeleton: SeededProfileSkeleton },
];

function matchesPath(config: CachedPageConfig, pathname: string): boolean {
  // Normalize trailing slashes: react-router matches "/app/" to the "/app"
  // route, but a strict === here would miss it and render a blank outlet.
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const paths = Array.isArray(config.path) ? config.path : [config.path];
  // Your own profile is also /<your username> (see lib/own-profile-path), and
  // it stays this one cached page so swapping the address reloads nothing.
  if (config.key === 'profile' && isOwnHandlePath(normalized)) return true;
  return paths.some(p => normalized === p);
}

/** Hidden pages keep the route they last showed, so a tap elsewhere never re-renders them. */
const HeldRoute = memo(function HeldRoute({ live, children }: { live: boolean; children: ReactNode }) {
  const location = useContext(UNSAFE_LocationContext);
  const route = useContext(UNSAFE_RouteContext);
  const held = useRef({ location, route });
  // The router re-issues identical values on the way out; ignore those too.
  const was = held.current.location.location;
  const now = location.location;
  const moved = now.key !== was.key || now.pathname !== was.pathname || now.search !== was.search
    || now.hash !== was.hash || now.state !== was.state;
  if (live && moved) held.current = { location, route };
  return (
    <UNSAFE_LocationContext.Provider value={held.current.location}>
      <UNSAFE_RouteContext.Provider value={held.current.route}>{children}</UNSAFE_RouteContext.Provider>
    </UNSAFE_LocationContext.Provider>
  );
});

function ImmersiveLoading() {
  return <div data-im-loading aria-busy="true" className="space-y-4 p-3">
    <div className="theme-skeleton h-7 w-40" />
    <div className="theme-skeleton h-10 w-full" />
    <div className="theme-skeleton h-48 w-full" />
  </div>;
}

/** Immersive's own measured layout of a page, else the plain blocks. */
const immersiveSkeletons = new Map<string, ComponentType>();
function immersiveSkeleton(key: string): ComponentType {
  let skeleton = immersiveSkeletons.get(key);
  if (!skeleton) immersiveSkeletons.set(key, (skeleton = withPageBones(key, ImmersiveLoading)));
  return skeleton;
}

/** The route's Suspense fallback; notes when its placeholder started to show. */
function FallbackSkeleton({ shown, skeleton: Skeleton }: { shown: MutableRefObject<number>; skeleton: ComponentType }) {
  const [since] = useState(() => shown.current || placeholderSince());
  useLayoutEffect(() => { if (!shown.current) shown.current = since; }, [shown, since]);
  return <SkeletonAppear since={since}><Skeleton /></SkeletonAppear>;
}

/** Wrapper that shows skeleton on first Suspense load */
const CachedPage = memo(function CachedPage({
  config,
  isActive,
  forceVisible = false,
  overlayKey,
  retainedPostKey,
  resetToken,
}: {
  config: CachedPageConfig;
  isActive: boolean;
  forceVisible?: boolean;
  /** Post the overlay above this page is opening, if any. */
  overlayKey?: string | null;
  retainedPostKey?: string | null;
  /** Route token that resets this page's error boundary on navigation. */
  resetToken?: unknown;
}) {
  const Component = config.component;
  const immersive = useImmersivePage();
  const SkeletonComponent = immersive && config.key !== 'home' ? immersiveSkeleton(config.key) : config.skeleton;
  // Show/hide must not re-render the page itself.
  const page = useMemo(() => <Component />, [Component]);
  // When the skeleton went up before the page (0 = never): the gate then
  // dissolves it into the page instead of cutting, once it has been seen.
  const skeletonShown = useRef(0);
  const fallback = useMemo(() => <FallbackSkeleton shown={skeletonShown} skeleton={SkeletonComponent} />, [SkeletonComponent]);
  const { isCollapsed } = useSidebarCollapse();

  // Apply top spacing in collapsed mode for all pages except home (which handles it internally)
  const needsCollapsedSpacing = isCollapsed && isActive && config.key !== 'home';

  // When a post overlay is open on top of home, keep home visible so its sticky
  // tab bar remains at the top — this is what makes the transition feel seamless.
  const shouldStayVisible = isActive || forceVisible;

  // Going inactive re-renders every listener (each feed card): do it after the
  // next page paints. Media still stops right away below.
  const activeNow = shouldStayVisible && !retainedPostKey;
  const activeSettled = useDeferredValue(activeNow);
  const contextActive = activeNow || activeSettled;

  // A hidden page stays MOUNTED and `visibility: hidden` does not pause media,
  // so media is stopped on the way out — once, here, for every page. Home stays
  // visible under an open post, so off-document players stop too; an opened
  // video's own element is handed to the post page (lib/video-handoff) and is
  // left alone. Radio and stage mini players live in AppLayout, outside this
  // subtree, so they survive navigation (lib/media-session.ts).
  const pageRef = useRef<HTMLDivElement | null>(null);
  const resumeRef = useRef<HTMLMediaElement[]>([]);
  useEffect(() => {
    const root = pageRef.current;
    if (!root) return;
    if (shouldStayVisible && isActive) {
      resumeMedia(resumeRef.current);
      resumeRef.current = [];
      return;
    }
    // Accumulated, not replaced: home → post → another page pauses in two
    // steps, and the second sweep skips what the first already stopped. Only a
    // return to the page settles the debt.
    const stopped = shouldStayVisible
      ? pauseOffDocumentMediaIn(root, overlayKey, handoffVideoFor(overlayKey))
      : pauseMediaIn(root);
    if (stopped.length) resumeRef.current = [...new Set([...resumeRef.current, ...stopped])];
  }, [isActive, shouldStayVisible, overlayKey]);

  return (
    <div
      ref={pageRef}
      data-cached-page={config.key}
      data-page-visible={shouldStayVisible || undefined}
      // A covered Home stays in layout for the sticky nav and Back scroll position,
      // but its feed body must not contribute pixels to the overlay's backdrop.
      data-page-covered={forceVisible && !isActive || undefined}
      style={
        shouldStayVisible
          ? undefined
          // Retire the hidden page's paint layers, not its React state. Keeping
          // a skipped subtree inside a zero-width absolute box shrinks its
          // glass headers to their padding width and retains those backdrop
          // surfaces for reuse on return. Use the same normal display toggle
          // for every route so glass and scroll clips rebuild at the live size.
          : { display: 'none' as const }
      }
    >
      {/* Contained boundary: every page is mounted forever and all re-render
          together on login/theme changes, so a throw in ONE page (even a hidden
          one) must not white-screen the whole app. resetToken=pathname lets a
          transient fault self-heal on the next navigation. */}
      <ErrorBoundary compact resetKey={resetToken} label={config.key}>
        <Suspense fallback={fallback}>
          {/* Only the active page may write document metadata — see the context. */}
          <RetainedPostActivityContext.Provider value={retainedPostKey ?? null}>
            <CachedPageActiveContext.Provider value={contextActive}>
              {/* Home is never gated: its welcome card is painted from index.html
                  before the app starts, and the rule for anything already on
                  screen is that the app never hides it again. The feed draws
                  its own placeholders. tests/first-paint-browser.mjs films
                  this in CI. */}
              <HeldRoute live={shouldStayVisible}>{config.key === 'home' ? page : <CopyGate skeleton={SkeletonComponent} skeletonShown={skeletonShown}>{page}</CopyGate>}</HeldRoute>
            </CachedPageActiveContext.Provider>
          </RetainedPostActivityContext.Provider>
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}, (prev, next) => {
  if (
    prev.config !== next.config ||
    prev.isActive !== next.isActive ||
    prev.forceVisible !== next.forceVisible ||
    prev.overlayKey !== next.overlayKey ||
    prev.retainedPostKey !== next.retainedPostKey
  ) {
    return false;
  }
  // resetToken is the pathname, which changes on EVERY navigation — letting it
  // through unconditionally re-renders all ~30 cached pages per nav. Hidden
  // pages ignore it; an errored hidden page still self-heals because becoming
  // active re-renders it with the fresh token, resetting its ErrorBoundary.
  const visible = next.isActive || next.forceVisible;
  return !visible || prev.resetToken === next.resetToken;
});

export function PersistentPageCache({
  suspendPages = false,
  keepHomeVisible = false,
  overlayKey = null,
  retainedPostKey = null,
}: {
  suspendPages?: boolean;
  keepHomeVisible?: boolean;
  /** Post id the overlay is opening — its media is handed up, not paused. */
  overlayKey?: string | null;
  /** Visible card that keeps playback while the covered Home feed is inactive. */
  retainedPostKey?: string | null;
}) {
  const location = useLocation();
  const pathname = location.pathname;

  // Not for the page the app itself opens on.
  const shownPath = useRef(pathname);
  useLayoutEffect(() => {
    if (shownPath.current === pathname) return;
    shownPath.current = pathname;
    openingPage();
  }, [pathname]);

  // Track which pages have been visited (mount on first visit, keep forever)
  const [mountedPages, setMountedPages] = useState<Set<string>>(() => new Set());

  // Navigation warms destination chunks on hover, touch or focus. Avoid
  // timed imports here so unopened pages do not compete with the first feed.

  // Find which cached page matches current path
  const activeCachedPage = suspendPages ? undefined : CACHED_PAGES.find(p => matchesPath(p, pathname));

  // Render the destination in the SAME pass that saw the new pathname: waiting
  // for the effect below cost a render cycle (~1s on a busy thread) before the
  // page's chunk was even requested. `mountedPages` keeps visited pages mounted.
  const renderedPages = useMemo(() => {
    if (!activeCachedPage || mountedPages.has(activeCachedPage.key)) return mountedPages;
    return new Set(mountedPages).add(activeCachedPage.key);
  }, [mountedPages, activeCachedPage?.key]);

  // Mount the active page if not yet mounted
  useEffect(() => {
    if (activeCachedPage && !mountedPages.has(activeCachedPage.key)) {
      setMountedPages(prev => new Set(prev).add(activeCachedPage.key));
    }
  }, [activeCachedPage?.key]);

  // Ensure home remains mounted when showing a post/video overlay above it
  useEffect(() => {
    if (keepHomeVisible && !mountedPages.has('home')) {
      setMountedPages(prev => new Set(prev).add('home'));
    }
  }, [keepHomeVisible, mountedPages]);

  // A page that leads straight to Home has it made ready behind itself.
  useEffect(() => {
    const warm = () => setMountedPages(prev => prev.has('home') ? prev : new Set(prev).add('home'));
    window.addEventListener(WARM_HOME, warm);
    return () => window.removeEventListener(WARM_HOME, warm);
  }, []);

  // Is current route a cached page or a dynamic route (post, video, profile)?
  const isCachedRoute = !!activeCachedPage;

  return (
    <>
      {/* Render all mounted cached pages — active one visible, others hidden */}
      {CACHED_PAGES.filter(p => renderedPages.has(p.key)).map(config => {
        // Home stays mounted (state preserved) but hidden when a post overlay is shown above it —
        // except when `keepHomeVisible` is set, in which case we keep home visible so its
        // sticky top nav bar remains anchored to the top during the overlay.
        const isActive = !suspendPages && matchesPath(config, pathname);
        const forceVisible = config.key === 'home' && keepHomeVisible;

        return (
          <CachedPage
            key={config.key}
            config={config}
            isActive={isActive}
            forceVisible={forceVisible}
            overlayKey={forceVisible ? overlayKey : null}
            retainedPostKey={forceVisible ? retainedPostKey : null}
            resetToken={pathname}
          />
        );
      })}

      {/* If current route is NOT a cached page, it's a dynamic route — render via flag */}
      {!isCachedRoute && (
        <div className="animate-fade-in" data-page="dynamic">
          {/* Dynamic routes are handled by the Outlet in AppLayout */}
        </div>
      )}
    </>
  );
}

/** The code of the page an address opens on, so it can be part of the app's first drawing. */
export function preloadCachedPage(pathname: string): Promise<unknown> | undefined {
  const component = CACHED_PAGES.find(p => matchesPath(p, pathname))?.component as Partial<PreloadableLazy<React.ComponentType>> | undefined;
  return component?.preload?.();
}

/** Check if a pathname matches any cached page */
export function isCachedPageRoute(pathname: string): boolean {
  return CACHED_PAGES.some(p => matchesPath(p, pathname));
}
