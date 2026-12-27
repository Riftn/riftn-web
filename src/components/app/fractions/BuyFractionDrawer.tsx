import { fractionPostNumber } from '@/lib/fraction-post-number';
import { useSurfaceDraft, draftIdentity } from '@/hooks/use-surface-draft';
import { tokenLabel } from '@/lib/token-label';
/**
 * Buy Fraction Drawer
 * ===================
 * Buy part or all of a listing.
 *
 * Two things changed from the version this replaces, and both were doing real
 * damage:
 *
 *   1. **It was buying the whole listing.** There was no quantity control at
 *      all — clicking Buy on a 900-fraction listing tried to send 900
 *      fractions' worth of DHB. Fractions exist so people can take a slice.
 *   2. **`DHB_TOKEN[chainId]` is undefined.** DHB_TOKEN is a single token
 *      object, not a per-chain map, so that lookup returned undefined and every
 *      purchase threw "DHB token not configured for this chain" before it sent
 *      anything. Buying has never actually worked. The token address now comes
 *      from the server quote.
 *
 * The amount is quoted server-side and the payment is verified server-side
 * before a trade row exists — nothing computed in this file is signed.
 */

import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useStableNavigate } from '@/hooks/use-stable-navigate';
import { DhbCoin } from '@/components/app/DhbAmount';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Loader2, ShoppingCart, AlertTriangle } from "lucide-react";
import Gift from "@/components/ui/cut-icons/gifts";
import Info from "@/components/ui/cut-icons/information";

import { toast } from 'sonner';
import { useFractionPurchaseGuard } from '@/hooks/use-fraction-purchase-guard';
import { useFractionPurchase } from '@/hooks/use-fraction-checkout';
import { useSellerStats, TOTAL_FRACTIONS, type FractionListing } from '@/hooks/use-fraction-marketplace';
import { useTokenPrices } from '@/hooks/use-token-prices';
import { useAuth } from '@/contexts/AuthContext';
import { SellerTrustBadge } from './SellerTrustBadge';
import dehubCoin from '@/assets/dehub-coin.png';
import { PersonName } from '@/components/app/person/PersonName';
import { fitImage } from '@/lib/media-url';

interface BuyFractionDrawerProps {
  listing: FractionListing | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSuccess?: () => void;
}

