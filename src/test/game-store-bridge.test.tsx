import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ gameStore: vi.fn(), gameStoreBuy: vi.fn(), gameStoreAsk: vi.fn(), gameStoreTake: vi.fn(), gameStoreMarket: vi.fn(), gameStoreBid: vi.fn(), gameStoreAccept: vi.fn() }));
const askConfirm = vi.hoisted(() => vi.fn());
const askSignIn = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/dehub/games', () => api);
vi.mock('@/lib/ask', () => ({ askConfirm }));
vi.mock('@/lib/ask-sign-in', () => ({ askSignIn }));
import { useGameStore } from '@/lib/game-store-bridge';

const game = { postMessage: vi.fn() } as unknown as Window;
const frame = { current: { contentWindow: game } as HTMLIFrameElement };
const shelf = {
  enabled: true, least: 100, most: 1000, balance: 2000,
  items: [{ id: 'skin-bite', name: 'Bite', tier: 'epic', price: 600, made: 200, left: 9 }],
  market: [{ copy: 'c9', item: 'skin-bite', no: 4, ask: 300, seller: 'nan', mine: false }],
  owned: [{ copy: 'c1', item: 'skin-bite', no: 2, ask: null }],
};
const after = { ...shelf, balance: 1400 };
const say = (data: object, from: Window = game) => act(async () => {
  window.dispatchEvent(new MessageEvent('message', { data: { source: 'smashed', ...data }, source: from }));
});
const answer = (n: number) => vi.mocked(game.postMessage).mock.calls.map(c => c[0] as { n?: number }).find(m => m.n === n);
const onTopup = vi.fn();
const open = (wallet: string | null = '0xme', kids = false) => renderHook(
  ({ who }) => useGameStore('smashed', 'smashed', frame, who, kids, onTopup),
  {
    initialProps: { who: wallet },
    wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>,
  },
);

