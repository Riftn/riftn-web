import "./lib/storage-quota-guard"; // Must run first: keeps localStorage writable when it fills up.
import "./lib/oauth-return";
import "./lib/canvas-polyfills"; // Must run before any canvas usage (Safari 15 compat)
// The skeleton sheet belongs to the error boundary chunk. Keep the independent
// boot modules ahead of it so the Home loader can evaluate them in separate
// tasks before it reaches the boundary's shared UI dependencies.
import "./i18n";
import '@/styles/skeleton.css';
import "./lib/media-session"; // Install page-close cleanup before any player mounts.
import { seedDefaultFeedTab } from "./lib/feed-defaults";
import { applyChatTextSize } from "./lib/chat-text-size";
import { beginMobileBootWait } from "./lib/mobile-boot-cover";
import { capturePublicThreadHead } from "./lib/head-meta";
import { startTransition } from "react";
import { createRoot } from "react-dom/client";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { failedQuietly, isChunkLoadError, lazyWithRetry, recoverFromChunkError } from "./lib/lazy-with-retry";
import { registerServiceWorker } from "./lib/register-sw";
import "./lib/pwa-install"; // Catch the browser's one-time install offer for the Install Riftn button.
import { installScrollFreezeWatchdog } from "./lib/scroll-freeze-watchdog";
import { installOverlayClickGuard } from "./lib/overlay-click-guard";
import { installReturnGuard } from "./lib/return-guard";
import { overlayRoot } from "./lib/overlay-root";
import { installFocusKeys } from "./lib/focus-keys";
import { installQuietTextareas } from "./lib/quiet-textarea";
import { installScrollStopTap } from "./lib/scroll-stop-tap";
import { installSupabaseInterceptor } from "./lib/supabase-interceptor";
import { installImageOriginFallback } from "./lib/image-origin-fallback";
import { installWalletSessionFetch } from "./lib/wallet-session";
import { installRecentErrorBuffer } from "./lib/device-info";
import { installTranslatorDomGuard } from "./i18n/translator-dom-guard";
import { finishMultipostPopup } from "./lib/multipost-popup";
import { prepareSharedVideoLanding } from "./lib/shared-video-landing";
import "./lib/toast-i18n-interceptor";
// NOTE: auth-toast translations are no longer imported here — English lives in
// locales/en.json and other languages are merged lazily by loadLanguage()
// (see src/i18n/index.ts). The old static import evaluated a 600-line
// all-language map on the main thread at boot.
import { opensWithoutHome, standsAlone } from "./lib/home-code-route";
import { preloadHomePage } from "./lib/home-page-code";
import { preloadHomeRoute, yieldToBrowser } from "./lib/preload-home-route";
import { MobileBottomNav } from "./lib/bottom-nav-code";
import { isPhoneWelcome } from "./hooks/use-welcome-focus";
import { loadThemeCss } from "./lib/theme-css";
import { installThemeGatedStyles, prepareThemeGatedStyles } from "./lib/theme-gated-styles";
import "./index.css";
import "./styles/app-route-motion.css";
import "./styles/native-controls.css";
import "./styles/theme-controls.css";
import "./styles/focus-keys.css";
import "./styles/media-controls.css";
import "./styles/glass-surfaces.css";
import "./styles/feed-pill-glow.css";
import "./styles/feed-search.css";
import "./styles/page-kit.css";
import "./styles/post-stage.css";
import "./styles/live-audience.css";
import "./styles/go-live.css";
import "./styles/system-immersive.css";
import "./styles/system-light.css";
import "./styles/system-rim.css";
import "./styles/menu-frost.css";
import "./styles/minimal-menu.css";
import "./styles/side-icon-tiles.css";
import "./styles/light-desktop-panels.css";
import "./styles/text-readability.css";
import "./styles/light-contrast.css";
import "./styles/select-menus.css";
import "./styles/post-meta-grey.css";
import "./styles/pinned-community-stage.css";
import "./styles/grid-hover.css";
import "./styles/notifications-feed.css";
import "./styles/desktop-kit.css";
import "./styles/scene-glass.css";
import "./styles/scene-headings.css";
import "./styles/feed-separator.css";
import "./styles/legacy-open.css";
import "./styles/main-button.css";
import "./styles/picker-field.css";
import "./styles/solid-page-tops.css";
// Mirrors the saved post separator onto <html> before the feed paints.
import "./lib/feed-separator";
import "./styles/chat-own-bubble.css";
import "./styles/chat-people-colours.css";
import "./styles/light-overlays.css";
// Mirrors the saved Public Chat bubble choice onto <html>.
import "./lib/chat-own-bubble";
// Mirrors how you see people's colours in Public Chat onto <html>.
import "./lib/chat-people-colours";
// Canvas-theme chrome (war / osaka / jungle) is NOT imported here: each theme
// is a separate CSS chunk loaded by src/lib/theme-css.ts, only for the theme in
// use. Their cascade order (after index.css) is preserved because a dynamic
// stylesheet link is appended at the end of <head>.