export function BuyFractionDrawer({ listing, open, onOpenChange, onSuccess }: BuyFractionDrawerProps) {
  const { t } = useTranslation();
  const { walletAddress, openLoginModal } = useAuth();
  const navigate = useStableNavigate();
  const [quantity, setQuantity] = useSurfaceDraft("src/components/app/fractions/BuyFractionDrawer.tsx:quantity", 1, listing?.id ?? null);
  const { getQuote, buy, claim } = useFractionPurchase();
  const { data: sellerStats } = useSellerStats(listing?.seller_address);
  const { data: prices } = useTokenPrices();
  const dhbUsd = prices?.DHB ?? 0;

  const { available, checking, quote, setQuote, canSubmit, submit } =
    useFractionPurchaseGuard(open ? listing : null, walletAddress, quantity);
  const busy = checking || buy.isPending || claim.isPending;

  useEffect(() => {
    if (!open || !listing) return;
    setQuantity.initialize(Math.max(1, listing.quantity - listing.filled_quantity));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, listing?.id, setQuantity]);

  // Re-quote whenever the quantity settles. The server is the only thing that
  // may decide the amount, so the button stays disabled until it has answered.
  useEffect(() => {
    if (!open || !listing || quantity < 1 || quantity > available) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      getQuote
        .mutateAsync({ listingId: listing.id, quantity })
        .then(q => { if (!cancelled) setQuote(q); })
        .catch(err => { if (!cancelled) { setQuote(null); toast.error(err.message); } });
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, listing?.id, listing?.price_per_fraction, quantity, available, walletAddress]);

  useEffect(() => {
    if (available > 0 && quantity > available) setQuantity(available);
  }, [available, quantity, setQuantity]);

  if (!listing) return null;

  const isMine = walletAddress?.toLowerCase() === listing.seller_address.toLowerCase();
  // A price-0 listing is a giveaway: Claim, and the owner approves it.
  const free = Number(listing.price_per_fraction) === 0;
  const sharePct = (quantity / TOTAL_FRACTIONS) * 100;
  const displayTotal = quote?.dhbAmount ?? quantity * listing.price_per_fraction;

  const handleBuy = async () => {
    if (!open || busy || isMine || !canSubmit) return;
    // Signed out is a normal state on this page — the quote is public so the
    // price is already on screen. Open the login modal rather than scolding
    // someone with a toast for not being logged in yet.
    if (!walletAddress) {
      openLoginModal();
      return;
    }
    try {
      const done = await submit(q => free
        ? claim.mutateAsync({ listingId: listing.id, quantity })
        : buy.mutateAsync(q));
      if (!done) return;
      onOpenChange(false);
      onSuccess?.();
    } catch {
      // useFractionPurchase already surfaces the server's message.
    }
  };

  const postNumber = fractionPostNumber(listing.post_title, listing.token_id);
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent scrollable column glass className="px-4 pb-8">
        <DrawerHeader className="px-0">
          <DrawerTitle className="text-white text-lg">
            {listing.post_title?.trim() || t('fractions.postNumber', { id: listing.token_id })}
          </DrawerTitle>
        </DrawerHeader>

        <div className="space-y-5">
          {/* See what is being sold first: the post's picture, and a way to
              open the post itself to watch, look or listen before buying. */}
          <button
            type="button"
            data-fraction-view-post
            onClick={() => {
              onOpenChange(false);
              navigate(`/app/post/${listing.token_id}`);
            }}
            className="flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-2 text-left transition-colors hover:bg-white/10"
          >
            {listing.post_image_url ? (
              <img
                src={fitImage(listing.post_image_url, 56)}
                alt=""
                loading="lazy"
                className="h-14 w-14 flex-shrink-0 rounded-xl object-cover"
              />
            ) : (
              <div className="h-14 w-14 flex-shrink-0 rounded-xl bg-white/10" />
            )}
            <span className="min-w-0 flex-1">
              {postNumber && (
                <>
                  <span className="block truncate text-sm font-medium text-white">{listing.post_title?.trim()}</span>
                  <span className="block text-xs text-zinc-400">{postNumber}</span>
                </>
              )}
            </span>
            <span className="flex-shrink-0 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold text-white">
              {t('converter.viewPost')}
            </span>
          </button>

          {/* Quantity */}
          <div className="space-y-3" data-fraction-quantity>
            <div className="flex items-baseline justify-between">
              <label className="text-sm text-white/60">{t('fractions.howMany')}</label>
              <span className="text-xs text-white/40">{t('fractions.availableCount', { count: available })}</span>
            </div>
            <div className="flex items-center gap-3">
              <Slider
                value={[quantity]}
                min={1}
                max={Math.max(1, available)}
                step={1}
                onValueChange={([v]) => setQuantity(v)}
                disabled={isMine || busy || !available}
                className="flex-1"
              />
              <input
                type="number"
                disabled={isMine || busy || !available}
                min={1}
                max={available}
                value={quantity || ''}
                onChange={(e) =>
                  setQuantity(Math.min(available, Math.max(1, parseInt(e.target.value) || 1)))
                }
                className="w-20 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white text-center outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
              />
            </div>
          </div>

          {/* Summary */}
          <div className="bg-white/5 rounded-xl p-4 border border-white/10 space-y-3">
            <div className="flex justify-between text-sm">
              <span className="text-white/60">{t('fractions.seller')}</span>
              <span className="text-white font-mono text-xs flex items-center gap-2">
                <PersonName address={listing.seller_address} />
                <SellerTrustBadge stats={sellerStats} compact />
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-white/60">{t('fractions.pricePerFraction')}</span>
              <span className="text-white">
                {free ? t('fractions.freeBadge') : <>{listing.price_per_fraction.toLocaleString(undefined, { maximumFractionDigits: 4 })} <DhbCoin /></>}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-white/60">{t('fractions.shareOfPost')}</span>
              <span className="text-white">{sharePct.toFixed(1)}%</span>
            </div>
            <div className="border-t border-white/10 pt-3 flex justify-between items-center">
              <span className="text-white font-medium">{t('fractions.total')}</span>
              <span className="text-white font-bold flex items-center gap-1.5">
                {free ? (
                  t('fractions.freeBadge')
                ) : getQuote.isPending && !quote ? (
                  <Loader2 className="w-4 h-4 animate-spin text-white/40" />
                ) : (
                  <>
                    <img src={dehubCoin} alt={tokenLabel()} className="w-4 h-4" />
                    {displayTotal.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                  </>
                )}
              </span>
            </div>
            {dhbUsd > 0 && !free && (
              <p className="text-[11px] text-white/40 text-right -mt-1">
                ≈ ${(displayTotal * dhbUsd).toLocaleString(undefined, { maximumFractionDigits: 2 })}
              </p>
            )}
          </div>

          {/* Settlement — say plainly what happens next, because the fractions
              do not arrive in the same transaction as the payment. */}
          <div className="flex items-start gap-2 bg-white/5 border border-white/10 rounded-xl p-3">
            <Info className="w-4 h-4 text-white/40 shrink-0 mt-0.5" />
            <p className="text-xs text-white/50">
              {free
                ? t('fractions.claimNote')
                : quote?.payWithTokens
                  ? t('fractions.tokensSettlementNote')
                  : t('fractions.settlementNote', { hours: quote?.settleWindowHours ?? 24 })}
            </p>
          </div>

          {quote?.paymentsFrozen && (
            <div className="flex items-start gap-2 bg-amber-500/10 border border-amber-500/20 rounded-xl p-3">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <p className="text-xs text-amber-200/80">
                {t('fractions.paymentsFrozen')}
              </p>
            </div>
          )}

          {quote && quote.sellerBalance !== null && quote.sellerBalance < quantity && (
            <div className="flex items-start gap-2 bg-amber-500/10 border border-amber-500/20 rounded-xl p-3">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <p className="text-xs text-amber-200/80">
                {t('fractions.sellerOnlyHolds', { count: quote.sellerBalance })}
              </p>
            </div>
          )}

          <Button
            onClick={handleBuy}
            disabled={isMine || busy || !canSubmit}
            className="w-full bg-white/10 hover:bg-white/20 text-white border border-white/20 disabled:opacity-40"
          >
            {busy ? (
              <><Loader2 className="w-4 h-4 mr-2 animate-spin" />{free ? t('fractions.claiming') : t('fractions.paying')}</>
            ) : isMine ? (
              t('fractions.ownListing')
            ) : !walletAddress ? (
              free ? t('fractions.signInToClaim') : t('fractions.signInToBuy')
            ) : free ? (
              <>
                <Gift className="w-4 h-4 mr-2" />
                {t('fractions.claimNFree', { count: quantity })}
              </>
            ) : (
              <>
                <ShoppingCart className="w-4 h-4 mr-2" />
                {t('fractions.buyForTotal', { quantity, total: displayTotal.toLocaleString(undefined, { maximumFractionDigits: 2 }) })}
              </>
            )}
          </Button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
