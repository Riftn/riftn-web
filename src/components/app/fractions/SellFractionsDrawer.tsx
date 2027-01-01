import { StatusNote } from '@/components/app/StatusNote';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { FractionPostNumber } from './FractionPostNumber';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { tokenLabel } from '@/lib/token-label';
/**
 * Sell Fractions Drawer
 * =====================
 * List some of your fractions of a post at a fixed price.
 *
 * The quantity cap is read live off the collection contract rather than from
 * the holder list, and the server re-checks it against what you have already
 * listed and already owe before the row is written. Listing fractions you no
 * longer hold is the single fastest way to turn this market into a scam
 * report, so it is checked twice on purpose.
 */

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { DhbCoin } from '@/components/app/DhbAmount';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { Loader2, Tag, Gavel, Send } from 'lucide-react';
import Gift from '@/components/ui/cut-icons/gifts';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { useCreateListing, type PostSnapshot } from '@/hooks/use-fraction-checkout';
import { useFractionBalance } from '@/hooks/use-fraction-balance';
import { useFractionListings, TOTAL_FRACTIONS } from '@/hooks/use-fraction-marketplace';
import { useTokenPrices } from '@/hooks/use-token-prices';
import { useAuth } from '@/contexts/AuthContext';
import dehubCoin from '@/assets/dehub-coin.png';
import { WholeSaleForm } from './WholeSaleDrawer';
import { SendFractionsDrawer } from './SendFractionsDrawer';
import { FractionQuantityPicker } from './FractionQuantityPicker';

interface SellFractionsDrawerProps {
  tokenId: string;
  chainId?: number;
  post?: PostSnapshot;
  /** How many the list it was opened from says you hold, so the sheet opens complete. */
  held?: number;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSuccess?: () => void;
}

