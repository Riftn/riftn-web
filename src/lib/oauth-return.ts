export const SOCIAL_OAUTH_PENDING_KEY = 'dehub_social_oauth_pending';

export function hasOAuthSessionCallback(search: string, hash: string): boolean {
  const query = new URLSearchParams(search);
  const fragment = new URLSearchParams(hash.slice(1));
  if ([query, fragment].some((params) =>
    params.has('error') || params.has('error_code') || params.has('error_description'),
  )) return false;

  return [query, fragment].some((params) =>
    !!params.get('access_token') && !!params.get('refresh_token'),
  );
}

// Capture the incoming URL before Supabase consumes the callback parameters.
export const oauthSessionCallbackAtLoad = typeof window !== 'undefined' &&
  hasOAuthSessionCallback(window.location.search, window.location.hash);

/** The two halves of that sign-in, kept in memory until it is in place. */
let returned: { access_token: string; refresh_token: string } | null = (() => {
  if (!oauthSessionCallbackAtLoad) return null;
  for (const params of [new URLSearchParams(window.location.hash.slice(1)), new URLSearchParams(window.location.search)]) {
    const access_token = params.get('access_token');
    const refresh_token = params.get('refresh_token');
    if (access_token && refresh_token) return { access_token, refresh_token };
  }
  return null;
})();

export function takeReturnedSession() {
  const session = returned;
  returned = null;
  return session;
}

interface ReturnAuth {
  initialize: () => Promise<{ error: { message: string } | null }>;
  setSession: (session: { access_token: string; refresh_token: string }) => Promise<{ error: { message: string } | null }>;
}

/**
 * Sees a sign-in that came back in the address through. The library asks once
 * who it belongs to; when that one question fails it drops the sign-in without
 * a word, and the person is back at the first screen. Resolves with null once
 * the session is in place, otherwise with the reason.
 */
export async function finishOAuthReturn(
  auth: ReturnAuth,
  session: { access_token: string; refresh_token: string } | null,
  pause = 800,
): Promise<string | null> {
  const reason = (error: unknown) => (error as Error | null)?.message || 'unknown';
  // The library only clears the address when its own try works.
  const clearAddress = () => window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
  let why: string;
  try {
    const { error } = await auth.initialize();
    if (!error) return null;
    why = reason(error);
  } catch (error) { why = reason(error); }
  for (let attempt = 0; session && attempt < 2; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, pause));
    try {
      const { error } = await auth.setSession(session);
      if (!error) {
        clearAddress();
        return null;
      }
      why = reason(error);
    } catch (error) { why = reason(error); }
  }
  clearAddress();
  return why;
}

/** Why the provider sent them back without a sign-in, in its own words; null when it did not say. */
export const oauthErrorAtLoad: string | null = (() => {
  if (typeof window === 'undefined') return null;
  for (const params of [new URLSearchParams(window.location.search), new URLSearchParams(window.location.hash.slice(1))]) {
    const why = params.get('error_description') ?? params.get('error_code') ?? params.get('error');
    if (why) return why.slice(0, 200);
  }
  return null;
})();

/** "Add a profile" stays that after the trip to Google, instead of coming back as a plain sign-in. */
const INTENT_KEY = 'riftn.redirectIntent';
export function keepIntentForRedirect(intent: string): void {
  try {
    if (intent === 'add-profile') sessionStorage.setItem(INTENT_KEY, intent);
    else sessionStorage.removeItem(INTENT_KEY);
  } catch { /* storage unavailable */ }
}
export function takeIntentAfterRedirect(): 'login' | 'add-profile' {
  try {
    return sessionStorage.getItem(INTENT_KEY) === 'add-profile' ? 'add-profile' : 'login';
  } catch { return 'login'; }
}

/**
 * Google, Apple and the others send people back to the page without the
 * `?...` part of its address: a room invite, a TV code, an app asking for
 * access. It is kept on the way out and put back on the way in, before the
 * page draws, so they land exactly where they left.
 */
const PLACE_KEY = 'riftn.redirectPlace';

export function keepPlaceForRedirect(): void {
  try {
    const { pathname, search } = window.location;
    if (search) sessionStorage.setItem(PLACE_KEY, JSON.stringify({ pathname, search }));
    else sessionStorage.removeItem(PLACE_KEY);
  } catch { /* storage unavailable: they still land on the page */ }
}

export function restorePlaceAfterRedirect(): void {
  try {
    const raw = sessionStorage.getItem(PLACE_KEY);
    if (!raw) return;
    sessionStorage.removeItem(PLACE_KEY);
    if (sessionStorage.getItem(SOCIAL_OAUTH_PENDING_KEY) !== '1') return;
    const place = JSON.parse(raw) as { pathname?: unknown; search?: unknown };
    const { pathname, search, hash } = window.location;
    if (place.pathname !== pathname || typeof place.search !== 'string') return;
    const params = new URLSearchParams(search);
    new URLSearchParams(place.search).forEach((value, key) => {
      if (!params.has(key)) params.append(key, value);
    });
    window.history.replaceState(window.history.state, '', `${pathname}?${params}${hash}`);
  } catch { /* leave the address as it came back */ }
}

if (typeof window !== 'undefined') restorePlaceAfterRedirect();
