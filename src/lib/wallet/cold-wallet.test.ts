import { describe, expect, it, vi } from 'vitest';
import { Interface } from 'ethers';

vi.mock('@/lib/wallet/tokens', () => ({ getAllTokenBalances: vi.fn() }));
vi.mock('@/lib/wallet/rpc', () => ({ walletRpc: vi.fn() }));

import { getAllTokenBalances } from '@/lib/wallet/tokens';
import { walletRpc } from '@/lib/wallet/rpc';
import { findBrowserWallets, readBaseCoins, sendFromOutside, signOutside } from './cold-wallet';

const from = `0x${'1'.repeat(40)}`;
const to = `0x${'2'.repeat(40)}`;
const eth: any = { address: '0x0', symbol: 'ETH', decimals: 18, isNative: true, balance: 0n, chainId: 8453 };
const usdc: any = { address: `0x${'3'.repeat(40)}`, symbol: 'USDC', decimals: 6, balance: 5n, chainId: 8453 };

function wallet(chain: string, follows = true) {
  const calls: [string, any][] = [];
  return {
    calls,
    request: async ({ method, params }: { method: string; params?: any }) => {
      calls.push([method, params]);
      if (method === 'eth_chainId') return chain;
      if (method === 'wallet_switchEthereumChain' && follows) chain = params[0].chainId;
      return method === 'eth_sendTransaction' ? '0xhash' : null;
    },
  };
}
const sent = (w: ReturnType<typeof wallet>) => w.calls.find(([method]) => method === 'eth_sendTransaction')?.[1][0];

describe('cold wallet', () => {
  it('moves ETH on Base, switching the network first', async () => {
    const w = wallet('0x1');
    await sendFromOutside(w, from, to, eth, '0.05');
    expect(sent(w)).toEqual({ from, to, value: '0xb1a2bc2ec50000', chainId: '0x2105' });
  });

  it('sends nothing when the wallet stays on another network', async () => {
    const w = wallet('0x1', false);
    await expect(sendFromOutside(w, from, to, eth, '0.05')).rejects.toThrow('wrong-network');
    expect(sent(w)).toBeUndefined();
  });

  it('moves a token by its own decimals', async () => {
    const w = wallet('0x2105');
    await sendFromOutside(w, from, to, usdc, '1.5');
    const [target, units] = new Interface(['function transfer(address,uint256)']).decodeFunctionData('transfer', sent(w).data);
    expect(sent(w).to).toBe(usdc.address);
    expect([target.toLowerCase(), units]).toEqual([to, 1_500_000n]);
  });

  it('signs the exact text, accents included', async () => {
    const w = wallet('0x2105');
    await signOutside(w, from, 'Link @josé\nNow');
    const [hex, address] = w.calls[0][1];
    expect(Buffer.from(hex.slice(2), 'hex').toString('utf8')).toBe('Link @josé\nNow');
    expect(address).toBe(from);
  });

  it('lists ETH first, keeps empty coins out, and marks a token that is switched off', async () => {
    vi.mocked(getAllTokenBalances).mockResolvedValue([
      { ...usdc, symbol: 'DHB', balance: 0n }, { ...usdc, balance: 0n }, eth,
    ]);
    vi.mocked(walletRpc).mockResolvedValue('0x1');
    expect((await readBaseCoins(from)).map(coin => [coin.symbol, coin.paused])).toEqual([['ETH', false], ['DHB', true]]);
  });

  it('finds wallets that announce themselves, once each', async () => {
    const provider = wallet('0x1');
    const announce = () => {
      for (let i = 0; i < 2; i++) {
        window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: { info: { uuid: `${i}`, rdns: 'io.test', name: 'Test' }, provider } }));
      }
    };
    window.addEventListener('eip6963:requestProvider', announce);
    expect((await findBrowserWallets(5)).map(found => found.name)).toEqual(['Test']);
    window.removeEventListener('eip6963:requestProvider', announce);
  });
});
