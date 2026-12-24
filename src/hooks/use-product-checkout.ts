import { useTranslation as _useCopy } from 'react-i18next';
/**
 * Product Checkout
 * ================
 * quote → pay → confirm, against the `live-checkout` edge function.
 *
 * Both commerce surfaces run through here. The live rail passes the stream's
 * tokenId; the marketplace drawer passes null. Server-side the only thing that
 * changes is whether the product has to be attached to that stream — pricing
 * and payment verification are identical either way.
 *
 * Two rules hold this together, and both exist because of what the marketplace
 * drawer used to do instead:
 *
 * - **The client never prices anything.** The server quotes in DHB and returns
 *   503 when the feed is down. The drawer used to compute `priceUsd / dhbPrice`
 *   in the browser, and `useTokenPrices` reports DHB as 0 both before its first
 *   fetch and after a failed one — so a blip in get-dhb-price sent ZERO DHB and
 *   still wrote a paid order that notified the seller. Nothing derived in the
 *   browser is signed now; the USD figures on screen are display only.
 * - **The client never writes the order.** The server reads the transfer back
 *   off Base and inserts the row itself. tx_hash, amount and seller used to
 *   arrive straight from the client, under a policy that only checked the buyer
 *   matched an unsigned header.
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import i18n from 'i18next';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { getAuthToken } from '@/lib/api/dehub/core';
import { toast } from 'sonner';
import { createLogger } from '@/lib/logger';
import type { ChainId } from '@/components/app/ChainSelector';
import { translateCopy as _translateCopy } from '@/i18n/copy';
import { APP_TOKENS_QUERY_KEY } from '@/hooks/use-app-tokens';
import { type ShopRecipient, buyShopItemWithAppTokens, getAppTokensConfig } from '@/lib/api/dehub/app-tokens';

const logger = createLogger('ProductCheckout');

export interface ProductQuote {
  listingId: string;
  title: string;
  priceUsd: number;
  dhbAmount: number;
  dhbPrice: number;
  sellerAddress: string;
  tokenAddress: string;
  chainId: number;
  isDigital: boolean;
  stockRemaining: number | null;
  /** The option (size, colour...) this quote is for, when the listing has options. */
  variantId?: string | null;
  variantLabel?: string | null;
  /** DHB is ERC20Pausable and currently paused; a transfer would revert. */
  paymentsFrozen: boolean;
  /** The checkout can write orders paid from the app balance. */
  tokensCheckout?: boolean;
  /** Set here, not by the server: this purchase is paid from the app balance. */
  payWithTokens?: boolean;
  /** App tokens are on but the checkout can't take them yet: say "opens shortly". */
  tokensSoon?: boolean;
}

/** A fresh key per press, so the server turns a double submit into one order. */
function orderKey(): string {
  const rand = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
  return `shop-${rand}`.replace(/[^\w-]/g, '').slice(0, 80);
}

function authHeaders(walletAddress: string | null): Record<string, string> {
  const token = getAuthToken();
  if (!walletAddress || !token) return {};
  return { 'x-wallet-address': walletAddress.toLowerCase(), 'x-dehub-token': token };
}

export async function callFn<T>(
  fn: 'stream-products' | 'live-checkout',
  body: Record<string, unknown>,
  walletAddress: string | null,
): Promise<T> {
  const { data, error } = await supabase.functions.invoke(fn, {
    body,
    headers: authHeaders(walletAddress),
  });
  // A non-2xx from an edge function arrives as `error` with the body attached;
  // surfacing the server's message beats "Edge Function returned a non-2xx".
  if (error) {
    const detail = (data as { error?: string })?.error;
    throw new Error(detail || error.message || _translateCopy("copy.cfce761befa8", { defaultValue: "Request failed" }));
  }
  if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
  return data as T;
}

/**
 * Buy a store listing.
 *
 * Pass the stream's tokenId to buy from a live rail, or null to buy from the
 * marketplace. The wallet stack is imported at call time: this hook is
 * reachable from the eager live card, and scripts/check-entry-bundle.mjs fails
 * the build if wagmi lands in the entry chunk.
 */
