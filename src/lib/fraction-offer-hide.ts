/**
 * Fraction offers someone hid for themselves.
 *
 * An open offer is for anyone who holds fractions of the post, so a person
 * who sold out can't decline it for everyone else. They can hide it on their
 * own device instead. Kept per wallet, newest 200.
 */
const key = (wallet: string) => `riftn.hiddenFractionOffers.${wallet}`;
const MAX = 200;

export function hiddenOfferIds(wallet: string | null | undefined): Set<string> {
  if (!wallet) return new Set();
  try {
    const raw = localStorage.getItem(key(wallet.toLowerCase()));
    const list = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(list) ? list.filter((v) => typeof v === 'string') : []);
  } catch {
    return new Set();
  }
}

export function hideOfferForMe(wallet: string | null | undefined, offerId: string): void {
  if (!wallet || !offerId) return;
  const ids = [...hiddenOfferIds(wallet)].filter((id) => id !== offerId);
  ids.push(offerId);
  try {
    localStorage.setItem(key(wallet.toLowerCase()), JSON.stringify(ids.slice(-MAX)));
  } catch {
    // Storage full or off: the offer just shows again next time.
  }
}
