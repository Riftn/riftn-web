import { expect, it, vi } from 'vitest';

const asked: any[] = [];
const init = vi.hoisted(() => vi.fn());
vi.mock('@walletconnect/ethereum-provider', () => ({ EthereumProvider: { init } }));
vi.mock('@/lib/wagmi', () => ({ WALLET_CONNECT_PROJECT_ID: 'p' }));
vi.mock('@/lib/wallet-relay', () => ({
  keepRelayAwake: () => () => {}, prepareWalletRelay: async () => {}, waitForWalletSignature: (ask: () => Promise<string>) => ask(),
}));

import { connectByWalletConnect, outsideAddress, signOutside } from '@/lib/wallet/cold-wallet';

it('links a wallet that shows another network than the one it approved', async () => {
  init.mockResolvedValue({
    on: (event: string, tell: (uri: string) => void) => { if (event === 'display_uri') tell('wc:1'); },
    connect: async () => undefined,
    // What the real one does once the wallet shows a network it did not approve.
    request: async ({ method }: { method: string }) => {
      if (method === 'eth_requestAccounts') return [];
      throw new Error('Missing or invalid. request() chainId: eip155:137');
    },
    session: { topic: 'topic', namespaces: { eip155: { accounts: [`eip155:56:0x${'A'.repeat(40)}`] } } },
    signer: { client: { request: async (ask: any) => { asked.push(ask); return '0xsigned'; } } },
  });
  const provider = await connectByWalletConnect(() => {});
  const address = await outsideAddress(provider);
  expect(address).toBe(`0x${'a'.repeat(40)}`);
  expect(await signOutside(provider, address, 'Hi')).toBe('0xsigned');
  expect(asked[0]).toMatchObject({ topic: 'topic', chainId: 'eip155:56', request: { method: 'personal_sign', params: ['0x4869', address] } });
  // The Riftn tokens people kept outside are on BNB Chain and Base.
  expect(init.mock.calls[0][0].optionalChains).toEqual(expect.arrayContaining([56, 8453]));
});
