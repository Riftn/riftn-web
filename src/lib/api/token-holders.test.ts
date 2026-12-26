import { afterEach, expect, it, vi } from 'vitest';
import { getAllOwners, getTokenHolders } from './token-holders';

const client = vi.hoisted(() => ({
  getBlockNumber: vi.fn(),
  getLogs: vi.fn(),
  call: vi.fn(),
}));

vi.mock('@/i18n/copy', () => ({ translateCopy: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    functions: { invoke: async () => ({ data: { base: 'https://rpc.example' } }) },
    from: () => ({ select: () => ({ eq: () => ({ limit: async () => ({ data: [] }) }) }) }),
  },
}));
vi.mock('./token-holders-rpc', () => ({
  createChainClient: () => client,
  TRANSFER_SINGLE_ABI: 'single',
  TRANSFER_BATCH_ABI: 'batch',
  encodeFunctionData: ({ args }: { args: string[] }) => args[0],
  decodeFunctionResult: ({ data }: { data: bigint }) => data,
}));

afterEach(() => vi.unstubAllGlobals());

it('drops the original owner after two claims exhaust the supply', async () => {
  const cache = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => cache.get(key),
    setItem: (key: string, value: string) => cache.set(key, value),
  });
  const [owner, first, second] = ['a', 'b', 'c'].map(c => '0x' + c.repeat(40));
  const claims = [first, second].map((to, i) => ({
    args: { from: owner, to, id: 42n, value: i === 0 ? 600n : 400n },
  }));
  let head = 1n;
  client.getBlockNumber.mockImplementation(async () => head);
  client.getLogs.mockImplementation(({ event, toBlock }) =>
    Promise.resolve(event === 'single' ? claims.slice(0, Number(toBlock === 'latest' ? head : toBlock)) : []));
  client.call.mockImplementation(({ data, blockNumber }) => {
    const balances = { [owner]: blockNumber === 2n ? 0n : 400n, [first]: 600n, [second]: 400n };
    return Promise.resolve({ data: balances[data] });
  });

  expect(await getTokenHolders(42, 8453, [owner])).toEqual([
    { address: first, balance: 600, percentage: 60 },
    { address: owner, balance: 400, percentage: 40 },
  ]);
  head = 2n;
  expect(await getTokenHolders(42, 8453, [owner])).toEqual([
    { address: first, balance: 600, percentage: 60 },
    { address: second, balance: 400, percentage: 40 },
  ]);
});

it('lists owners older than the transfer scan from the chain index', async () => {
  const [older, recent] = ['d', 'e'].map(c => '0x' + c.repeat(40));
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
  const fetchOwners = vi.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ owners: [older], pageKey: 'next' }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ owners: [recent], pageKey: null }) });
  vi.stubGlobal('fetch', fetchOwners);
  expect(await getAllOwners('https://base-mainnet.g.alchemy.com/v2/key', '0xc', 42)).toEqual([older, recent]);
  expect(fetchOwners.mock.calls[0][0]).toBe('https://base-mainnet.g.alchemy.com/nft/v3/key/getOwnersForNFT?contractAddress=0xc&tokenId=42');

  // Part of a list is not a list: the caller scans transfers instead.
  fetchOwners.mockReset().mockResolvedValueOnce({ ok: true, json: async () => ({ owners: [older], pageKey: 'next' }) }).mockResolvedValueOnce({ ok: false });
  expect(await getAllOwners('https://base-mainnet.g.alchemy.com/v2/key', '0xc', 42)).toBeNull();
  expect(await getAllOwners('https://mainnet.base.org', '0xc', 42)).toBeNull();
});