export function SellFractionsDrawer({
  tokenId,
  chainId = 8453,
  post,
  held: known,
  open,
  onOpenChange,
  onSuccess,
}: SellFractionsDrawerProps) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const [quantity, setQuantity] = useSurfaceDraft("src/components/app/fractions/SellFractionsDrawer.tsx:quantity", 0, `${chainId}:${tokenId}`);
  const [price, setPrice] = useSurfaceDraft("components/app/fractions/SellFractionsDrawer.tsx:price", '', `${chainId}:${tokenId}`);
  const createListing = useCreateListing();
  // "Give away free" lists at price 0: people claim, you approve each one.
  const [free, setFree] = useState(false);
  const [maxEach, setMaxEach] = useState('');
  // "Whole post": all 1,000 fractions as one lot, fixed price or auction.
  const [whole, setWhole] = useState(false);
  // Gift straight to one person instead of listing a free claim for anyone.
  const [sendOpen, setSendOpen] = useState(false);

  const { data: balance, isLoading: loadingBalance } = useFractionBalance(tokenId, chainId, undefined, known);
  const { data: listings = [] } = useFractionListings(tokenId);
  const { data: prices } = useTokenPrices();
  const dhbUsd = prices?.DHB ?? 0;

  // What is already on the book under your address is not sellable again. The
  // server enforces this too — this is so the slider stops in the right place
  // rather than the request being refused after the fact.
  const alreadyListed = useMemo(
    () =>
      listings
        .filter(l => l.seller_address.toLowerCase() === walletAddress?.toLowerCase())
        .reduce((sum, l) => sum + (l.quantity - l.filled_quantity), 0),
    [listings, walletAddress],
  );

  const held = balance ?? 0;
  const sellable = Math.max(0, held - alreadyListed);
  const canWhole = held >= TOTAL_FRACTIONS && alreadyListed === 0;

  // The cheapest ask on the book — the number a seller is actually pricing
  // against, and the closest thing this market has to a spot price.
  const floorPrice = useMemo(() => {
    const asks = listings
      .filter(l => l.quantity - l.filled_quantity > 0 && l.price_per_fraction > 0)
      .map(l => l.price_per_fraction);
    return asks.length ? Math.min(...asks) : null;
  }, [listings]);

  useEffect(() => {
    if (!open) return;
    // Default to a tenth of what you hold — a sensible first sale that does not
    // silently dump someone's whole position because they dragged too far.
    setQuantity.initialize(sellable > 0 ? Math.max(1, Math.floor(sellable / 10)) : 0);
    setPrice.initialize(floorPrice ? String(floorPrice) : '');
    setFree(false);
    setMaxEach('');
    setWhole(false);
    // Only when the drawer opens; re-running on every balance tick would fight
    // the user's own edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, setPrice, setQuantity]);

  const prc = free ? 0 : parseFloat(price) || 0;
  const total = quantity * prc;
  const sharePct = (quantity / TOTAL_FRACTIONS) * 100;
  const isValid = quantity > 0 && quantity <= sellable && (free || prc > 0);

  const handleSubmit = async () => {
    if (!isValid) return;
    try {
      await createListing.mutateAsync({
        tokenId,
        quantity,
        pricePerFraction: prc,
        chainId,
        post,
        maxPerPerson: free ? parseInt(maxEach, 10) || undefined : undefined,
      });
      toast.success(free
        ? t('fractions.giveawayListed', { count: quantity })
        : t('fractions.listedToast', { count: quantity, price: prc }));
      onOpenChange(false);
      onSuccess?.();
    } catch {
      // useCreateListing already surfaces the server's message.
    }
  };

  const layout = (fields: ReactNode, action?: ReactNode) => (
    <>
      <div data-drawer-scroll className="min-h-0 flex-auto overflow-y-auto overscroll-contain pb-3 [touch-action:pan-y] [overflow-wrap:anywhere]">
        <DrawerHeader className="pl-0 pr-8">
          <DrawerTitle className="text-white">{t('fractions.sellFractions')}</DrawerTitle>
          <p className="break-words text-sm text-white/60">{post?.title?.trim() || t('fractions.postNumber', { id: tokenId })}</p>
          <FractionPostNumber title={post?.title} tokenId={tokenId} />
        </DrawerHeader>

        <div className="space-y-5">{fields}</div>
      </div>
      {action && <div className="shrink-0 pt-2">{action}</div>}
    </>
  );

  const choices = (
    <>
      {/* Quantity */}
      {!whole && (
        <FractionQuantityPicker
          value={quantity}
          max={sellable}
          onChange={setQuantity}
          note={<>
            {t('fractions.availableCount', { count: sellable })}
            {alreadyListed > 0 && t('fractions.alsoAlreadyListed', { count: alreadyListed })}
          </>}
        />
      )}

      {/* Sell, give away, or sell the whole post */}
      <div className={cn('grid gap-1 p-1 rounded-xl bg-white/5 border border-white/10', canWhole ? 'grid-cols-3' : 'grid-cols-2')} role="tablist">
        {[false, true].map((isFree) => (
          <button
            key={String(isFree)}
            type="button"
            role="tab"
            aria-selected={!whole && free === isFree}
            onClick={() => { setWhole(false); setFree(isFree); }}
            className={cn(
              'min-h-12 py-2 px-1 flex-wrap [overflow-wrap:anywhere] rounded-lg text-sm font-medium flex items-center justify-center gap-1.5 transition-colors',
              !whole && free === isFree ? 'bg-white/15 text-white' : 'text-white/50 hover:text-white/80',
            )}
          >
            {isFree ? <Gift className="w-4 h-4" /> : <Tag className="w-4 h-4" />}
            {isFree ? t('fractions.modeFree') : t('fractions.modeSell')}
          </button>
        ))}
        {canWhole && (
          <button
            type="button"
            role="tab"
            aria-selected={whole}
            onClick={() => { setWhole(true); setFree(false); }}
            className={cn(
              'min-h-12 py-2 px-1 flex-wrap [overflow-wrap:anywhere] rounded-lg text-sm font-medium flex items-center justify-center gap-1.5 transition-colors',
              whole ? 'bg-white/15 text-white' : 'text-white/50 hover:text-white/80',
            )}
          >
            <Gavel className="w-4 h-4" />
            {t('wholeSale.tab', 'Whole post')}
          </button>
        )}
      </div>

      {!whole && sellable > 0 && (
        <button type="button" onClick={() => setSendOpen(true)}
          className="w-full min-h-12 py-2 rounded-xl text-sm text-white/70 hover:text-white flex items-center justify-center gap-1.5">
          <Send className="w-4 h-4" />
          {t('fractions.giftTitle', 'Send fractions')}
        </button>
      )}
    </>
  );

  return (
    <>
    <Drawer open={open && !sendOpen} onOpenChange={onOpenChange}>
      <DrawerContent column glass className="px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {loadingBalance ? layout(
            <PageRowsLoading rows={3} className="py-3" />
          ) : balance === null ? layout(
            <StatusNote>
              {t('fractions.balanceReadFailed')}
            </StatusNote>
          ) : sellable === 0 ? layout(
            <p className="text-sm text-white/50 text-center py-6">
              {held === 0
                ? t('fractions.dontHoldAnyOfPost')
                : t('fractions.allAlreadyListed', { count: held })}
            </p>
          ) : whole ? (
            <WholeSaleForm
              tokenId={tokenId} chainId={chainId} post={post}
              onDone={() => { onOpenChange(false); onSuccess?.(); }}
              layout={(fields, action) => layout(<>{choices}{fields}</>, action)}
            />
          ) : layout(
            <>
              {choices}
              {/* Price */}
              {!free && (
              <div>
                <div className="flex flex-wrap items-baseline justify-between gap-1 mb-1.5">
                  <label className="text-sm text-white/60">{t('fractions.pricePerFraction')}</label>
                  {floorPrice !== null && (
                    <button
                      onClick={() => setPrice(String(floorPrice))}
                      className="text-xs text-white/40 hover:text-white/70 transition-colors"
                    >
                      {t('fractions.matchFloor', { price: floorPrice })} <DhbCoin />
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 pr-16 text-white placeholder:text-white/30 outline-none transition-colors [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-white/40 text-sm">
                    <img src={dehubCoin} alt={tokenLabel()} className="w-4 h-4" />
                  </span>
                </div>
              </div>
              )}

              {free && (
                <div>
                  <label htmlFor="giveaway-max" className="mb-1.5 block text-sm text-white/60">{t('fractions.maxPerPerson', 'Most per person')}</label>
                  <input
                    id="giveaway-max"
                    inputMode="numeric"
                    value={maxEach}
                    onChange={(e) => setMaxEach(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder={t('fractions.noMax', 'No limit')}
                    className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none placeholder:text-white/60"
                  />
                </div>
              )}

              {/* Summary */}
              <div className="space-y-2">
                <div className="flex flex-wrap justify-between gap-1 text-sm">
                  <span className="text-white/60">{t('fractions.shareOfPost')}</span>
                  <span className="text-white">{sharePct.toFixed(1)}%</span>
                </div>
                <div className="flex flex-wrap justify-between gap-1 text-sm border-t border-white/10 pt-2">
                  <span className="text-white font-medium">{t('fractions.youReceive')}</span>
                  {free ? (
                    <span className="text-white font-bold">{t('fractions.freeBadge')}</span>
                  ) : (
                    <span className="text-white font-bold flex items-center gap-1.5">
                      <img src={dehubCoin} alt={tokenLabel()} className="w-4 h-4" />
                      {total.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                    </span>
                  )}
                </div>
                {dhbUsd > 0 && total > 0 && (
                  <p className="text-[11px] text-white/40 text-right">
                    ≈ ${(total * dhbUsd).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                  </p>
                )}
              </div>

              <p className="text-xs text-white/40 text-center">
                {free ? t('fractions.freeListNote') : t('fractions.listingFreeNote')}
              </p>
            </>,
            <Button
              onClick={handleSubmit}
              disabled={!isValid || createListing.isPending}
              className="w-full min-h-12 h-auto whitespace-normal bg-white/10 hover:bg-white/20 text-white border border-white/20 disabled:opacity-40"
            >
              {createListing.isPending ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" />{t('fractions.listingInProgress')}</>
              ) : (
                free
                  ? <><Gift className="w-4 h-4 mr-2" />{t('fractions.giveNFree', { count: quantity })}</>
                  : <><Tag className="w-4 h-4 mr-2" />{t('fractions.listNFractions', { count: quantity })}</>
              )}
            </Button>,
          )}
      </DrawerContent>
    </Drawer>
    <SendFractionsDrawer tokenId={tokenId} chainId={chainId} post={post} open={sendOpen}
      onOpenChange={(v) => { setSendOpen(v); if (!v) onOpenChange(false); }}
      presetQuantity={quantity > 0 ? Math.min(quantity, sellable) : undefined} />
    </>
  );
}
