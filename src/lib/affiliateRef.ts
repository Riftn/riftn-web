// Riftn affiliate referral attribution.
//
// First-touch wins: once a visitor lands with `?ref=CODE` (or hits /r/CODE),
// we set a cookie for 90 days and never overwrite it on subsequent visits.
// Once the user signs in with a wallet we self-attribute via `affiliate_referrals`.

import { readLastSession } from "@/lib/connection-source";
import { normalizeSubReferral } from './affiliate-subref';

const COOKIE_NAME = "dehub_aff_ref";
const COOKIE_DAYS = 90;
const SUB_COOKIE_NAME = 'dehub_aff_sub';
// When a regular invite first landed on this browser, in ms. Kept apart from
// the code cookie so older bundles still read the code the same way.
const ARRIVAL_COOKIE_NAME = 'dehub_aff_at';
// Server and browser clocks can disagree a little.
const CLOCK_GRACE_MS = 10 * 60_000;
// Invites captured before the arrival time was saved: only an account made in
// the last two days can be the one the link brought in.
const UNKNOWN_ARRIVAL_WINDOW_MS = 48 * 3600_000;
const VALID = /^[A-Za-z0-9_-]{3,40}$/;

const setCookie = (value: string) => {
  try {
    const expires = new Date(Date.now() + COOKIE_DAYS * 86400_000).toUTCString();
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${COOKIE_NAME}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax${secure}`;
  } catch { /* ignore */ }
};

const readTouch = (): { code: string; liveArrival: number | null } | null => {
  try {
    const match = document.cookie.split("; ").find((row) => row.startsWith(`${COOKIE_NAME}=`));
    if (!match) return null;
    const [code, timestamp, extra] = decodeURIComponent(match.slice(COOKIE_NAME.length + 1)).split(':');
    if (!VALID.test(code) || extra !== undefined) return null;
    if (timestamp === undefined) return { code, liveArrival: null };
    const liveArrival = Number(timestamp);
    return Number.isSafeInteger(liveArrival) && liveArrival > 0 ? { code, liveArrival } : null;
  } catch { return null; }
};

const readArrival = (): number | null => {
  try {
    const row = document.cookie.split('; ').find(value => value.startsWith(`${ARRIVAL_COOKIE_NAME}=`));
    const at = Number(row?.slice(ARRIVAL_COOKIE_NAME.length + 1));
    return Number.isSafeInteger(at) && at > 0 ? at : null;
  } catch { return null; }
};

const VISITOR_KEY = "dehub-affiliate-visitor";

/**
 * A stable-but-anonymous id for this browser, so repeat visits collapse into one
 * unique visitor. Random per browser, never derived from anything about the
 * person, and never leaves localStorage except as this opaque value.
 */
const getVisitorId = (): string => {
  const existing = window.localStorage.getItem(VISITOR_KEY);
  if (existing) return existing;
  const fresh = typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  window.localStorage.setItem(VISITOR_KEY, fresh);
  return fresh;
};

const WALLET_KEY = "dehub_wallet";

/**
 * The wallet this browser is signed in with, read straight from storage.
 *
 * The /r/CODE landing page mounts outside the auth providers, so it has no
 * session to ask. AuthProvider persists the signed-in address under
 * `dehub_wallet` (and the last completed login under `dehub_last_session`)
 * and clears both on sign-out, so a value here means the person on this
 * browser is logged in as that address. That is exactly what the page-view
 * RPC needs to drop an affiliate's own test visit from their analytics.
 */
export const getPersistedViewerAddress = (): string | null => {
  try {
    const stored = window.localStorage.getItem(WALLET_KEY)?.trim();
    if (stored) return stored.toLowerCase();
    return readLastSession()?.address ?? null;
  } catch { return null; }
};

/**
 * Record one arrival on an affiliate link.
 *
 * Called for BOTH link shapes. /r/CODE has always recorded; `?ref=CODE` never
 * did, so an affiliate sharing a deep link saw zero traffic no matter how it
 * performed, and could not tell a dead campaign from an unconverted one.
 *
 * Uniqueness comes from visitor_id, so the same browser collapses into one
 * unique visitor across however many arrivals it makes.
 *
 * Supabase is imported dynamically on purpose: this module is reached from
 * App.tsx at boot, and a static import would drag the client onto the boot
 * path.
 */
export const recordAffiliateClick = (code: string, viewerAddress?: string | null) => {
  try {
    const visitorId = getVisitorId();
    let source: string | null = null;
    if (document.referrer) {
      try { source = new URL(document.referrer).hostname; } catch { /* malformed referrer */ }
    }
    void import("@/integrations/supabase/client").then(({ supabase }) =>
      // @ts-ignore - RPC introduced by the affiliate customization migration
      Promise.resolve(supabase.rpc("record_affiliate_page_view" as never, {
        p_code: code,
        p_visitor_id: visitorId,
        p_source: source,
        p_viewer_address: viewerAddress?.toLowerCase() || null,
      } as never)),
    ).catch(() => { /* analytics must never block a landing */ });
  } catch { /* analytics must never block a landing */ }
};

/** Record which destination a landing visitor picked, for per-destination analytics. */
export const recordAffiliateCtaClick = (code: string, destination: string, viewerAddress?: string | null) => {
  try {
    const visitorId = getVisitorId();
    void import("@/integrations/supabase/client").then(({ supabase }) =>
      // @ts-ignore - RPC introduced with multi-destination landing pages
      Promise.resolve(supabase.rpc("record_affiliate_cta_click" as never, {
        p_code: code,
        p_destination: destination.split(/[?#]/)[0].slice(0, 200),
        p_visitor_id: visitorId,
        p_viewer_address: viewerAddress?.toLowerCase() || null,
      } as never)),
    ).catch(() => { /* analytics must never block navigation */ });
  } catch { /* analytics must never block navigation */ }
};

export const getAffiliateRef = (): string | null => {
  const touch = readTouch();
  return touch?.liveArrival === null ? touch.code : null;
};

/**
 * Only a new account counts as a referral: it has to be created after the
 * link first landed. Someone who already had an account and clicks a link is
 * a visitor, not a join.
 */
export const getEligibleAffiliateRef = (accountCreatedAt?: string | null, now = Date.now()): string | null => {
  const touch = readTouch();
  if (!touch) return null;
  const created = Date.parse(accountCreatedAt ?? '');
  if (!Number.isFinite(created)) return null;
  if (touch.liveArrival !== null) return created > touch.liveArrival ? touch.code : null;
  const arrival = readArrival();
  if (arrival !== null) return created > arrival - CLOCK_GRACE_MS ? touch.code : null;
  return now - created < UNKNOWN_ARRIVAL_WINDOW_MS ? touch.code : null;
};

export const getAffiliateSubRef = (): string | null => {
  try {
    const row = document.cookie.split('; ').find(value => value.startsWith(`${SUB_COOKIE_NAME}=`));
    if (!row) return null;
    const [code, sub] = decodeURIComponent(row.slice(SUB_COOKIE_NAME.length + 1)).split(':');
    return code === getAffiliateRef() ? normalizeSubReferral(sub) : null;
  } catch { return null; }
};

export const captureAffiliateRefFromUrl = (viewerAddress?: string | null, search = window.location.search) => {
  try {
    const params = new URLSearchParams(search);
    // A guest without a referral has nothing to record or reconcile. A
    // restored wallet still checks the existing first touch after sign-in.
    if (!viewerAddress && !params.has('ref') && !params.has('aff') && !params.has('live_ref')) return;
    const existingRef = readTouch();
    // A page can arrive before the wallet session restores. Once it does, send
    // the existing first-touch referral again so the RPC can remove a self-view.
    if (existingRef) {
      if (viewerAddress && existingRef.liveArrival === null) recordAffiliateClick(existingRef.code, viewerAddress);
      return;
    }

    const raw = params.get("ref") || params.get("aff");
    if (!raw) {
      const liveCode = params.get('live_ref')?.trim().toUpperCase();
      if (liveCode && VALID.test(liveCode)) setCookie(`${liveCode}:${Date.now()}`);
      return;
    }
    const code = raw.trim().toUpperCase();
    if (!VALID.test(code)) return;
    setAffiliateRef(code, params.get('sub'));
    // Count the arrival only on first touch. /r/CODE records its own view and
    // then sends people on to /app?ref=CODE, so recording unconditionally here
    // would bill that one visitor twice.
    recordAffiliateClick(code, viewerAddress);
  } catch { /* ignore */ }
};

export const setAffiliateRef = (code: string, subId?: string | null) => {
  const upper = code.trim().toUpperCase();
  if (!VALID.test(upper)) return;
  if (readTouch()) return;
  setCookie(upper);
  try {
    const expires = new Date(Date.now() + COOKIE_DAYS * 86400_000).toUTCString();
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${ARRIVAL_COOKIE_NAME}=${Date.now()}; expires=${expires}; path=/; SameSite=Lax${secure}`;
  } catch { /* the 48 hour window still applies without it */ }
  try {
    const sub = normalizeSubReferral(subId);
    const expires = new Date(Date.now() + COOKIE_DAYS * 86400_000).toUTCString();
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${SUB_COOKIE_NAME}=${sub ? encodeURIComponent(`${upper}:${sub}`) : ''}; expires=${sub ? expires : new Date(0).toUTCString()}; path=/; SameSite=Lax${secure}`;
  } catch { /* attribution still works without an optional outreach tag */ }
};

export const isValidAffiliateCode = (raw: string) => VALID.test(raw);
