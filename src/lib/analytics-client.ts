/**
 * Product analytics (PostHog)
 * ===========================
 * A handful of growth events, sent only when `VITE_POSTHOG_KEY` is set. With
 * no key this module does nothing and posthog-js is never downloaded.
 *
 * A fresh welcome visit only needs the page view and vitals. The first
 * navigation, account or product event starts the full client. Other visits
 * load it at idle. Events raised while loading are replayed in order.
 *
 * Components call it through the tiny wrappers in analytics.ts, which do not
 * even fetch this module without a key.
 *
 * Autocapture and session recording are off: only the events named below and
 * page views go out, and visitors whose browser sends Do Not Track are skipped.
 */

import { scrubAnalyticsProperties } from './analytics-privacy';
import { captureWelcome, newWelcomeVisit } from './welcome-analytics';

type PostHog = typeof import('posthog-js').default;

export type AnalyticsEvent = 'signup' | 'first_post' | 'share' | 'invite_link_copied' | 'affiliate_guide_play' | 'live_start' | 'live_open' | 'live_quit' | 'live_watch' | 'tv_channel_play' | 'tv_channel_error' | 'web_vitals' | 'square_speed' | 'square_station' | 'square_scooter' | 'arcade_speed';

type Call = (ph: PostHog) => void;

const KEY = import.meta.env.VITE_POSTHOG_KEY as string | undefined;
const HOST = (import.meta.env.VITE_POSTHOG_HOST as string | undefined) || 'https://us.i.posthog.com';

// Bounded so a load that never finishes cannot grow without limit.
const MAX_QUEUED = 50;

let client: PostHog | null = null;
let loading = false;
let identified: string | null = null;
let welcomeId: string | null = null;
const queue: Call[] = [];

function run(call: Call): void {
  if (!KEY) return;
  if (client) {
    try { call(client); } catch { /* analytics must never surface to the user */ }
    return;
  }
  if (queue.length < MAX_QUEUED) queue.push(call);
  initAnalytics(true);
}

function load(): void {
  void import('posthog-js')
    .then(({ default: posthog }) => {
      const visit = welcomeId;
      let firstPage = true;
      posthog.init(KEY as string, {
        api_host: HOST,
        ...(visit ? { bootstrap: { distinctID: visit, isIdentifiedID: false } } : {}),
        person_profiles: 'identified_only',
        capture_pageview: 'history_change',
        save_referrer: false,
        store_google: false,
        before_send(event) {
          if (visit && firstPage && event.event === '$pageview') {
            firstPage = false;
            if (location.pathname === '/') return null;
          }
          return {
            ...event,
            properties: scrubAnalyticsProperties(event.properties),
            $set: event.$set && scrubAnalyticsProperties(event.$set),
            $set_once: event.$set_once && scrubAnalyticsProperties(event.$set_once),
          };
        },
        autocapture: false,
        // Automatic scroll depth reads layout on every captured feed scroll.
        disable_scroll_properties: true,
        disable_session_recording: true,
        disable_surveys: true,
        respect_dnt: true,
        persistence: 'localStorage+cookie',
      });
      client = posthog;
      welcomeId = null;
      for (const call of queue.splice(0)) {
        try { call(posthog); } catch { /* ignore */ }
      }
    })
    .catch(() => { loading = false; });
}

/** Start loading PostHog once the page is idle. Safe to call repeatedly. */
export function initAnalytics(requireClient = false): void {
  if (!KEY || loading || typeof window === 'undefined') return;
  if (!requireClient) {
    if (welcomeId) return;
    welcomeId = newWelcomeVisit();
    if (welcomeId) {
      captureWelcome(HOST, KEY, welcomeId, '$pageview');
      return;
    }
  }
  loading = true;
  const ric = (window as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void })
    .requestIdleCallback;
  if (ric) ric(load, { timeout: 5000 });
  else setTimeout(load, 2000);
}

/** Tie events to the signed-in wallet, or forget it on sign-out. */
export function identifyAnalytics(address: string | null | undefined): void {
  if (!KEY) return;
  const addr = address?.toLowerCase() ?? null;
  if (addr === identified) return;
  const previous = identified;
  identified = addr;
  run((ph) => {
    if (addr) ph.identify(addr, { wallet_address: addr });
    else if (previous) ph.reset();
  });
}

export function trackEvent(event: AnalyticsEvent, properties?: Record<string, unknown>): void {
  run((ph) => { ph.capture(event, properties); });
}

/**
 * The page-speed report (web-vitals-report.ts). It goes out as the tab is
 * hidden, so it is handed to the browser to deliver after the page is gone.
 */
export function trackVitals(properties: Record<string, unknown>): void {
  if (KEY && welcomeId && !client) {
    captureWelcome(HOST, KEY, welcomeId, 'web_vitals', properties);
    return;
  }
  run((ph) => { ph.capture('web_vitals' satisfies AnalyticsEvent, properties, { transport: 'sendBeacon' }); });
}

/** `event` once per wallet on this browser. */
function once(event: AnalyticsEvent, address: string | null | undefined): void {
  if (!KEY || !address) return;
  const addr = address.toLowerCase();
  const key = `dehub_tracked_${event}`;
  try {
    const seen = window.localStorage.getItem(key)?.split(',') ?? [];
    if (seen.includes(addr)) return;
    window.localStorage.setItem(key, [...seen, addr].slice(-20).join(','));
  } catch { /* still worth sending */ }
  trackEvent(event);
}

/** A brand-new account finished signing in. */
export const trackSignup = (address: string | null | undefined) => once('signup', address);

/** The first post this wallet published from this browser. */
export const trackFirstPost = (address: string | null | undefined) => once('first_post', address);
