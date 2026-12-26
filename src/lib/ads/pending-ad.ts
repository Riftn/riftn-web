/** The ad waiting for its payment. Survives the trip to the card shop and back. */
export interface PendingAd { id: string; status: string; usd: number }

const KEY = 'riftn.ads.pending';

export function rememberPendingAd(ad: PendingAd | null) {
  try {
    if (ad) sessionStorage.setItem(KEY, JSON.stringify(ad));
    else sessionStorage.removeItem(KEY);
  } catch { /* private mode: the ad stays a draft */ }
}

export function pendingAd(): PendingAd | null {
  try {
    const ad = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as PendingAd | null;
    return ad?.id && ad.status ? ad : null;
  } catch { return null; }
}
