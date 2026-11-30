import { describe, expect, it } from 'vitest';
import { rankSupporters } from '@/lib/early-access';

const A = '0x' + 'a'.repeat(40);
const B = '0x' + 'b'.repeat(40);

describe('rankSupporters', () => {
  it('ranks by shipped count and folds old username rows into the wallet', () => {
    const rows = [
      { author_wallet_address: A, author_username: 'araf' },
      { author_wallet_address: 'araf', author_username: null },
      { author_wallet_address: A.toUpperCase().replace('0X', '0x'), author_username: 'araf' },
      { author_wallet_address: B, author_username: 'jules' },
      { author_wallet_address: 'solo', author_username: null },
    ];
    const top = rankSupporters(rows);
    expect(top.map(r => [r.username, r.shipped])).toEqual([['araf', 3], ['jules', 1], ['solo', 1]]);
    expect(top[0].key).toBe(A);
  });
});
