/**
 * The store inside an Arcade game.
 *
 * The game draws the shelf. It never touches tokens: it names a thing, this page
 * asks the player in our own dialog, and the server sets the price, takes the
 * tokens and keeps who owns what. Every message carries the game's own number `n`
 * and gets one answer with the same number:
 *
 *   { source: '<exitSource>', type: 'store', n }
 *   { ..., type: 'store-buy', n, item, tokens }
 *   { ..., type: 'store-take', n, copy, tokens }   buy another player's copy
 *   { ..., type: 'store-ask', n, copy, ask }       sell for `ask`, or null to take it back
 *   { ..., type: 'store-bid', n, copy, tokens }    offer less, or null to take the offer back
 *   { ..., type: 'store-accept', n, copy, tokens } say yes to the offer on your own copy
 *   { ..., type: 'store-market', n, item?, mine? }  price moves, volume, last sales
 *     ->  { source: 'arcade-store', n, market?, error? }
 *   { ..., type: 'store-topup' | 'store-signin' }  no answer
 *     ->  { source: 'arcade-store', n, state?, error? }
 *
 * `tokens` is the price the player was looking at. The question shows the
 * server's price, and a different one is turned down before it is asked.
 */
import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { translateCopy } from '@/i18n/copy';
import { askConfirm } from '@/lib/ask';
import { askSignIn } from '@/lib/ask-sign-in';
import { gameStore, gameStoreAccept, gameStoreAsk, gameStoreBid, gameStoreBuy, gameStoreMarket, gameStoreTake, type GameStore } from '@/lib/api/dehub/games';

type StoreMessage = { source?: string; type?: string; n?: unknown; item?: unknown; copy?: unknown; tokens?: unknown; ask?: unknown; mine?: unknown };

/** Turned down before the server was asked. */
class Refused extends Error {
  constructor(readonly errorCode: string) { super(errorCode); }
}

