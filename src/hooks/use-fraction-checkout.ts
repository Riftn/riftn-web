import { useTranslation as _useCopy } from 'react-i18next';
/**
 * Fraction Checkout
 * =================
 * Every write in the fraction market that moves value, against the
 * `fraction-checkout` edge function.
 *
 * The rules are the ones live-checkout established for store orders, and they
 * are here for the same reason — the fraction panel used to break all of them:
 *
 * - **The client never prices anything.** The server quotes the DHB amount off
 *   the listing row. The old drawer multiplied in the browser and sent
 *   whatever came out.
 * - **The client never writes a trade.** The server reads the transfer back
 *   off-chain first. Trade rows used to be an open INSERT that any caller
 *   could make, naming any two addresses.
 * - **A quote is not a promise.** The seller's on-chain balance is re-read at
 *   quote time, so a listing whose fractions have since moved is refused
 *   before the buyer pays rather than after.
 *
 * The part that is specific to fractions: a trade is a swap with two legs, and
 * without an escrow contract one of them lands second. So each mutation here
 * settles exactly one leg, and the leg it settles is verified on-chain before
 * the row moves. `useOpenTrades` is the other half — it is what turns "the
 * seller said they would send them" into a tracked obligation with a deadline.
 */

import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import i18n from 'i18next';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { getAuthToken } from '@/lib/api/dehub/core';
import { toast } from 'sonner';
import { createLogger } from '@/lib/logger';
import {
  assertTokensCover, fractionTokensOn, invalidateFractionQueries,
  type FractionListing, type FractionOffer, type FractionTrade,
} from './use-fraction-marketplace';
import { holdFractionOffer, payFractionTradeWithAppTokens } from '@/lib/api/dehub/app-tokens';
import { withWalletHeader } from '@/lib/supabase-wallet-client';
import { APP_TOKENS_QUERY_KEY } from './use-app-tokens';
import type { ChainId } from '@/components/app/ChainSelector';
import { translateCopy as _translateCopy } from '@/i18n/copy';

const logger = createLogger('FractionCheckout');

export interface FractionQuote {
  listingId: string;
  tokenId: string;
  chainId: number;
  quantity: number;
  available: number;
  pricePerFraction: number;
  dhbAmount: number;
  sellerAddress: string;
  /** The seller's live on-chain balance, or null if the read failed. */
  sellerBalance: number | null;
  tokenAddress: string;
  collectionAddress: string;
  settleWindowHours: number;
  /** A price-0 giveaway: claim instead of paying. */
  free?: boolean;
  /** DHB is ERC20Pausable; a transfer would revert while this is true. */
  paymentsFrozen: boolean;
  /**
   * Paid from the in-app token balance. Buying sends the seller a buy request
   * at the listed price (an offer made to them); the buyer's tokens are held
   * when the seller accepts and paid when the fractions arrive.
   */
  payWithTokens?: boolean;
}

export interface PostSnapshot {
  title?: string;
  imageUrl?: string;
  type?: string;
  creatorAddress?: string;
  creatorUsername?: string;
}

function authHeaders(walletAddress: string | null): Record<string, string> {
  const token = getAuthToken();
  if (!walletAddress || !token) return {};
  return { 'x-wallet-address': walletAddress.toLowerCase(), 'x-dehub-token': token };
}

async function callFraction<T>(
  body: Record<string, unknown>,
  walletAddress: string | null,
): Promise<T> {
  const { data, error } = await supabase.functions.invoke('fraction-checkout', {
    body,
    headers: authHeaders(walletAddress),
  });
  // On a non-2xx, supabase-js sets `data` to null and hands you a
  // FunctionsHttpError whose message is the literal string "Edge Function
  // returned a non-2xx status code" — the response body is on `error.context`,
  // which is an unread Response. Reading `data` for the server's message
  // therefore found nothing and every failure in the whole fraction market
  // surfaced that string instead of the reason.
  if (error) {
    const context = (error as { context?: Response }).context;
    let detail: string | undefined;
    if (context) {
      try {
        detail = (await context.json())?.error;
      } catch {
        // Body was not JSON — fall through to the generic message.
      }
    }
    throw new Error(detail || error.message || _translateCopy("copy.cfce761befa8", { defaultValue: "Request failed" }));
  }
  if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
  return data as T;
}