// A multi-post sign-in window started from the composer reports back and closes.
finishMultipostPopup();
const homeEntry = /^\/(?:app\/?)?$/.test(location.pathname);
const phoneWelcome = homeEntry && isPhoneWelcome();
const stagedHome = homeEntry && (phoneWelcome || window.matchMedia('(min-width: 1024px)').matches);
// Scan the stylesheet in its own task, while the route chunks load. The
// browser can handle input between entry evaluation and the CSSOM walk.
const themeGatesReady = new Promise<void>(resolve => setTimeout(resolve, 0))
  .then(async () => {
    if (!stagedHome) return;
    await prepareThemeGatedStyles(true);
    // Keep the final theme recheck out of the last stylesheet scan task.
    await yieldToBrowser();
  })
  .then(() => {
    if (!phoneWelcome) installThemeGatedStyles();
  }, installThemeGatedStyles);
installSupabaseInterceptor();
// Serve original images on networks that cannot reach the dehub.io transforms.
installImageOriginFallback();
// First-touch attribution. The URL is read now, before a redirect such as
// /r/CODE -> /app?ref=CODE can replace it; the module itself loads lazily.
const landing = { path: location.pathname, search: location.search, referrer: document.referrer };
// A post link opened on a phone: Home goes in under it before the router starts.
prepareSharedVideoLanding();
// A post link: the post page's code is taken up now, alongside the boot waits
// below, rather than once the router reaches the route. index.html asked for
// the files, and for the post itself, at the start of the page.
const POST_LINK = !!document.querySelector('meta[name="riftn-post"]') || /^\/(?:app\/)?(?:post|video|posts)\/\d/.test(location.pathname);
const SAVE_DATA = !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
/**
 * How long the first render waits for the post page on a post link.
 *
 * Rendering without it draws the whole shell around a loading state first; the
 * page's code is then run only after that long render, drawn in a second pass,
 * and a live player's in a third. With the page in the first render the post
 * and its player follow straight on. Capped, so a slow or lost file holds the
 * app back by this much at most and then loads the way it always has.
 */
const POST_PAGE_WAIT_MS = 1000;
const waitForPost = (preloadPostPage: typeof import('./App').preloadPostPage) => POST_LINK && !SAVE_DATA
  ? Promise.race([
      preloadPostPage().catch(() => undefined),
      new Promise<void>((resolve) => { setTimeout(resolve, POST_PAGE_WAIT_MS); }),
    ])
  : undefined;
/**
 * Explore, Build and the other pages of the frame are part of the first drawing
 * too, for the same reason and with the same cap. Their code is asked for with
 * the app's (src/build/page-list.ts).
 */
const waitForPage = (app: typeof import('./App')) => SAVE_DATA ? undefined : Promise.race([
  Promise.resolve(app.preloadAppPage(location.pathname)).catch(() => undefined),
  new Promise<void>((resolve) => { setTimeout(resolve, POST_PAGE_WAIT_MS); }),
]);
void import("./lib/first-touch").then((m) => m.captureLanding(landing)).catch(() => undefined);
// Riftn desktop app: "Ask where to save" for downloads (off the boot path).
if ((window as unknown as { __RIFTN_DESKTOP__?: unknown }).__RIFTN_DESKTOP__) {
  void import('./lib/desktop-save-as').then((m) => m.installDesktopSaveAs()).catch(() => undefined);
}
if (new URLSearchParams(landing.search).has('live_ref')) {
  void import('./lib/affiliateRef').then((m) => m.captureAffiliateRefFromUrl(null, landing.search));
}
// Signs wallet-scoped REST and storage requests; see src/lib/wallet-session.ts.
installWalletSessionFetch();
installRecentErrorBuffer();
// A controller for the Arcade. Nothing is fetched until one is plugged in.
window.addEventListener('gamepadconnected', () => { void import('./lib/controller').then(({ wakeController }) => wakeController(), () => undefined); }, { once: true });

