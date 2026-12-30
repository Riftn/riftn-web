import { describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';
import { describeCost } from '../MintChainSheet';
import type { MintFeeQuoteResponse } from '@/lib/api/dehub';

const t = ((_: string, o: { defaultValue: string; usd?: string; amount?: string }) =>
  o.defaultValue.replace('{{usd}}', o.usd ?? '').replace('{{amount}}', o.amount ?? '')) as unknown as TFunction;
const quote = (more: Partial<MintFeeQuoteResponse>) => more as MintFeeQuoteResponse;

describe('what a mint costs', () => {
  it('never says "about less than"', () => {
    expect(describeCost(quote({ gasCostUsd: 0.002, gasCost: 0.0000012, gasSymbol: 'ETH' }), false, t)?.primary).toBe('< $0.01 gas');
    expect(describeCost(quote({ chargeable: true, amount: 12, symbol: 'tokens', retailUsd: 0.004 }), true, t)?.secondary).toBe('< $0.01, gas included');
    expect(describeCost(quote({ gasCostUsd: 1.5, gasCost: 0.001, gasSymbol: 'ETH' }), false, t)?.primary).toBe('≈ $1.50 gas');
  });

  it('never calls a mint free where the wallet pays the network fee', () => {
    const cost = describeCost(quote({ ownGas: true, chargeable: false, amount: 0.0003, gasCostUsd: 0.5, gasCost: 0.0003, gasSymbol: 'ETH' }), true, t);
    expect(cost).toMatchObject({ primary: '≈ $0.50 gas', amount: '0.0003 ETH' });
  });

  it('gives the bare amount to a row', () => {
    expect(describeCost(quote({ gasCostUsd: 1.5, gasCost: 0.001, gasSymbol: 'ETH' }), false, t)?.amount).toBe('0.001 ETH');
  });
});