/**
 * Submit a settlement leg, retrying while the receipt is still propagating.
 *
 * The transaction is already on-chain by the time this runs. Giving up on the
 * first 202 would strand a real transfer with nothing recording it, so a
 * "not found yet" is a reason to ask again, not a failure — and if it never
 * lands, the hash goes in the error so the user has it to hand.
 */
async function confirmWithRetry<T>(
  body: Record<string, unknown>,
  walletAddress: string | null,
  txHash: string,
  stranded: 'paid' | 'sent',
): Promise<T> {
  let lastError = _translateCopy("copy.96165bbfc9cb", { defaultValue: "Could not confirm the transaction" });
  for (let attempt = 0; attempt < 10; attempt++) {
    try {
      return await callFraction<T>({ ...body, txHash }, walletAddress);
    } catch (err) {
      lastError = (err as Error).message;
      if (!/not found yet/i.test(lastError)) throw err;
      await new Promise(r => setTimeout(r, 3000));
    }
  }
  logger.error('confirm timed out', { hash: txHash });
  throw new Error(stranded === 'paid'
    ? _translateCopy("copy.c683f074accd", { defaultValue: "{{value1}}. Your payment went through. Send this transaction to the seller: {{value2}}", value1: lastError, value2: txHash })
    : _translateCopy("copy.3d739114b158", { defaultValue: "{{value1}}. The fractions were sent. Send this transaction to the buyer: {{value2}}", value1: lastError, value2: txHash }));
}

/**
 * Create a listing.
 *
 * Goes through the server rather than straight to Supabase so the seller's
 * on-chain balance is checked first — including against what they have already
 * listed and what they already owe on an unsettled sale. Without that, the same
 * 1000 fractions can back ten listings and nine buyers pay for nothing.
 */
export function useCreateListing() {
  const queryClient = useQueryClient();
  const { walletAddress } = useAuth();

  return useMutation({
    mutationFn: async (params: {
      tokenId: string;
      quantity: number;
      pricePerFraction: number;
      chainId?: number;
      post?: PostSnapshot;
      /** Free giveaways: the most one person can claim. */
      maxPerPerson?: number;
    }) => {
      const made = await callFraction<{ success: boolean; listing: FractionListing; balance: number }>(
        {
          action: 'list',
          tokenId: params.tokenId,
          quantity: params.quantity,
          pricePerFraction: params.pricePerFraction,
          chainId: params.chainId || 8453,
          post: params.post || {},
        },
        walletAddress,
      );
      if (params.maxPerPerson) {
        const change = (values: Record<string, unknown>) =>
          withWalletHeader(supabase.from('fraction_listings').update(values as any).eq('id', made.listing.id) as any, walletAddress) as any;
        const { error } = await change({ max_per_person: params.maxPerPerson });
        if (error) {
          // Never leave it open to one person taking everything.
          await change({ status: 'cancelled' });
          throw error;
        }
      }
      return made;
    },
    onSuccess: (data) => invalidateFractionQueries(queryClient, data.listing?.token_id),
    onError: (e: Error) => toast.error(e.message),
  });
}