// Chrome/Edge/Safari's own "translate this page" rewrites the text nodes React
// is holding, and React's next update then throws NotFoundError and unmounts
// the page. That offer appears in every language on every route — including
// mid-checkout — so the guard is installed before the first render rather than
// only for the tail languages that use our own Google widget fallback.
// See src/i18n/translator-dom-guard.ts.
installTranslatorDomGuard();

// Preview mirror hosts must never index as
// duplicates of dehub.io. index.html carries an inline flip script, but
// The published preview snapshot strips inline scripts — the app bundle is the
// only code guaranteed to ship everywhere, so repeat the guard here and
// CREATE the meta if the host HTML lacks it.
const dhHost = location.hostname;
if (dhHost !== "riftn.com" && dhHost !== "localhost" && dhHost !== "127.0.0.1") {
  let dhRobots = document.querySelector('meta[name="robots"]');
  if (!dhRobots) {
    dhRobots = document.createElement("meta");
    dhRobots.setAttribute("name", "robots");
    document.head.appendChild(dhRobots);
  }
  dhRobots.setAttribute("content", "noindex, nofollow");
}

// Global handler for stale-deployment chunk failures. Shares the recovery
// ladder with lazyWithRetry and the ErrorBoundary so the three paths can't
// reload over each other — this one used to keep its own flag that was never
// cleared, so a second stale deploy in the same session got no reload at all.
//
// Never preventDefault here: that makes Vite resolve the import with
// `undefined` instead of rejecting, and any React.lazy() that renders before
// the reload lands crashes on `undefined.default`. Letting the error through
// is safe — the ErrorBoundary keeps recovery controls visible until it lands.
//
// Only a real chunk failure reloads. The bundler can fold a module into the
// entry and leave the code chained after its `import()` inside the preload
// wrapper, so `import('./api').then(m => m.call())` reports the API's own
// rejection here too: an audio post's listen count failing reloaded the page
// on the first tap of play.
window.addEventListener('vite:preloadError', (event) => {
  const payload = (event as Event & { payload?: unknown }).payload;
  if (!isChunkLoadError(payload)) return;
  // A task later, when whoever asked has said whether it was only `quietly`.
  setTimeout(() => { if (!failedQuietly(payload)) recoverFromChunkError(payload); });
});

// Two things are awaited before the first render, both so that the HTML shell
// (the boot skeleton with the prerendered welcome panel) is replaced by the
// finished app in ONE commit rather than by an intermediate state:
//
// - the theme's stylesheet chunk, when the theme stamped on <html> by the
//   inline head script has one (war / osaka / jungle), so those users never
//   see the default chrome first;
// - the wallet/auth provider chunk, which wraps every route behind a Suspense
//   boundary. Rendering before it has resolved makes React's first commit that
//   boundary's fallback: the prerendered panel vanishes into a loading skeleton
//   and reappears a beat later. The chunk is modulepreloaded from index.html
//   and its download is kicked at App's module evaluation, so this wait is
//   normally a few milliseconds; a failure still renders (the retry / reload
//   handling inside lazyWithRetry and the ErrorBoundary take it from there).
//
// On a post link the post page's code is waited for too, briefly: see
// POST_PAGE_WAIT_MS above.
// A fresh session opens on the viewer's default feed tab (Settings > Appearance).
capturePublicThreadHead();
seedDefaultFeedTab();
applyChatTextSize();

// The build preloads the application graph alongside the entry. Evaluate it
// in its own task, after the storage, fetch and chunk recovery guards exist.
const App = lazyWithRetry(async () => {
  if (homeEntry || globePlayer) {
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    if (homeEntry) performance.mark?.('home-app-start');
  }
  const app = await import('./App.tsx');
  if (homeEntry) {
    performance.mark?.('home-app-ready');
    // Let input run between module evaluation and the route preload callbacks.
    if (stagedHome) await yieldToBrowser();
  }
  if (!(import.meta.env.DEV && location.pathname === '/app/state-gallery')) {
    // Let each lazy boundary handle its own failure, as on a client navigation.
    await Promise.all([!streetInApp && app.preloadWalletProviders(), preloadRoute(app), waitForPost(app.preloadPostPage)])
      .catch(() => undefined);
  }
  return app;
});

