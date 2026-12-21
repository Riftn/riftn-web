import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useFractionPortfolio } from '../use-fraction-portfolio';

const mock = vi.hoisted(() => ({
  notifications: vi.fn(),
  trades: [] as { token_id: number; chain_id: number }[],
  balance: vi.fn(),
}));

vi.mock('@tanstack/react-query', () => ({ useQuery: (options: unknown) => options }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ walletAddress: '0xviewer' }) }));
vi.mock('@/lib/api/dehub/core', () => ({ getAuthToken: () => 'mock', DEHUB_API_REQUEST_BASE: '' }));
vi.mock('@/lib/api/dehub/feed', () => ({
  getMyPosts: async () => ({ result: [] }),
  searchNFTs: async () => ({ data: [] }),
}));
vi.mock('@/lib/api/dehub/notifications', () => ({ getNotifications: mock.notifications }));
vi.mock('@/lib/api/token-holders', () => ({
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

function query(address = '0xviewer', refreshOnMount = false) {
  // eslint-disable-next-line react-hooks/rules-of-hooks
  return useFractionPortfolio(address, { refreshOnMount }) as unknown as { refetchOnMount?: string; queryFn: () => Promise<unknown[]> };
}

beforeEach(() => {
  vi.stubGlobal('fetch', async () => ({ status: 200 }));
  mock.trades = [];
  mock.balance.mockReset().mockResolvedValue(0);
  mock.notifications.mockReset().mockResolvedValue({ items: [] });
});

afterEach(() => { vi.unstubAllGlobals(); });

describe('fraction portfolio', () => {
  it('refreshes Mine even when the shared portfolio cache is fresh', () => {
    expect(query('0xviewer', true).refetchOnMount).toBe('always');
    expect(query().refetchOnMount).toBeUndefined();
  });

  it('keeps market holdings when the inbox is unavailable', async () => {
    mock.notifications.mockRejectedValue(new Error('offline'));
    mock.trades = [{ chain_id: 8453, token_id: 4 }];
    mock.balance.mockResolvedValue(10);
    expect(await query().queryFn()).toMatchObject([{ tokenId: '4', balance: 10 }]);
  });

  it('finds a gift on a later page and checks the current balance on its chain', async () => {
    const gift = { _id: 'gift', type: 'fraction_gift', address: '0xViewer', tokenId: 7, metadata: { chainId: 56 } };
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
