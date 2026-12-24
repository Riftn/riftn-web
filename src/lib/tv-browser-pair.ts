/**
 * Signing a TV's web browser in with a phone.
 *
 * The television half of the pairing flow the Riftn TV app already uses
 * (riftn-tv services/pairing.service): ask the API for a short code, show it,
 * and poll until a signed-in phone approves it at riftn.com/link or in the
 * app's Settings → Sign in a TV. The approving half lives in tv-pair.ts.
 *
 * The session handed over is an ordinary Riftn web session (the backend
 * records it as a web device, so it shows in Active sessions and can be
 * revoked like any browser). It carries no wallet key: the TV can watch, chat
 * and follow, and anything that needs a signature still asks for one.
 */
import { API_ORIGIN } from '@/lib/api/api-origin';
import { setAuthToken, setRefreshToken, setTokenExpiresAt } from '@/lib/api/dehub/core';

/**
 * Smart TVs, TV sticks and set-top boxes. Their browsers say so in the user
 * agent in one of a handful of ways; the list matches the worker's check
 * (CLOUDFLARE_WORKER_SEO.js isTvBrowserUa) so both agree on what a TV is.
 */
const TV_UA = /\b(?:GoogleTV|Google TV|Android TV|AndroidTV|BRAVIA|SmartTV|SMART-TV|SmartHub|Tizen|Web0S|webOS|NetCast|HbbTV|CrKey|AFT(?!ER\b)[A-Z0-9]{1,4}|AFTB|AFTM|AFTT|AFTS|Silk\/.*(?:AFT|TV)|Roku|PhilipsTV|AQUOS|VIERA|Opera TV|OPR\/.*TV|Vewd|TV Bro|Puffin TV|DTV|Large Screen|; TV\b|SHIELD Android TV|MiTV|MIBOX|Chromecast)\b/i;

export function isTvBrowser(ua: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''): boolean {
  return TV_UA.test(ua);
}

const DEVICE_ID_KEY = 'riftn.tv.deviceId';

/** One stable id per browser, so Active sessions shows one row per TV. */
export function getTvDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing) return existing;
    const id = `tvweb-${crypto.randomUUID()}`;
    localStorage.setItem(DEVICE_ID_KEY, id);
    return id;
  } catch {
    return `tvweb-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  }
}

/** What the phone's approval prompt names: "TV browser (Google TV)". */
export function tvDeviceName(ua: string = navigator.userAgent): string {
  const brand =
    /GoogleTV|Google TV|Chromecast/i.test(ua) ? 'Google TV'
      : /AFT|Silk/i.test(ua) ? 'Fire TV'
        : /Tizen|SmartHub/i.test(ua) ? 'Samsung TV'
          : /Web0S|webOS|NetCast/i.test(ua) ? 'LG TV'
            : /BRAVIA/i.test(ua) ? 'Sony TV'
              : /Android TV|AndroidTV|SHIELD|MiTV|MIBOX/i.test(ua) ? 'Android TV'
                : /Roku/i.test(ua) ? 'Roku'
                  : isTvBrowser(ua) ? 'Smart TV' : 'Browser';
  return `TV browser (${brand})`;
}

export interface TvPairingCode {
  pairingId: string;
  code: string;
  expiresAt: number;
}

export type TvPairingState =
  | { state: 'pending' }
  | { state: 'expired' | 'rejected' | 'consumed' }
  | { state: 'approved'; token: string; refreshToken: string; expiresIn: number };

function pairUrl(path: string): string {
  return `${API_ORIGIN}/api/tv/pair/${path}`;
}

export async function startTvPairing(): Promise<TvPairingCode> {
  const res = await fetch(pairUrl('start'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Device-Id': getTvDeviceId(),
      'X-Device-Name': tvDeviceName(),
      'X-Platform': 'web',
    },
    body: '{}',
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.code || !body?.pairingId) {
    throw new Error(body?.message || `Pairing start failed (${res.status})`);
  }
  const expiresAt = Date.parse(body.expiresAt) || Date.now() + 2 * 60 * 1000;
  return { pairingId: body.pairingId, code: body.code, expiresAt };
}

export async function pollTvPairing(pairingId: string): Promise<TvPairingState> {
  const res = await fetch(`${pairUrl('status')}?pairingId=${encodeURIComponent(pairingId)}`);
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) throw new Error(`Pairing status failed (${res.status})`);
  if (body.state === 'approved' && body.token && body.refreshToken) {
    return { state: 'approved', token: body.token, refreshToken: body.refreshToken, expiresIn: Number(body.expiresIn) || 3600 };
  }
  if (body.state === 'expired' || body.state === 'rejected' || body.state === 'consumed') return { state: body.state };
  return { state: 'pending' };
}

/** The account a Riftn access token was issued for (its `address` claim). */
export function addressFromToken(token: string): string | null {
  try {
    const part = token.split('.')[1];
    const json = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')));
    return typeof json?.address === 'string' ? json.address.toLowerCase() : null;
  } catch {
    return null;
  }
}

/**
 * Put an approved pairing's session on disk the way a returning session looks,
 * then the page reloads into it (AuthProvider restores token + wallet on boot).
 * Returns false when the token does not name an account.
 */
export function adoptPairedSession(session: { token: string; refreshToken: string; expiresIn: number }): boolean {
  const address = addressFromToken(session.token);
  if (!address) return false;
  // A paired TV holds no wallet key and no social identity: clear any half
  // left by an earlier visitor so the restore reads one whole session.
  for (const key of ['dehub_user', 'dehub_supabase_uid', 'dehub_connection_source', 'dehub_wallet_enc', 'dehub_solana_address']) {
    try { localStorage.removeItem(key); } catch { /* ignore */ }
  }
  setAuthToken(session.token);
  setRefreshToken(session.refreshToken);
  setTokenExpiresAt(session.expiresIn);
  localStorage.setItem('dehub_token_timestamp', String(Date.now()));
  localStorage.setItem('dehub_wallet', address);
  return true;
}
