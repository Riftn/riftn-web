import { expect, it } from 'vitest';
import { pairingLink, PHONE_WALLETS } from './wallet-app-links';

const uri = 'wc:abc@2?relay-protocol=irn&symKey=1';
const trust = PHONE_WALLETS.find(app => app.name === 'Trust Wallet')!;

it('opens the wallet app itself on Android, with its website when it is missing', () => {
  const link = pairingLink(trust, uri, true);
  expect(link.startsWith(`intent://wc?uri=${encodeURIComponent(uri)}#Intent;scheme=trust;package=com.wallet.crypto.trustapp;`)).toBe(true);
  expect(link).toContain(`S.browser_fallback_url=${encodeURIComponent(trust.link + encodeURIComponent(uri))};end`);
});

it('uses the wallet website link everywhere else', () => {
  expect(pairingLink(trust, uri, false)).toBe(`https://link.trustwallet.com/wc?uri=${encodeURIComponent(uri)}`);
});
