import { scrubAnalyticsProperties } from './analytics-privacy';

// Only a first visit without SDK state can use anonymous capture. Leave all
// persisted identities, consent decisions and blocked storage to the SDK.
export function newWelcomeVisit(): string | null {
  try {
    const root = document.documentElement.dataset;
    if (location.pathname !== '/' || location.search || location.hash || root.homeIntro === 'off' ||
        (root.phoneWelcome !== 'on' && root.feedLoading !== 'on')) return null;
    if (!allowsAnonymousCapture()) return null;
    return crypto.randomUUID();
  } catch { return null; }
}

function allowsAnonymousCapture() {
  const signals = [navigator.doNotTrack, (window as Window & { doNotTrack?: string }).doNotTrack,
    (navigator as Navigator & { msDoNotTrack?: string }).msDoNotTrack];
  if (signals.some(signal => signal && signal !== '0' && signal !== 'no') ||
      (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return false;
  const sdkState = /^(?:ph_|__ph_|posthog)/i;
  return !document.cookie.split(';').some(cookie => sdkState.test(cookie.trim())) &&
    !Object.keys(localStorage).some(key => sdkState.test(key));
}

export function captureWelcome(host: string, key: string, id: string, event: '$pageview' | 'web_vitals',
    properties: Record<string, unknown> = {}) {
  try {
    if (!allowsAnonymousCapture()) return;
    const body = JSON.stringify({
      api_key: key, event,
      properties: {
        ...scrubAnalyticsProperties(properties),
        distinct_id: id, $device_id: id, $process_person_profile: false,
        $current_url: location.origin + '/', $pathname: '/', $host: location.host,
        $screen_width: screen.width, $screen_height: screen.height,
      },
    });
    void fetch(host.replace(/\/$/, '') + '/i/v0/e/', {
      method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
      headers: { 'Content-Type': 'application/json' }, body,
    }).catch(() => undefined);
  } catch { /* Storage restrictions and network errors must not affect Home. */ }
}
