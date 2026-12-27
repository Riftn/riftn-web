/** Opens the pairing inside the wallet app on the same phone. */
export const PHONE_WALLETS = [
  { name: 'MetaMask', link: 'https://metamask.app.link/wc?uri=', scheme: 'metamask', android: 'io.metamask' },
  { name: 'Trust Wallet', link: 'https://link.trustwallet.com/wc?uri=', scheme: 'trust', android: 'com.wallet.crypto.trustapp' },
  { name: 'SafePal', link: 'https://link.safepal.io/wc?uri=', scheme: 'safepalwallet', android: 'io.safepal.wallet' },
];

/**
 * Android goes straight to the wallet app: the wallet's website can open even
 * with the app installed, and "Open" there starts it without the pairing.
 */
export function pairingLink(app: (typeof PHONE_WALLETS)[number], uri: string, android = /Android/i.test(navigator.userAgent)): string {
  const page = `${app.link}${encodeURIComponent(uri)}`;
  if (!android) return page;
  return `intent://wc?uri=${encodeURIComponent(uri)}#Intent;scheme=${app.scheme};package=${app.android};S.browser_fallback_url=${encodeURIComponent(page)};end`;
}
