import { afterEach, describe, expect, it, vi } from 'vitest';
import { deriveBitcoinWords } from '../derive';
import { invoiceForAddress, invoiceSats, readPayTarget } from '../request';
import { lightningOutcome } from '../pay';

const tail = 'p'.repeat(120);

describe('bitcoin words', () => {
  // These are people's money. If this fails, the derivation moved: put it back.
  it('never change for a key', () => {
    expect(deriveBitcoinWords('0x' + '11'.repeat(32))).toBe('youth song hundred ugly joy wave balance inject stick resemble sibling armor');
    expect(deriveBitcoinWords('ab'.repeat(32))).toBe('vocal penalty option luggage tip window planet siren beef alcohol topple knock');
  });
  it('refuse a broken key', () => expect(() => deriveBitcoinWords('0x12')).toThrow());
});

describe('reading a code', () => {
  it('reads the amount of an invoice', () => {
    expect(invoiceSats(`lnbc5u1${tail}`, 'MAINNET')).toBe(500);
    expect(invoiceSats(`lnbc2500n1${tail}`, 'MAINNET')).toBe(250);
    expect(invoiceSats(`LNBC10N1${tail.toUpperCase()}`, 'MAINNET')).toBe(1);
    expect(invoiceSats(`lnbc15n1${tail}`, 'MAINNET')).toBe(2);
    expect(invoiceSats(`lnbc1${tail}`, 'MAINNET')).toBeNull();
  });
  it('keeps test money and real money apart', () => {
    expect(invoiceSats(`lnbcrt5u1${tail}`, 'MAINNET')).toBeUndefined();
    expect(invoiceSats(`lnbcrt5u1${tail}`, 'REGTEST')).toBe(500);
    expect(readPayTarget(`sparkrt1${'q'.repeat(60)}`, 'MAINNET')).toBeNull();
  });
  it('takes what wallets and shops put in a code', () => {
    expect(readPayTarget(` lightning:LNBC5U1${tail.toUpperCase()} `, 'MAINNET')).toMatchObject({ kind: 'invoice', sats: 500 });
    expect(readPayTarget(`bitcoin:bc1qxyz?amount=0.1&lightning=lnbc5u1${tail}`, 'MAINNET')).toMatchObject({ kind: 'invoice', sats: 500 });
    expect(readPayTarget('Mia@Example.com', 'MAINNET')).toEqual({ kind: 'address', value: 'mia@example.com' });
    expect(readPayTarget(`spark1${'q'.repeat(60)}`, 'MAINNET')?.kind).toBe('spark');
  });
  it('takes nothing else', () => {
    for (const text of ['', 'hello', '0x' + 'a'.repeat(40), 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4', 'https://riftn.com']) {
      expect(readPayTarget(text, 'MAINNET')).toBeNull();
    }
  });
});

describe('a Lightning address', () => {
  afterEach(() => vi.unstubAllGlobals());
  const answer = (pr: string, callback = 'https://pay.example/cb') => vi.stubGlobal('fetch', vi.fn(async (url: string) => ({
    json: async () => (url.includes('.well-known') ? { tag: 'payRequest', callback, minSendable: 1000, maxSendable: 1_000_000 } : { pr }),
  })));
  it('is paid only the amount that was reviewed', async () => {
    answer(`lnbc5u1${tail}`);
    await expect(invoiceForAddress('mia@example.com', 500, 'MAINNET')).resolves.toBe(`lnbc5u1${tail}`);
    await expect(invoiceForAddress('mia@example.com', 400, 'MAINNET')).rejects.toMatchObject({ problem: 'address' });
    await expect(invoiceForAddress('mia@example.com', 5000, 'MAINNET')).rejects.toMatchObject({ problem: 'addressAmount' });
  });
  it('must answer over https', async () => {
    answer(`lnbc5u1${tail}`, 'http://pay.example/cb');
    await expect(invoiceForAddress('mia@example.com', 500, 'MAINNET')).rejects.toMatchObject({ problem: 'address' });
  });
});

it('only a clear answer ends a payment', () => {
  expect(lightningOutcome('LIGHTNING_PAYMENT_SUCCEEDED')).toBe('done');
  expect(lightningOutcome('LIGHTNING_PAYMENT_FAILED')).toBe('failed');
  expect(lightningOutcome('TRANSFER_FAILED')).toBe('waiting');
  expect(lightningOutcome('FUTURE_VALUE')).toBe('waiting');
});