export function useProductCheckout(tokenId: string | null) {
  const { t: _copy } = _useCopy();
  const queryClient = useQueryClient();
  const { walletAddress } = useAuth();

  const getQuote = useMutation({
    mutationFn: (target: string | { listingId: string; variantId?: string | null }) => {
      const { listingId, variantId } = typeof target === 'string' ? { listingId: target, variantId: null } : target;
      return callFn<ProductQuote>('live-checkout', { action: 'quote', tokenId, listingId, variantId: variantId ?? undefined }, walletAddress).then((quote) => {
        // A checkout that doesn't know options yet would charge the base price and drop the pick.
        if (variantId && !quote?.variantId) throw new Error(i18n.t('stores.optionsCheckoutSoon', 'Buying with options opens shortly. Please try again in a little while.'));
        return quote;
      }).then(async (quote) => {
        // App tokens on: Shop items are paid from the app balance, not a wallet
        // transfer. Read the switch here (cached), so a drawer opened before it
        // loaded still prices in tokens.
        const config = await queryClient
          .fetchQuery({ queryKey: ['app-tokens-config'], queryFn: getAppTokensConfig, staleTime: 5 * 60_000 })
          .catch(() => null);
        const tokensOn = config?.enabled === true;
        if (!tokensOn) return quote;
        const ready = quote.tokensCheckout === true;
        // The chain freeze doesn't apply to the app balance; a checkout that
        // can't take tokens yet blocks Buy instead, with its own calm note.
        return { ...quote, payWithTokens: ready, tokensSoon: !ready, paymentsFrozen: !ready };
      });
    },
  });

  const buy = useMutation({
    mutationFn: async (params: {
      quote: ProductQuote;
      shippingAddress?: string;
      recipient?: ShopRecipient;
      notes?: string;
    }) => {
      const { quote, shippingAddress, recipient, notes } = params;

      if (quote.payWithTokens) {
        const paid = await buyShopItemWithAppTokens({
          listingId: quote.listingId,
          variantId: quote.variantId,
          tokenId,
          shippingAddress,
          recipient,
          notes,
          tokens: quote.dhbAmount,
          key: orderKey(),
        });
        return {
          success: true,
          order: paid.orderId ? { id: paid.orderId } : null,
          warning: paid.state === 'pending'
            ? i18n.t('stores.orderPending', "Your order is being placed. Your tokens are held and come back if it can't go through.")
            : undefined,
        };
      }

      if (quote.paymentsFrozen) {
        throw new Error(i18n.t('tokenErrors.transfersPausedPurchase'));
      }

      const { sendERC20Token } = await import('@/lib/wallet/send');
      const result = await sendERC20Token(
        quote.tokenAddress,
        quote.sellerAddress,
        String(quote.dhbAmount),
        18,
        quote.chainId as ChainId,
      );
      if (!result?.hash) throw new Error(_copy("copy.1f204df4182c", { defaultValue: "Transaction was not submitted" }));

      // The receipt can lag the wallet's response, so a 202 means "ask again"
      // rather than "failed". The payment is already on-chain at this point —
      // giving up here would strand a real transfer with no order behind it.
      let lastError = _copy("copy.50c1bea5bfee", { defaultValue: "Could not confirm the payment" });
      for (let attempt = 0; attempt < 10; attempt++) {
        try {
          return await callFn<{ success: boolean; order: unknown; warning?: string }>(
            'live-checkout',
            {
              action: 'confirm',
              tokenId,
              listingId: quote.listingId,
              variantId: quote.variantId ?? undefined,
              txHash: result.hash,
              shippingAddress,
              notes,
            },
            walletAddress,
          );
        } catch (err) {
          lastError = (err as Error).message;
          if (!/not found yet/i.test(lastError)) throw err;
          await new Promise(r => setTimeout(r, 3000));
        }
      }
      logger.error('confirm timed out', { hash: result.hash });
      throw new Error(
        _copy("copy.c683f074accd", { defaultValue: "{{value1}}. Your payment went through — send this transaction to the seller: {{value2}}", value1: lastError, value2: result.hash }),
      );
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['stream-products', tokenId] });
      queryClient.invalidateQueries({ queryKey: ['store-orders'] });
      // Stock now comes off in the same server call that writes the order, so
      // the grid and the open listing are both stale the moment one lands.
      queryClient.invalidateQueries({ queryKey: ['store-listings-browse'] });
      queryClient.invalidateQueries({ queryKey: ['store-listings'] });
      queryClient.invalidateQueries({ queryKey: ['store-listing'] });
      queryClient.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] });
      if (data.warning) toast.warning(data.warning);
      else toast.success(_copy("copy.494c28566f1e", { defaultValue: "Order placed" }));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return { getQuote, buy };
}