describe('the store inside a game', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.gameStore.mockResolvedValue(shelf);
    for (const f of [api.gameStoreBuy, api.gameStoreTake, api.gameStoreAsk, api.gameStoreBid, api.gameStoreAccept]) f.mockResolvedValue(after);
    askConfirm.mockResolvedValue(true);
  });

  it('asks first, then buys at the price the server gave', async () => {
    open();
    await say({ type: 'store', n: 1 });
    await say({ type: 'store-buy', n: 2, item: 'skin-bite', tokens: 600 });
    await waitFor(() => expect(answer(2)).toMatchObject({ source: 'arcade-store', state: after }));
    expect(askConfirm.mock.calls[0][0]).toContain('600');
    expect(api.gameStoreBuy).toHaveBeenCalledWith('smashed', 'skin-bite', 600);
  });

  it('tells an open store its new balance after tokens are bought', async () => {
    const { result } = open();
    await act(async () => result.current());
    expect(game.postMessage).not.toHaveBeenCalled();
    await say({ type: 'store', n: 1 });
    api.gameStore.mockResolvedValue({ ...shelf, balance: 7000 });
    await act(async () => result.current());
    expect(vi.mocked(game.postMessage).mock.lastCall?.[0]).toMatchObject({ state: { balance: 7000 } });
  });

  it('spends nothing when the player says no', async () => {
    askConfirm.mockResolvedValue(false);
    open();
    await say({ type: 'store-buy', n: 1, item: 'skin-bite', tokens: 600 });
    await say({ type: 'store-take', n: 2, copy: 'c9', tokens: 300 });
    await say({ type: 'store-ask', n: 3, copy: 'c1', ask: 500 });
    for (const n of [1, 2, 3]) expect(answer(n)).toMatchObject({ error: 'CANCELLED' });
    for (const f of [api.gameStoreBuy, api.gameStoreTake, api.gameStoreAsk]) expect(f).not.toHaveBeenCalled();
  });

  it('mentions a fee only when the server takes one', async () => {
    open();
    await say({ type: 'store-take', n: 1, copy: 'c9', tokens: 300 });
    expect(askConfirm.mock.calls[0][0]).not.toContain('%');
    api.gameStore.mockResolvedValue({ ...shelf, fee: 10 });
    await say({ type: 'store', n: 2 });
    await say({ type: 'store-take', n: 3, copy: 'c9', tokens: 300 });
    expect(askConfirm.mock.calls[1][0]).toContain('90%');
  });

  it('turns down a price the server did not give, and anything made up', async () => {
    open();
    await say({ type: 'store-buy', n: 1, item: 'skin-bite', tokens: 1 });
    await say({ type: 'store-buy', n: 2, item: 'engine', tokens: 1 });
    await say({ type: 'store-take', n: 3, copy: 'c9', tokens: 100 });
    await say({ type: 'store-ask', n: 4, copy: 'c1', ask: 99999 });
    await say({ type: 'store-ask', n: 5, copy: 'c9', ask: 200 });
    expect([1, 2, 3, 4, 5].map(n => (answer(n) as { error?: string }).error)).toEqual(['PRICE_CHANGED', 'NO_ITEM', 'PRICE_CHANGED', 'BAD_ASK', 'NOT_YOURS']);
    expect(askConfirm).not.toHaveBeenCalled();
  });

  it('listens to its own game only', async () => {
    open();
    await say({ type: 'store-buy', n: 1, item: 'skin-bite', tokens: 600 }, window);
    await say({ source: 'other', type: 'store-buy', n: 2, item: 'skin-bite', tokens: 600 });
    expect(askConfirm).not.toHaveBeenCalled();
    expect(game.postMessage).not.toHaveBeenCalled();
  });

  it('sends a signed-out player to sign in, and kids mode nowhere', async () => {
    const out = open(null);
    await say({ type: 'store-buy', n: 1, item: 'skin-bite', tokens: 600 });
    expect(askSignIn).toHaveBeenCalledTimes(1);
    out.unmount();
    open('0xme', true);
    await say({ type: 'store-buy', n: 2, item: 'skin-bite', tokens: 600 });
    await say({ type: 'store-topup' });
    expect(answer(2)).toMatchObject({ error: 'CHILD' });
    expect(onTopup).not.toHaveBeenCalled();
    expect(askConfirm).not.toHaveBeenCalled();
  });

  it('passes on why the server said no, with the shelf as it is now', async () => {
    api.gameStoreBuy.mockRejectedValue(Object.assign(new Error('x'), { errorCode: 'SOLD_OUT' }));
    open();
    await say({ type: 'store-buy', n: 1, item: 'skin-bite', tokens: 600 });
    await waitFor(() => expect(answer(1)).toMatchObject({ error: 'SOLD_OUT', state: shelf }));
  });

  it('fetches prices and sales, and your own only when you are signed in', async () => {
    api.gameStoreMarket.mockResolvedValue({ sales: [] });
    open(null);
    await say({ type: 'store-market', n: 1 });
    await say({ type: 'store-market', n: 2, item: 'skin-bite' });
    await say({ type: 'store-market', n: 3, mine: true });
    expect(answer(1)).toMatchObject({ market: { sales: [] } });
    expect(api.gameStoreMarket.mock.calls.map(c => c.slice(1))).toEqual([
      [{ item: undefined, mine: false }, false], [{ item: 'skin-bite', mine: false }, false], [{ item: undefined, mine: false }, false]]);
  });

  it('bids under the asking price, takes a bid back, and says yes to the one that was shown', async () => {
    api.gameStore.mockResolvedValue({ ...shelf, market: [{ ...shelf.market[0], bid: 150 }], owned: [{ ...shelf.owned[0], ask: 500, bid: 250 }] });
    open();
    await say({ type: 'store', n: 1 });
    for (const [n, tokens] of [[2, 300], [3, 150], [4, 50], [5, 200.5]]) await say({ type: 'store-bid', n, copy: 'c9', tokens });
    await say({ type: 'store-accept', n: 6, copy: 'c1', tokens: 900 });
    expect([2, 3, 4, 5, 6].map(n => (answer(n) as { error?: string }).error)).toEqual(['BID_HIGH', 'BID_LOW', 'BAD_ASK', 'BAD_ASK', 'PRICE_CHANGED']);
    expect(askConfirm).not.toHaveBeenCalled();
    api.gameStoreBid.mockImplementation(() => api.gameStore());
    await say({ type: 'store-bid', n: 7, copy: 'c9', tokens: 200 });
    await say({ type: 'store-bid', n: 8, copy: 'c9', tokens: null });
    await say({ type: 'store-accept', n: 9, copy: 'c1', tokens: 250 });
    expect(askConfirm).toHaveBeenCalledTimes(2);
    expect(api.gameStoreBid.mock.calls).toEqual([['smashed', 'c9', 200], ['smashed', 'c9', null]]);
    expect(api.gameStoreAccept).toHaveBeenCalledWith('smashed', 'c1', 250);
  });

  it('tells the game about the balance after signing in part way through', async () => {
    const page = open(null);
    await say({ type: 'store', n: 1 });
    page.rerender({ who: '0xme' });
    await waitFor(() => expect(api.gameStore).toHaveBeenLastCalledWith('smashed', true));
  });
});
