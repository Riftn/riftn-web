import { afterEach, expect, it, vi } from 'vitest';
import { getAllDPayTransactions } from '../dpay';

afterEach(() => vi.unstubAllGlobals());

it('counts a card purchase and a crypto purchase as paid', async () => {
  const row = (status_stripe: string) => ({ _id: status_stripe, amount: 100, type: 'buy_token', status_stripe });
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({
    tnxs: [row('complete'), row('succeeded'), row('init'), row('expired'), row('failed')], total: 5,
  })));
  const { transactions } = await getAllDPayTransactions();
  expect(transactions.map(tx => tx.status)).toEqual(['completed', 'completed', 'pending', 'expired', 'failed']);
});
