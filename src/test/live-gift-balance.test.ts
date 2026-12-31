import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const card = readFileSync('src/components/app/cards/LiveStreamCard.tsx', 'utf8');

it('a live gift is checked against the balance that pays for it', () => {
  // The wallet's coin balance is 0 for most people: with Tokens on it blocked every gift.
  expect(card).toContain('const heldTokens = payerUnknown ? null : appTokens ? appGiftBalance : dhbBalance;');
  expect(card).toContain('|| payerUnknown || appTokens) return;');
});