/** Buy fractions from a listing: quote → pay DHB → server verifies. */
export function useFractionPurchase() {
  const { t: _copy } = _useCopy();
  const queryClient = useQueryClient();
  const { walletAddress } = useAuth();

  const getQuote = useMutation({
    mutationFn: async (params: { listingId: string; quantity: number }) => {
      const quote = await callFraction<FractionQuote>(
        { action: 'quote', listingId: params.listingId, quantity: params.quantity },
        walletAddress,
      );
      if (quote.free || !(await fractionTokensOn(queryClient))) return quote;
      // Tokens don't touch the chain, so a paused token contract no longer blocks buying.
      return { ...quote, paymentsFrozen: false, payWithTokens: true };
    },
  });

  const buy = useMutation({
    mutationFn: async (quote: FractionQuote): Promise<{ trade?: FractionTrade; tokenId?: string; viaOffer?: boolean }> => {
      if (quote.payWithTokens) {
        if (!walletAddress) throw new Error(_copy('fractions.signInFirst'));
        await assertTokensCover(quote.dhbAmount);
        const query = supabase
          .from('fraction_offers')
          .insert({
            token_id: quote.tokenId,
            chain_id: quote.chainId || 8453,
            buyer_address: walletAddress.toLowerCase(),
            quantity: quote.quantity,
            price_per_fraction: quote.pricePerFraction,
            target_seller: quote.sellerAddress.toLowerCase(),
            listing_id: quote.listingId,
          })
          .select()
          .single();
        const { error } = await withWalletHeader(query, walletAddress);
        if (error) throw error;
        return { tokenId: quote.tokenId, viaOffer: true };
      }
      if (quote.paymentsFrozen) {
        throw new Error(i18n.t('tokenErrors.transfersPausedPurchase'));
      }

      // Imported at call time: the fraction panel is reachable from the post
      // page, and scripts/check-entry-bundle.mjs fails the build if the wallet
      // stack lands in the entry chunk.
      const { sendERC20Token } = await import('@/lib/wallet/send');
      const result = await sendERC20Token(
        quote.tokenAddress,
        quote.sellerAddress,
        String(quote.dhbAmount),
        18,
        quote.chainId as ChainId,
      );
      if (!result?.hash) throw new Error(_translateCopy("copy.1f204df4182c", { defaultValue: "Transaction was not submitted" }));

      return confirmWithRetry<{ success: boolean; trade: FractionTrade }>(
        { action: 'confirm', listingId: quote.listingId, quantity: quote.quantity },
        walletAddress,
        result.hash,
        'paid',
      );
    },
    onSuccess: (data) => {
      invalidateFractionQueries(queryClient, data.trade?.token_id ?? data.tokenId);
      if (data.viaOffer) {
        toast.success(_copy('fractions.buyRequestSent'));
        return;
      }
      toast.success(_copy("copy.ac7d69cdcaf6", { defaultValue: "Paid. The seller has been asked to send your fractions" }));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  /**
   * Claim from a free (price 0) listing. Nothing is paid: the server reserves
   * the fractions and the owner is asked to approve by sending them.
   */
  const claim = useMutation({
    mutationFn: (params: { listingId: string; quantity: number }) =>
      callFraction<{ success: boolean; trade: FractionTrade }>(
        { action: 'claim', listingId: params.listingId, quantity: params.quantity },
        walletAddress,
      ),
    onSuccess: (data) => {
      invalidateFractionQueries(queryClient, data.trade?.token_id);
      toast.success(_copy('fractions.claimSent'));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return { getQuote, buy, claim };
}

/** A claim on a free listing: nothing was paid, the owner approves or declines. */
export function isFreeClaim(trade: Pick<FractionTrade, 'price_per_fraction' | 'total_dhb' | 'tx_hash'>): boolean {
  return Number(trade.price_per_fraction) === 0 && Number(trade.total_dhb) === 0 && !trade.tx_hash;
}

const SENT_KEY = (tradeId: string) => `riftn.fractionDelivery.${tradeId}`;
function rememberSend(tradeId: string, hash: string) {
  try { localStorage.setItem(SENT_KEY(tradeId), hash); } catch { /* private mode */ }
}
function rememberedSend(tradeId: string): string | null {
  try { return localStorage.getItem(SENT_KEY(tradeId)); } catch { return null; }
}

/**
 * One delivery per trade at a time, across every Approve button. The rail and
 * the notification each own a mutation, so their own pending state never saw
 * the other: two taps a few seconds apart sent a 50 claim twice (post 7489).
 * A send that started on this device in the last few minutes also blocks a new
 * one until it lands, unless the wallet said no.
 */
const deliveriesInFlight = new Map<string, Promise<{ success: boolean; trade: FractionTrade }>>();
const PENDING_KEY = (tradeId: string) => `riftn.fractionDelivery.pending.${tradeId}`;
const PENDING_MS = 5 * 60_000;
function markSending(tradeId: string) {
  try { localStorage.setItem(PENDING_KEY(tradeId), String(Date.now())); } catch { /* private mode */ }
}
function clearSending(tradeId: string) {
  try { localStorage.removeItem(PENDING_KEY(tradeId)); } catch { /* private mode */ }
}
function sendingRecently(tradeId: string): boolean {
  try {
    const at = Number(localStorage.getItem(PENDING_KEY(tradeId)) || 0);
    return at > 0 && Date.now() - at < PENDING_MS;
  } catch { return false; }
}
function walletRefused(error: unknown): boolean {
  const e = error as { code?: number | string; cause?: { code?: number | string }; message?: string } | null;
  const code = e?.code ?? e?.cause?.code;
  return code === 4001 || code === 'ACTION_REJECTED' || /reject|denied|cancel/i.test(e?.message || '');
}

/**
 * The send that already delivered this trade. Checked before EVERY send, not
 * only when the seller ran short: a second approve after a slow or failed
 * read-back sent the fractions twice (post 9621, 300 went out two times).
 * First the hash this device recorded the moment the send went out, then any
 * on-chain send from seller to buyer of at least this amount made after the
 * trade started that no other trade already counts as its delivery.
 */
async function earlierDelivery(trade: FractionTrade, seller: string): Promise<string | null> {
  const remembered = rememberedSend(trade.id);
  if (remembered) return remembered;
  const chainId = trade.chain_id || 8453;
  const { findEarlierSend } = await import('@/lib/api/token-holders');
  const { data } = await supabase
    .from('fraction_trades')
    .select('delivery_tx_hash')
    .eq('token_id', trade.token_id)
    .eq('buyer_address', trade.buyer_address)
    .neq('id', trade.id)
    .not('delivery_tx_hash', 'is', null);
  const exclude = ((data ?? []) as { delivery_tx_hash: string | null }[]).map((row) => row.delivery_tx_hash || '');
  return findEarlierSend(trade.token_id, seller, trade.buyer_address, Number(trade.quantity), chainId, {
    after: trade.created_at,
    exclude,
  });
}

/** Send (or find the earlier send of) one trade's fractions, then have the server read it back. */
async function deliverOnce(trade: FractionTrade, walletAddress: string): Promise<{ success: boolean; trade: FractionTrade }> {
  const earlier = await earlierDelivery(trade, walletAddress);
  if (earlier) {
    return confirmWithRetry<{ success: boolean; trade: FractionTrade }>(
      { action: 'deliver', tradeId: trade.id },
      walletAddress,
      earlier,
      'sent',
    );
  }
  if (sendingRecently(trade.id)) {
    throw new Error(_translateCopy('fractions.sendStillOnItsWay', { defaultValue: 'This send is still on its way. Give it a few minutes, then try again.' }));
  }
  const { transferFractions } = await import('@/lib/contracts/fraction-transfer');
  markSending(trade.id);
  let result;
  try {
    result = await transferFractions(
      trade.token_id,
      walletAddress,
      trade.buyer_address,
      trade.quantity,
      (trade.chain_id || 8453) as ChainId,
    );
  } catch (error) {
    // A refusal in the wallet sent nothing. Anything else may have gone out: keep the hold.
    if (walletRefused(error)) clearSending(trade.id);
    throw error;
  }
  if (!result?.hash) throw new Error(_translateCopy("copy.1f204df4182c", { defaultValue: "Transaction was not submitted" }));
  // Recorded before the read-back, so a retry confirms this send instead of sending again.
  rememberSend(trade.id, result.hash);

  return confirmWithRetry<{ success: boolean; trade: FractionTrade }>(
    { action: 'deliver', tradeId: trade.id },
    walletAddress,
    result.hash,
    'sent',
  );
}

/**
 * Settle the leg you owe.
 *
 * Both directions land here because they are the same shape: move the thing
 * you owe on-chain, then have the server read it back. Which asset moves is
 * the only difference.
 */
export function useSettleTrade() {
  const { t: _copy } = _useCopy();
  const queryClient = useQueryClient();
  const { walletAddress } = useAuth();

  /** Seller side: send the fractions a buyer has already paid for. */
  const deliver = useMutation({
    mutationFn: (trade: FractionTrade) => {
      if (!walletAddress) return Promise.reject(new Error(_translateCopy("copy.f18cf7e132aa", { defaultValue: "Sign in to settle this trade" })));
      const running = deliveriesInFlight.get(trade.id);
      if (running) return running;
      const run = deliverOnce(trade, walletAddress).finally(() => deliveriesInFlight.delete(trade.id));
      deliveriesInFlight.set(trade.id, run);
      return run;
    },
    onSuccess: (data) => {
      invalidateFractionQueries(queryClient, data.trade?.token_id);
      if (data.trade && isFreeClaim(data.trade)) toast.success(_copy('fractions.claimApproved'));
      else toast.success(_copy("copy.2579be0056a3", { defaultValue: "Delivered. The trade is settled" }));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  /** Buyer side: pay for fractions a seller has already delivered. */
  const pay = useMutation({
    mutationFn: async (params: { trade: FractionTrade; tokenAddress: string }): Promise<{ trade?: FractionTrade; tokenId?: string; tokens?: boolean }> => {
      const { trade, tokenAddress } = params;
      // Paid from the in-app balance: the token contract can be paused, the
      // balance can't. The server pays the seller once per trade.
      if (await fractionTokensOn(queryClient)) {
        await payFractionTradeWithAppTokens(trade.id);
        return { tokenId: trade.token_id, tokens: true };
      }
      const { sendERC20Token } = await import('@/lib/wallet/send');
      const result = await sendERC20Token(
        tokenAddress,
        trade.seller_address,
        String(trade.quantity * trade.price_per_fraction),
        18,
        (trade.chain_id || 8453) as ChainId,
      );
      if (!result?.hash) throw new Error(_translateCopy("copy.1f204df4182c", { defaultValue: "Transaction was not submitted" }));

      return confirmWithRetry<{ success: boolean; trade: FractionTrade }>(
        { action: 'pay-trade', tradeId: trade.id },
        walletAddress,
        result.hash,
        'paid',
      );
    },
    onSuccess: (data) => {
      invalidateFractionQueries(queryClient, data.trade?.token_id ?? data.tokenId);
      if (data.tokens) {
        queryClient.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] });
        toast.success(_copy('fractions.tradePaidTokens'));
        return;
      }
      toast.success(_copy("copy.8066dc7e1263", { defaultValue: "Paid. The trade is settled" }));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  /**
   * Close a free claim: the owner says no, or the person who claimed takes it
   * back. Either way the fractions go back on the listing.
   */
  const decline = useMutation({
    mutationFn: (trade: FractionTrade) =>
      callFraction<{ success: boolean; trade: FractionTrade }>(
        { action: 'decline-claim', tradeId: trade.id },
        walletAddress,
      ).then((res) => ({
        ...res,
        tokenId: trade.token_id,
        mine: trade.buyer_address.toLowerCase() === walletAddress?.toLowerCase(),
      })),
    onSuccess: (data) => {
      invalidateFractionQueries(queryClient, data.tokenId);
      toast.success(_copy(data.mine ? 'fractions.claimCancelled' : 'fractions.claimDeclined'));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return { deliver, pay, decline };
}

type AcceptedOffer = { success: boolean; trade: FractionTrade; tokens?: boolean };

/**
 * One send per accepted offer, same guard as deliveries: a second tap (or a
 * second screen showing the offer) joins the running send, a send recorded on
 * this device is confirmed instead of repeated, and a send that started in the
 * last few minutes blocks a new one unless the wallet said no.
 */
const acceptsInFlight = new Map<string, Promise<AcceptedOffer>>();
async function acceptOnce(offer: FractionOffer, walletAddress: string, queryClient: QueryClient): Promise<AcceptedOffer> {
  const key = `offer:${offer.id}`;
  // Paid in tokens: hold the buyer's tokens BEFORE sending anything, so a
  // seller never hands over fractions to someone who can't pay.
  const tokens = Number(offer.price_per_fraction) > 0 && (await fractionTokensOn(queryClient));
  let hash = rememberedSend(key);
  if (!hash) {
    if (sendingRecently(key)) {
      throw new Error(_translateCopy('fractions.sendStillOnItsWay', { defaultValue: 'This send is still on its way. Give it a few minutes, then try again.' }));
    }
    if (tokens) await holdFractionOffer(offer.id);
    const { transferFractions } = await import('@/lib/contracts/fraction-transfer');
    markSending(key);
    let result;
    try {
      result = await transferFractions(
        offer.token_id,
        walletAddress,
        offer.buyer_address,
        offer.quantity,
        (offer.chain_id || 8453) as ChainId,
      );
    } catch (error) {
      if (walletRefused(error)) clearSending(key);
      throw error;
    }
    if (!result?.hash) throw new Error(_translateCopy("copy.1f204df4182c", { defaultValue: "Transaction was not submitted" }));
    hash = result.hash;
    rememberSend(key, hash);
  }

  const accepted = await confirmWithRetry<{ success: boolean; trade: FractionTrade }>(
    { action: 'accept-offer', offerId: offer.id },
    walletAddress,
    hash,
    'sent',
  );
  // Release the hold to the seller now; the server's settle job does it
  // within a minute anyway if this call is missed.
  if (tokens && accepted.trade?.id) await payFractionTradeWithAppTokens(accepted.trade.id).catch(() => undefined);
  return { ...accepted, tokens };
}

/**
 * Respond to an offer.
 *
 * An offer is an unfunded bid, so accepting means the seller moves first — the
 * mirror of a listing sale. The transfer is verified before the offer is marked
 * accepted, which is what makes the buyer's resulting payment obligation real.
 */
export function useOfferResponse() {
  const { t: _copy } = _useCopy();
  const queryClient = useQueryClient();
  const { walletAddress } = useAuth();

  const accept = useMutation({
    mutationFn: (offer: FractionOffer): Promise<AcceptedOffer> => {
      if (!walletAddress) return Promise.reject(new Error(_translateCopy("copy.c8f4628f861e", { defaultValue: "Sign in to accept this offer" })));
      const running = acceptsInFlight.get(offer.id);
      if (running) return running;
      const run = acceptOnce(offer, walletAddress, queryClient).finally(() => acceptsInFlight.delete(offer.id));
      acceptsInFlight.set(offer.id, run);
      return run;
    },
    onSuccess: (data) => {
      invalidateFractionQueries(queryClient, data.trade?.token_id);
      if (data.tokens) {
        queryClient.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] });
        toast.success(_copy('fractions.offerAcceptedPaid'));
        return;
      }
      toast.success(_copy("copy.466d81c34cf4", { defaultValue: "Sent. The buyer has been asked to pay" }));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const reject = useMutation({
    // quiet: closing an offer on its own (aimed at you, you hold none now),
    // with no toast either way.
    mutationFn: (params: { offerId: string; tokenId: string; quiet?: boolean }) =>
      callFraction<{ success: boolean }>(
        { action: 'reject-offer', offerId: params.offerId },
        walletAddress,
      ).then(() => params),
    onSuccess: (params) => {
      invalidateFractionQueries(queryClient, params.tokenId);
      if (!params.quiet) toast.success(_copy("copy.83d7538eeb56", { defaultValue: "Offer rejected" }));
    },
    onError: (e: Error, params) => { if (!params.quiet) toast.error(e.message); },
  });

  return { accept, reject };
}
