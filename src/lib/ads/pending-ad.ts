/** The ad waiting for its payment. Survives the trip to the card shop and back. */
export interface PendingAd { id: string; status: string; usd: number }

// Before checkout the draft belongs to this page only. Persist a copy only
// alongside the receipt we actually opened, never as a free-standing draft.
let waiting: PendingAd | null = null;

export function rememberPendingAd(ad: PendingAd | null) {
  waiting = ad;
}

export function pendingAd(): PendingAd | null {
  return waiting;
}

const CHECKOUT = 'riftn.ads.checkout';

// A Buy receipt credits the wallet too. Only an order started here authorizes
// the second transfer from the wallet to ads. Keep it tied to its original draft.
export function rememberAdCheckout(receipt: string, wallet: string, tokens: number, ad: PendingAd | null) {
  if (!/^[a-f0-9]{64}$/.test(receipt) || !wallet) throw new Error('Missing checkout details');
  sessionStorage.setItem(CHECKOUT, JSON.stringify({
    receipt, wallet: wallet.toLowerCase(), tokens, ad, expires: Date.now() + 60 * 60_000,
  }));
}

export function adCheckout(receipt: string, wallet?: string | null) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(CHECKOUT) ?? 'null') as {
      receipt: string; wallet: string; tokens: number; ad: PendingAd | null; expires: number;
    } | null;
    if (!saved || !wallet || saved.wallet !== wallet.toLowerCase() || saved.receipt !== receipt ||
        !(saved.expires > Date.now()) || !Number.isSafeInteger(saved.tokens) || saved.tokens <= 0) return null;
    return saved;
  } catch { return null; }
}

export function forgetAdCheckout(receipt: string) {
  try {
    if (JSON.parse(sessionStorage.getItem(CHECKOUT) ?? 'null')?.receipt !== receipt) return;
    sessionStorage.removeItem(CHECKOUT);
    rememberPendingAd(null);
  } catch { /* The receipt alone cannot authorize a transfer. */ }
}
