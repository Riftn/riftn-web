import { apiCall } from './core';

/**
 * Signing a television in from the browser: the same two calls the phone app's
 * Settings → Privacy → Sign in a TV makes (dehub-mobile services/tvPairing).
 *
 * The TV shows an eight-character code. `lookup` names the device behind it so
 * the person can check it is the television in front of them before `approve`
 * hands it a session. The approving account always comes from this browser's
 * own token, never from anything typed here.
 */

export interface TvPairingTarget {
  deviceName: string;
  expiresAt?: string;
}

/** "wxyz42k8", "WXYZ 42K8" and "WXYZ-42K8" are all the same code. */
export function normalisePairingCode(raw: string): string {
  const bare = (raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  return bare.length > 4 ? `${bare.slice(0, 4)}-${bare.slice(4)}` : bare;
}

export function isCompletePairingCode(code: string): boolean {
  return /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code);
}

/** The device behind a code; null when the code is wrong, expired or used. */
export async function lookupTvPairing(code: string): Promise<TvPairingTarget | null> {
  try {
    const res = await apiCall<{ deviceName?: string; expiresAt?: string }>('/api/tv/pair/lookup', {
      params: { code },
      requiresAuth: true,
    });
    return res?.deviceName ? { deviceName: res.deviceName, expiresAt: res.expiresAt } : null;
  } catch (error) {
    const status = (error as { httpStatus?: number })?.httpStatus;
    // A timeout, sign-in problem or rate limit says nothing about the code.
    if (status && [400, 404, 410, 422].includes(status)) return null;
    throw error;
  }
}

export async function resolveTvPairing(code: string, approve: boolean): Promise<void> {
  await apiCall('/api/tv/pair/approve', {
    method: 'POST',
    body: approve ? { code } : { code, reject: true },
    requiresAuth: true,
  });
}

/** A post one of this account's televisions is showing right now. */
export interface TvNowPlaying {
  id: string;
  deviceName: string;
  tokenId: number;
  title: string;
  /** Read from the post by the server, never sent by the television. */
  creatorAddress: string;
  creatorName: string | null;
}

export async function getTvNowPlaying(): Promise<TvNowPlaying[]> {
  const res = await apiCall<{ playing?: TvNowPlaying[] }>('/api/tv/now', { requiresAuth: true });
  return Array.isArray(res?.playing) ? res.playing : [];
}

/** The tip already went through; this only lets the television say so. */
export async function tellTvAboutTip(id: string, amount: number, recipientName?: string | null): Promise<void> {
  await apiCall(`/api/tv/now/${encodeURIComponent(id)}/tipped`, {
    method: 'POST',
    body: { amount, recipientName },
    requiresAuth: true,
  });
}
