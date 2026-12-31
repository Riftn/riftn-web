import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useFractionPortfolio } from '../use-fraction-portfolio';

const VIEWER = vi.hoisted(() => '0x' + 'a'.repeat(40));
const mock = vi.hoisted(() => ({
  collected: vi.fn(),
  editions: vi.fn(),
  notifications: vi.fn(),
  trades: [] as { token_id: number; chain_id: number }[],
  balance: vi.fn(),
  binder: vi.fn(),
}));

vi.mock('@tanstack/react-query', () => ({ useQuery: (options: unknown) => options }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ walletAddress: VIEWER }) }));
vi.mock('@/lib/api/dehub/core', () => ({ getAuthToken: () => 'mock', DEHUB_API_REQUEST_BASE: '' }));
vi.mock('@/lib/api/dehub/feed', () => ({
  getMyPosts: async () => ({ result: [] }),
  searchNFTs: async () => ({ data: [] }),
}));
vi.mock('@/lib/api/dehub/notifications', () => ({ getNotifications: mock.notifications }));
vi.mock('@/lib/cards/card-data', () => ({ fetchCardBinder: mock.binder }));
vi.mock('@/lib/market/collected', () => ({ fetchCollected: mock.collected }));
vi.mock('@/lib/api/dehub/collect', () => ({ fetchEditions: mock.editions, fetchDeletedPosts: async () => null }));
vi.mock('@/lib/api/token-holders', () => ({
  DEHUB_CONTRACTS: { 8453: '0xcollection' },
  getFractionBalances: async () => null,
  getFractionBalance: mock.balance,
}));
vi.mock('@/lib/fraction-thumb', () => ({ fractionImageFor: () => null }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      const rows = table === 'fraction_trades' ? mock.trades : [];
      const builder = {
        select: () => builder,
        or: () => builder,
        ilike: () => builder,
        order: () => builder,
        range: async (start: number, end: number) => ({ data: rows.slice(start, end + 1) }),
        limit: async (size: number) => ({ data: rows.slice(0, size) }),
      };
      return builder;
    },
  },
}));

function query(address = VIEWER, refreshOnMount = false, includeWallet = false) {
  // eslint-disable-next-line react-hooks/rules-of-hooks
  return useFractionPortfolio(address, { refreshOnMount, includeWallet }) as unknown as { queryKey: unknown[]; refetchOnMount?: string; queryFn: () => Promise<unknown[]> };
}

beforeEach(() => {
  vi.stubGlobal('fetch', async () => ({ status: 200 }));
  mock.collected.mockReset();
  mock.editions.mockReset().mockResolvedValue({ items: {} });
  mock.trades = [];
  mock.binder.mockReset().mockRejectedValue(new Error('offline'));
  mock.balance.mockReset().mockResolvedValue(0);
  mock.notifications.mockReset().mockResolvedValue({ items: [] });
});

afterEach(() => { vi.unstubAllGlobals(); });