const render = () => {
  createRoot(document.getElementById("root")!).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
};
const finishMobileBootWait = beginMobileBootWait();
const bootThemeCss = loadThemeCss(document.documentElement.hasAttribute('data-colourful') ? 'colourful' : document.documentElement.dataset.theme);
// Docs and full-screen chat own their viewport without the feed layout.
// The full-screen globe owns the viewport and never mounts the feed layout.
const globePlayer = /^\/arcade\/gods-eye\/?$/i.test(location.pathname);
const santaPlayer = /^\/arcade\/santa-dash\/?$/i.test(location.pathname);
// The street in the phone app's own Arcade screen. No other page is opened from there.
const streetInApp = 'ReactNativeWebView' in window && /^\/arcade\/street\/?$/i.test(location.pathname);
function preloadRoute(app: typeof import('./App')) {
  if (santaPlayer) return app.preloadSantaDash();
  if (streetInApp) return app.preloadArcadeStreet();
  if (globePlayer) return app.preloadArcadePlayer();
  if (document.documentElement.hasAttribute('data-boot-docs')) return app.preloadDocsSurface();
  if (/^\/chat\/?$/i.test(location.pathname)) return app.preloadFullScreenChat();
  if (standsAlone(location.pathname)) return SAVE_DATA ? undefined : app.preloadPageAlone(location.pathname);
  if (opensWithoutHome(location.pathname)) return app.preloadAppLayout().then(() => waitForPage(app));
  return preloadHomeRoute(app.preloadAppLayout, preloadHomePage,
    !SAVE_DATA && '__preloadRouteCode' in window && /^\/(?:app\/?)?$/.test(location.pathname),
    stagedHome && !isPhoneWelcome() ? () => import('./components/app/AppSidebar') : undefined,
    stagedHome && isPhoneWelcome() ? () => MobileBottomNav.preload() : undefined);
}
if (!globePlayer && !santaPlayer && !streetInApp && opensWithoutHome(location.pathname) && !SAVE_DATA) {
  // Fetched once this page has settled, so a tap on Home finds it ready.
  const warmHome = () => {
    if (standsAlone(location.pathname)) void import('./App.tsx').then(app => app.preloadAppLayout()).catch(() => undefined);
    void preloadHomePage().catch(() => undefined);
  };
  const whenIdle = () => ('requestIdleCallback' in window
    ? window.requestIdleCallback(warmHome, { timeout: 8000 }) : setTimeout(warmHome, 4000));
  if (document.readyState === 'complete') setTimeout(whenIdle, 3000);
  else window.addEventListener('load', () => setTimeout(whenIdle, 3000), { once: true });
}
const bootDependencies = [bootThemeCss, App.preload()];
const renderReadyApp = () => {
  finishMobileBootWait();
  // The Home shell and feed mount together. A transition lets React
  // yield between components while keeping the first DOM commit atomic.
  if (homeEntry || globePlayer) {
    if (homeEntry) performance.mark?.('home-render-start');
    startTransition(render);
  } else {
    render();
  }
};
// A failed route import must not skip theme setup on the fallback screen.
void Promise.allSettled(bootDependencies)
  .then(() => themeGatesReady)
  .then(async () => {
    if (!phoneWelcome) return;
    // Route imports add stylesheets. Scan those in short tasks instead of
    // walking their rules synchronously inside the module load callbacks.
    await yieldToBrowser();
    await prepareThemeGatedStyles().catch(() => undefined);
    installThemeGatedStyles();
  })
  .then(renderReadyApp);

// Register the offline-shell / asset-cache service worker (production only,
// deferred to `load` so it doesn't compete with first paint). See lib/register-sw.ts.
registerServiceWorker();

// Watch for the page losing the ability to scroll — a leaked body lock or a
// stuck overlay — report what caused it and put it back on desktop and touch.
// See lib/scroll-freeze-watchdog.ts.
installScrollFreezeWatchdog();
installOverlayClickGuard();
// Back from another site: the page as it was left. See lib/return-guard.ts.
installReturnGuard();
// Before the first overlay opens, so nothing portals to <body> in the meantime.
overlayRoot();

// iOS Safari only shows a pressed (:active) state on elements under a
// touchstart listener; one passive no-op on the document covers everything.
document.addEventListener('touchstart', () => {}, { passive: true });

// A touch that stops a gliding feed only stops it, like a native app.
// See lib/scroll-stop-tap.ts.
installScrollStopTap();

installQuietTextareas();
installFocusKeys();