export function useGameStore(
  source: string | undefined,
  slug: string,
  frame: RefObject<HTMLIFrameElement>,
  wallet: string | null,
  kids: boolean,
  onTopup: () => void,
): () => void {
  const queryClient = useQueryClient();
  const loaded = useRef(false);
  const reload = useRef<() => void>(() => {});
  useEffect(() => {
    if (!source) return;
    let gone = false;
    let busy = false;
    let state: GameStore | null = null;
    const say = (message: object) => {
      if (!gone) frame.current?.contentWindow?.postMessage({ source: 'arcade-store', ...message }, '*');
    };
    const load = async () => (state = await gameStore(slug, !!wallet));

    const trade = async (m: StoreMessage): Promise<GameStore> => {
      if (kids) throw new Refused('CHILD');
      const now = state ?? await load();
      const ask = (text: string, action: string) => askConfirm(text, { action }).then(yes => { if (!yes) throw new Refused('CANCELLED'); });
      // What Riftn keeps of a sale between players, when it keeps anything.
      const feeNote = (key: string, defaultValue: string) => (now.fee ? ` ${translateCopy(key, { defaultValue, seller: 100 - now.fee, fee: now.fee })}` : '');
      const nameOf = (id: string) => now.items.find(i => i.id === id)?.name ?? '';

      if (m.type === 'store-buy') {
        const item = now.items.find(i => i.id === m.item);
        if (!item) throw new Refused('NO_ITEM');
        if (item.price !== m.tokens) throw new Refused('PRICE_CHANGED');
        await ask(translateCopy('arcade.storeBuyAsk', { defaultValue: 'Spend {{amount}} tokens on {{name}}?', amount: item.price, name: item.name }), translateCopy('arcade.storeBuy', { defaultValue: 'Buy' }));
        return gameStoreBuy(slug, item.id, item.price);
      }
      if (m.type === 'store-take') {
        const copy = now.market.find(c => c.copy === m.copy);
        if (!copy) throw new Refused('GONE');
        if (copy.ask !== m.tokens) throw new Refused('PRICE_CHANGED');
        await ask(translateCopy('arcade.storeTakeAsk', {
          defaultValue: 'Spend {{amount}} tokens on {{name}}, number {{no}}?',
          amount: copy.ask, name: nameOf(copy.item), no: copy.no }) + feeNote('arcade.storeTakeFee', 'The seller gets {{seller}}% and Riftn gets {{fee}}%.'), translateCopy('arcade.storeBuy', { defaultValue: 'Buy' }));
        return gameStoreTake(slug, copy.copy, copy.ask);
      }
      if (m.type === 'store-bid') {
        const copy = now.market.find(c => c.copy === m.copy);
        if (!copy) throw new Refused('GONE');
        if (m.tokens === null) return gameStoreBid(slug, copy.copy, null);
        if (typeof m.tokens !== 'number' || !Number.isInteger(m.tokens) || m.tokens < now.least || m.tokens > now.most) throw new Refused('BAD_ASK');
        if (m.tokens >= copy.ask) throw new Refused('BID_HIGH');
        if (m.tokens <= (copy.bid ?? 0)) throw new Refused('BID_LOW');
        await ask(translateCopy('arcade.storeBidAsk', {
          defaultValue: "Bid {{amount}} tokens on {{name}}, number {{no}}? They are held for up to 3 days and come back if you don't win.",
          amount: m.tokens, name: nameOf(copy.item), no: copy.no }), translateCopy('arcade.storeBid', { defaultValue: 'Bid' }));
        return gameStoreBid(slug, copy.copy, m.tokens);
      }
      const mine = now.owned.find(c => c.copy === m.copy);
      if (!mine) throw new Refused('NOT_YOURS');
      if (m.type === 'store-accept') {
        if (!mine.bid) throw new Refused('GONE');
        if (mine.bid !== m.tokens) throw new Refused('PRICE_CHANGED');
        await ask(translateCopy('arcade.storeSellAsk', {
          defaultValue: 'Sell {{name}} for {{amount}} tokens?',
          amount: mine.bid, name: nameOf(mine.item) }) + feeNote('arcade.storeSellFee', 'You get {{seller}}% and Riftn gets {{fee}}%.'), translateCopy('arcade.storeSell', { defaultValue: 'Sell' }));
        return gameStoreAccept(slug, mine.copy, mine.bid);
      }
      if (m.ask === null) return gameStoreAsk(slug, mine.copy, null);
      if (typeof m.ask !== 'number' || !Number.isInteger(m.ask) || m.ask < now.least || m.ask > now.most) throw new Refused('BAD_ASK');
      await ask(translateCopy('arcade.storeSellAsk', {
        defaultValue: 'Sell {{name}} for {{amount}} tokens?',
        amount: m.ask, name: nameOf(mine.item) }) + feeNote('arcade.storeSellFee', 'You get {{seller}}% and Riftn gets {{fee}}%.'), translateCopy('arcade.storeSell', { defaultValue: 'Sell' }));
      return gameStoreAsk(slug, mine.copy, m.ask);
    };

    const onMessage = async (event: MessageEvent<StoreMessage | null>) => {
      const m = event.data;
      const game = frame.current?.contentWindow;
      if (!game || event.source !== game || m?.source !== source || typeof m.type !== 'string') return;
      if (m.type === 'store-signin') return askSignIn({ path: `/arcade/${slug}` });
      if (m.type === 'store-topup') return wallet && !kids ? onTopup() : undefined;
      if (m.type === 'store') {
        loaded.current = true;
        return load().then(s => say({ n: m.n, state: s }), () => say({ n: m.n, error: 'OFF' }));
      }
      if (m.type === 'store-market') {
        const about = { item: typeof m.item === 'string' ? m.item : undefined, mine: m.mine === true && !!wallet };
        return gameStoreMarket(slug, about, about.mine).then(market => say({ n: m.n, market }), () => say({ n: m.n, error: 'OFF' }));
      }
      if (!['store-buy', 'store-take', 'store-ask', 'store-bid', 'store-accept'].includes(m.type)) return;
      if (busy) return say({ n: m.n, error: 'BUSY' });
      if (!wallet) { askSignIn({ path: `/arcade/${slug}` }); return say({ n: m.n, error: 'CANCELLED' }); }
      busy = true;
      try {
        state = await trade(m);
        say({ n: m.n, state });
        if (m.type !== 'store-ask') void queryClient.invalidateQueries({ queryKey: ['app-tokens-me'] });
      } catch (err) {
        const error = (err as { errorCode?: string })?.errorCode ?? 'FAILED';
        // Show what is true now: a price that moved, or something that sold.
        const fresh = error === 'CANCELLED' ? state : await load().catch(() => null);
        say({ n: m.n, error, ...(fresh ? { state: fresh } : {}) });
      } finally {
        busy = false;
      }
    };
    window.addEventListener('message', onMessage);
    // Signing in part way through: the game hears about its balance by itself.
    reload.current = () => { if (loaded.current) void load().then(s => say({ state: s }), () => {}); };
    reload.current();
    return () => { gone = true; reload.current = () => {}; window.removeEventListener('message', onMessage); };
  }, [source, slug, frame, wallet, kids, onTopup, queryClient]);
  /** Tokens were bought: a store that is open shows the new balance. */
  return useCallback(() => reload.current(), []);
}