describe('fraction portfolio', () => {
  const asset = { chainId: 8453, contract: '0xCollection', standard: 'erc1155', riftnPost: true, tokenId: '42', balance: '999' };
  const edition = { chainId: 8453, minted: true, supply: 1000, creationKind: 'fraction' };

  it('finds a direct gift on a later wallet page and uses only the verified balance', async () => {
    mock.collected.mockResolvedValueOnce({ items: [], more: { 8453: 'next', 1: 'unrelated' } })
      .mockResolvedValueOnce({ items: [asset, asset, { ...asset, tokenId: '43' }], more: { 8453: 'next' } });
    mock.editions.mockResolvedValue({ items: { 42: edition, 43: edition } });
    mock.balance.mockImplementation(async (_, id) => id === '42' ? 17 : 0);
    const result = await query(VIEWER, true, true).queryFn();
    expect(result).toMatchObject([{ tokenId: '42', chainId: 8453, balance: 17, isCreator: false }]);
    expect(mock.collected).toHaveBeenCalledTimes(2);
    expect(mock.collected).toHaveBeenLastCalledWith(VIEWER, 8453, 'next');
    expect(mock.balance).toHaveBeenCalledTimes(2);
  });

  it('names a held post from your cards in one read, without asking for the post itself', async () => {
    const asked = vi.fn(async () => ({ status: 200 }));
    vi.stubGlobal('fetch', asked);
    mock.collected.mockResolvedValue({ items: [asset], more: {} });
    mock.editions.mockResolvedValue({ items: { 42: edition } });
    mock.balance.mockResolvedValue(1000);
    mock.binder.mockResolvedValue({ cards: [{ tokenId: '42', chainId: 8453, title: 'World Cup', postType: 'video' }] });
    expect(await query(VIEWER, true, true).queryFn()).toMatchObject([{ tokenId: '42', title: 'World Cup', postType: 'video' }]);
    expect(asked).not.toHaveBeenCalled();
  });

  it('excludes unrelated collections, NFTs and unverified editions', async () => {
    mock.collected.mockResolvedValue({ items: [
      { ...asset, contract: 'another' }, { ...asset, standard: 'erc721' }, { ...asset, riftnPost: false },
      { ...asset, chainId: 1 }, { ...asset, tokenId: 'bad' },
      ...['44', '45', '46', '47'].map(tokenId => ({ ...asset, tokenId })),
    ], more: {} });
    mock.editions.mockResolvedValue({ items: {
      44: { ...edition, creationKind: 'nft' }, 45: { ...edition, chainId: 56 }, 46: { ...edition, minted: false },
    } });
    expect(await query(VIEWER, true, true).queryFn()).toEqual([]);
    expect(mock.editions).toHaveBeenCalledWith(['44', '45', '46', '47']);
    expect(mock.balance).not.toHaveBeenCalled();
  });

  it('checks later edition batches even when an earlier batch fails', async () => {
    const items = Array.from({ length: 101 }, (_, i) => ({ ...asset, tokenId: String(i + 1) }));
    mock.collected.mockResolvedValue({ items, more: {} });
    mock.editions.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ items: { 101: edition } });
    mock.balance.mockResolvedValue(12);
    expect(await query(VIEWER, true, true).queryFn()).toMatchObject([{ tokenId: '101', balance: 12 }]);
    expect(mock.editions.mock.calls[0][0]).toHaveLength(100);
    expect(mock.editions).toHaveBeenLastCalledWith(['101']);
  });

  it('keeps known holdings when the wallet read fails', async () => {
    mock.collected.mockRejectedValue(new Error('offline'));
    mock.trades = [{ chain_id: 8453, token_id: 7 }];
    mock.balance.mockResolvedValue(16);
    expect(await query(VIEWER, true, true).queryFn()).toMatchObject([{ tokenId: '7', balance: 16 }]);
  });

  it('leaves a gifted NFT copy to your NFTs', async () => {
    mock.trades = [{ chain_id: 8453, token_id: 7 }, { chain_id: 8453, token_id: 8 }];
    mock.editions.mockResolvedValue({ items: { 7: { ...edition, supply: 111, creationKind: 'nft' }, 8: edition } });
    mock.balance.mockResolvedValue(1);
    expect(await query().queryFn()).toMatchObject([{ tokenId: '8' }]);
  });

  it('isolates Mine from other accounts and ignores hidden inventory', async () => {
    await query('0x' + 'b'.repeat(40), true, true).queryFn();
    await query(VIEWER).queryFn();
    expect(mock.collected).not.toHaveBeenCalled();
    const mine = query(VIEWER, true, true);
    expect(mine.queryKey).not.toEqual(query(VIEWER).queryKey);
    mock.collected.mockResolvedValue({ hidden: true, items: [asset], more: {} });
    expect(await mine.queryFn()).toEqual([]);
    expect(mock.editions).not.toHaveBeenCalled();
  });

  it('refreshes Mine even when the shared portfolio cache is fresh', () => {
    expect(query(VIEWER, true).refetchOnMount).toBe('always');
    expect(query().refetchOnMount).toBeUndefined();
  });

  it('keeps market holdings when the inbox is unavailable', async () => {
    mock.notifications.mockRejectedValue(new Error('offline'));
    mock.trades = [{ chain_id: 8453, token_id: 4 }];
    mock.balance.mockResolvedValue(10);
    expect(await query().queryFn()).toMatchObject([{ tokenId: '4', balance: 10 }]);
  });

  it('finds a gift on a later page and checks the current balance on its chain', async () => {
    const gift = { _id: 'gift', type: 'fraction_gift', address: VIEWER.toUpperCase(), tokenId: 7, metadata: { chainId: 56 } };
    mock.notifications.mockImplementation(async (page, limit) => ({
      items: page === 1
        ? Array.from({ length: limit }, (_, i) => ({ ...gift, _id: String(i), tokenId: 8 }))
        : [gift, gift, { ...gift, tokenId: 9, address: '0xother' }, { ...gift, tokenId: 10, type: 'like' }],
    }));
    mock.trades = [{ chain_id: 8453, token_id: 7 }];
    mock.balance.mockImplementation(async (_, id, chain) => id === '8' || chain === 8453 ? 0 : 25);
    expect(await query().queryFn()).toMatchObject([{ tokenId: '7', chainId: 56, balance: 25, isCreator: false }]);
    expect(mock.balance).toHaveBeenCalledTimes(3);
  });

  it('checks trades past 200 without reading the viewer’s gifts on another profile', async () => {
    mock.trades = Array.from({ length: 201 }, (_, i) => ({ token_id: i === 200 ? 9 : 1, chain_id: 8453 }));
    mock.balance.mockImplementation(async (_, id) => id === '9' ? 50 : 0);
    expect(await query('0xother').queryFn()).toMatchObject([{ tokenId: '9', balance: 50 }]);
    expect(mock.notifications).not.toHaveBeenCalled();
  });
});
