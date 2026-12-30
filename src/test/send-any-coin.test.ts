// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { PublicKey, SystemProgram } from '@solana/web3.js';

const rpc = vi.fn();
vi.mock('@/lib/wallet/rpc', () => ({ walletRpc: (...args: unknown[]) => rpc(...args) }));

import { amountUnits, cleanAmount, maxSendable, networkFeeCovered, networkFeeSymbol, recipientProblem } from '@/lib/wallet/coin-send';
import { buildSolanaSend } from '@/lib/solana/send';
import { tokenAccountAddress } from '@/lib/solana/token-account';
import type { WalletToken } from '@/lib/wallet/tokens';

const ME = '0x1111111111111111111111111111111111111111';
const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const coin = (over: Partial<WalletToken>): WalletToken => ({ address: USDC, symbol: 'USDC', name: '', decimals: 6, balance: 1_500_000n, formattedBalance: '1.5', chainId: 8453, ...over });
const native = (chainId: WalletToken['chainId'], balance: bigint, decimals = 18) => coin({ address: '0x0', isNative: true, chainId, balance, decimals });

describe('who a coin can go to', () => {
  it('takes a good address and refuses the ones that lose money', () => {
    expect(recipientProblem('0x2222222222222222222222222222222222222222', coin({}), ME)).toBeNull();
    expect(recipientProblem('0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02914', coin({}), ME)).toBe('invalid'); // one letter off
    expect(recipientProblem(`0x${'0'.repeat(40)}`, coin({}), ME)).toBe('invalid');
    expect(recipientProblem(ME, coin({}), ME)).toBe('self');
    expect(recipientProblem(USDC, coin({}), ME)).toBe('coin');
    expect(recipientProblem(ME, native(101, 1n, 9), null)).toBe('invalid'); // 0x address on Solana
  });
});

describe('amounts and fees', () => {
  it('keeps every digit and never more than the coin has', () => {
    expect(cleanAmount('12,5000001', 6)).toBe('12.500000');
    expect(amountUnits('0.1', 18)).toBe(10n ** 17n);
    expect(amountUnits('0', 6)).toBeNull();
    expect(amountUnits('.', 6)).toBeNull();
  });

  it('sends everything when the fee is on us, and keeps the fee back when it is not', async () => {
    rpc.mockResolvedValue('0x3b9aca00'); // 1 gwei
    expect(networkFeeCovered(8453, true)).toBe(true);
    expect(networkFeeCovered(8453, false)).toBe(false);
    expect(networkFeeCovered(5042, true)).toBe(false);
    expect(networkFeeCovered(1, true)).toBe(false);
    expect(await maxSendable(coin({}), false)).toBe('1.5');
    expect(await maxSendable(native(8453, 10n ** 18n), true)).toBe('1');
    expect(await maxSendable(native(8453, 10n ** 18n), false)).toBe('0.999937');
    expect(await maxSendable(native(101, 5000n, 9), true)).toBe('0');
    expect([1, 56, 5042, 101].map(networkFeeSymbol)).toEqual(['ETH', 'BNB', 'USDC', 'SOL']);
  });
});

describe('Solana transfers', () => {
  const from = '7YttLkHDoNj9wyDur5pM1ejNaAvT9X4eqaYcHQqtj2G5';
  const to = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM';
  const mint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
  const token = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
  const accounts = [new PublicKey(to), new PublicKey('Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB')];
  const connection = (over: { sol?: number; recipient?: unknown; held?: string[]; ready?: boolean } = {}) => ({
    getBalance: async () => over.sol ?? 1e9,
    getMinimumBalanceForRentExemption: async (size: number) => (size ? 2_039_280 : 890_880),
    getLatestBlockhash: async () => ({ blockhash: from, lastValidBlockHeight: 1 }),
    getParsedTokenAccountsByOwner: async () => ({ value: (over.held ?? ['400', '600']).map((amount, i) => ({ pubkey: accounts[i], account: { owner: token, data: { parsed: { info: { tokenAmount: { amount } } } } } })) }),
    getAccountInfo: async (key: PublicKey) => (key.toBase58() === to
      ? over.recipient === undefined ? { owner: SystemProgram.programId, lamports: 1e9 } : over.recipient
      
      : key.toBase58() === mint ? { owner: token }
      : over.ready ? { data: new Uint8Array(165) } : null),
  }) as any;
  it('works out the same token account as Solana does', () => {
    const [expected] = PublicKey.findProgramAddressSync([new PublicKey(from).toBuffer(), token.toBuffer(), new PublicKey(mint).toBuffer()], new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL'));
    expect(tokenAccountAddress(from, mint, token.toBase58())).toBe(expected.toBase58());
  });

  const problem = (run: Promise<unknown>) => run.then(() => 'sent', error => error.problem);

  it('is one plain SOL transfer of the full amount, with nothing for Riftn', async () => {
    const { transaction } = await buildSolanaSend(connection(), { from, to, mint: null, units: 5_000_000n, decimals: 9 });
    expect(transaction.instructions).toHaveLength(1);
    expect(transaction.instructions[0].data.readBigUInt64LE(4)).toBe(5_000_000n);
    expect(transaction.instructions[0].keys.map(key => key.pubkey.toBase58())).toEqual([from, to]);
  });

  it('opens the token account once and gathers a split balance', async () => {
    const first = (await buildSolanaSend(connection(), { from, to, mint, units: 900n, decimals: 6 })).transaction.instructions;
    expect(first).toHaveLength(3);
    expect(first.slice(1).map(step => [step.data[0], step.data.readBigUInt64LE(1), step.data[9]])).toEqual([[12, 600n, 6], [12, 300n, 6]]);
    const next = (await buildSolanaSend(connection({ ready: true }), { from, to, mint, units: 600n, decimals: 6 })).transaction.instructions;
    expect(next).toHaveLength(1);
  });

  it('stops anything that would fail or strand coins', async () => {
    const sol = (units: bigint, over = {}) => problem(buildSolanaSend(connection(over), { from, to, mint: null, units, decimals: 9 }));
    expect(await sol(2n * 10n ** 9n)).toBe('insufficient');
    expect(await sol(10n ** 9n)).toBe('needsSolForFee');
    expect(await sol(10n ** 9n - 5000n)).toBe('sent');
    expect(await sol(10n ** 9n - 6000n)).toBe('tooSmall');
    expect(await sol(1000n, { recipient: null })).toBe('tooSmall');
    expect(await sol(10n ** 7n, { recipient: { owner: token, lamports: 1e9 } })).toBe('badAddress');
    expect(await problem(buildSolanaSend(connection(), { from, to, mint, units: 1001n, decimals: 6 }))).toBe('insufficient');
    expect(await problem(buildSolanaSend(connection({ sol: 1e6 }), { from, to, mint, units: 10n, decimals: 6 }))).toBe('needsSolForFee');
  });
});
