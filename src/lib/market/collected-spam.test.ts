import { expect, it } from 'vitest';
import { isSpamNft } from './collected';

it('hides flagged NFTs, never a Riftn post', () => {
  expect(isSpamNft({ spam: true })).toBe(true);
  expect(isSpamNft({ spam: true, riftnPost: true })).toBe(false);
  expect(isSpamNft({})).toBe(false);
});
