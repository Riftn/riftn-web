import { FractionPostNumber } from './FractionPostNumber';
import { tokenLabel } from '@/lib/token-label';
/**
 * Portfolio
 * =========
 * What you hold, what you have listed, and what you owe.
 *
 * The settlement rail sits at the top on purpose: an open trade is the one
 * thing on this page that has a clock on it, and burying it under a grid of
 * holdings is how a seller misses a delivery window and takes a strike they
 * did not mean to take.
 */

import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Loader2, ImageIcon, HandCoins } from "lucide-react";
import Wallet from "@/components/ui/cut-icons/wallet";

import X from "@/components/ui/cut-icons/close";
import ChevronRight from "@/components/ui/cut-icons/next";
import { ThemedIcon } from "@/components/app/war/WarHudIcon";

import { Button } from '@/components/ui/button';
import { AppState } from '@/components/app/AppState';
import { FractionThumb } from './FractionThumb';
import { useAuth } from '@/contexts/AuthContext';
import { hasDeletedPosition } from '@/lib/fraction-post-status';
import { useFractionPortfolio, livePositions, type PortfolioPosition } from '@/hooks/use-fraction-portfolio';
import {
  useMyListings,
  useMyOffers,
  useCancelListing,
  useCancelOffer,
  TOTAL_FRACTIONS,
  type FractionOffer,
} from '@/hooks/use-fraction-marketplace';
import { useOfferResponse } from '@/hooks/use-fraction-checkout';
import { getFractionBalance } from '@/lib/api/token-holders';
import { SellFractionsDrawer } from './SellFractionsDrawer';
import { SendFractionsDrawer } from './SendFractionsDrawer';
import { SettlementRail } from './SettlementRail';
import { toast } from 'sonner';
import dehubCoin from '@/assets/dehub-coin.png';

const positionActionClass =
  "min-h-11 min-w-0 rounded-xl border border-foreground/20 px-1 py-1 text-center text-xs font-medium leading-tight text-foreground [overflow-wrap:anywhere] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-safe:transition-transform motion-safe:hover:scale-[1.02] motion-safe:active:scale-[0.98]";

function PositionCard({
  position,
  onSell,
  onSend,
  onOpen,
}: {
  position: PortfolioPosition;
  onSell: () => void;
  onSend: () => void;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-white/10 bg-white/5">
      <button type="button" onClick={onOpen} className="block w-full text-left">
        <div className="aspect-square bg-white/5 relative overflow-hidden">
          <FractionThumb
            tokenId={String(position.tokenId)}
            imageUrl={position.imageUrl}
            title={position.title}
            postType={position.postType}
            width={300}
          />
          <span data-on-media className="absolute top-2 left-2 text-[10px] font-semibold bg-black/70 text-white/90 px-1.5 py-0.5 rounded backdrop-blur-sm">
            {position.balance} / {TOTAL_FRACTIONS}
          </span>
          {position.isCreator && (
            <span className="absolute top-2 right-2 text-[10px] font-semibold bg-white/90 text-black px-1.5 py-0.5 rounded">
              {t('fractions.yours')}
            </span>
          )}
        </div>
        <div className="p-3 pb-1.5">
          <h3 className="text-sm font-medium text-white truncate">
            {position.title?.trim() || t('fractions.postNumber', { id: position.tokenId })}
          </h3>
          <FractionPostNumber title={position.title} tokenId={position.tokenId} />
          <p className="text-xs text-zinc-400">{t('fractions.pctOfPost', { pct: position.percentage.toFixed(1) })}</p>
        </div>
      </button>
      <div className="mt-auto grid grid-cols-2 gap-1.5 px-2 pb-2">
        <button type="button" onClick={onSell} className={positionActionClass}>
          {t('fractions.sell')}
        </button>
        <button type="button" onClick={onSend} data-send-fraction className={positionActionClass}>
          {t('fractions.giftSend', 'Send')}
        </button>
      </div>
    </div>
  );
}

/**
 * `part`: the Market's Mine tab shows this in pieces. 'owned' is what you hold
 * (and offers on it), 'listed' only your open asks. Both leave the settlement
 * rail to the Mine tab, which keeps it above every piece.
 */
/**
 * An offer aimed at you is dead once you hold none of that post (you sold or
 * sent them all): close it on the market and drop it from the list. Only a
 * real zero read from the chain counts; an unknown balance leaves it open.
 */
function useCloseDeadOffers(wallet: string | null | undefined, received: FractionOffer[] | undefined): Set<string> {
  const { reject } = useOfferResponse();
  const [closed, setClosed] = useState<Set<string>>(() => new Set());
  const checked = useRef(new Set<string>());
  const rejectRef = useRef(reject);
  rejectRef.current = reject;
  useEffect(() => {
    if (!wallet || !received?.length) return;
    let live = true;
    for (const o of received) {
      if (checked.current.has(o.id)) continue;
      checked.current.add(o.id);
      void getFractionBalance(wallet, o.token_id, o.chain_id || 8453).then((balance) => {
        if (!live || balance !== 0) return;
        setClosed((prev) => new Set(prev).add(o.id));
        rejectRef.current.mutate({ offerId: o.id, tokenId: o.token_id, quiet: true });
      });
    }
    return () => { live = false; };
  }, [wallet, received]);
  return closed;
}

export function PortfolioTab({ part = 'all' }: { part?: 'all' | 'owned' | 'listed' } = {}) {
  const { t } = useTranslation();
  const { walletAddress, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [selling, setSelling] = useState<PortfolioPosition | null>(null);
  const [sending, setSending] = useState<PortfolioPosition | null>(null);

  const {
    data: allPositions = [],
    isLoading,
    isError: positionsFailed,
    isFetching: positionsFetching,
    refetch: refetchPositions,
  } = useFractionPortfolio(walletAddress, { refreshOnMount: part === 'owned', includeWallet: isAuthenticated && part === 'owned' });
  const { data: listings = [] } = useMyListings(walletAddress);
  const { data: offers } = useMyOffers(walletAddress);
  const cancelListing = useCancelListing();
  const cancelOffer = useCancelOffer();
  const deadOffers = useCloseDeadOffers(walletAddress, offers?.received);
  const receivedOffers = (offers?.received ?? []).filter(
    (o) => !deadOffers.has(o.id) && !hasDeletedPosition(allPositions, o),
  );

  // Fractions of a deleted post stay on-chain, but the post is gone, so the
  // portfolio leaves them out entirely.
  const positions = livePositions(allPositions);
  const activeListings = listings.filter(l => l.status === 'active');
  const totalHeld = positions.reduce((sum, p) => sum + p.balance, 0);
  const showOwned = part !== 'listed';
  const showListed = part !== 'owned';

  if (!isAuthenticated) {
    return (
      <div className="text-center py-16">
        <Wallet className="w-10 h-10 text-white/15 mx-auto mb-3" />
        <p className="text-white/40 text-sm">{t('fractions.signInToSee')}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {selling && (
        <SellFractionsDrawer
          tokenId={selling.tokenId}
          chainId={selling.chainId}
          post={{
            title: selling.title || undefined,
            imageUrl: selling.imageUrl || undefined,
            type: selling.postType || undefined,
          }}
          open
          onOpenChange={(v) => { if (!v) setSelling(null); }}
        />
      )}

      {sending && (
        <SendFractionsDrawer
          tokenId={sending.tokenId}
          chainId={sending.chainId}
          post={{
            title: sending.title || undefined,
            imageUrl: sending.imageUrl || undefined,
            type: sending.postType || undefined,
          }}
          open
          onOpenChange={(v) => { if (!v) setSending(null); }}
        />
      )}

      {part === 'all' ? <SettlementRail /> : null}

      {/* Every share of post earnings paid for the fractions held here. */}
      {showOwned && (
      <button
        type="button"
        onClick={() => navigate('/app/fraction-earnings')}
        className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-3 text-left motion-safe:transition-transform motion-safe:active:scale-[0.98] [@media(hover:hover)]:hover:border-white/20"
      >
        <ThemedIcon icon="fractions" alt="" className="h-7 w-7 shrink-0 object-contain" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-white">{t('fractionEarnings.title', { defaultValue: 'Fraction earnings' })}</span>
          <span className="block truncate text-xs text-white/50">{t('fractionEarnings.portfolioHint', { defaultValue: 'Every share of post earnings paid to you' })}</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-white/40" />
      </button>
      )}

      {/* Holdings */}
      {showOwned && (
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-medium text-white/60">{t('fractions.yourFractions')}</h2>
          {totalHeld > 0 && (
            <span className="text-xs text-white/30">
              {totalHeld.toLocaleString()} {t('fractions.acrossPosts', { count: positions.length })}
            </span>
          )}
        </div>

        {isLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="w-6 h-6 text-white/30 animate-spin" />
          </div>
        ) : positionsFailed && allPositions.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-white/5">
            <AppState
              kind="error"
              size="compact"
              title={t('common.failedToLoad')}
              primaryAction={{ label: t('common.retry'), onClick: () => void refetchPositions(), loading: positionsFetching }}
            />
          </div>
        ) : positions.length === 0 ? (
          <div className="text-center py-12 rounded-xl border border-white/10 bg-white/5">
            <ImageIcon className="w-8 h-8 text-white/15 mx-auto mb-2" />
            <p className="text-white/40 text-sm">{t('fractions.noneHeldYet')}</p>
            <p className="text-white/25 text-xs mt-1">
              {t('fractions.noneHeldHint')}
            </p>
          </div>
        ) : (
          <>
            {positions.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {positions.map((position) => (
                  <PositionCard
                    key={`${position.chainId}-${position.tokenId}`}
                    position={position}
                    onSell={() => setSelling(position)}
                    onSend={() => setSending(position)}
                    onOpen={() => navigate(`/app/post/${position.tokenId}/info`)}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </section>
      )}

      {/* Your asks */}
      {showListed && activeListings.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-medium text-white/60">{t('fractions.listedForSale')}</h2>
          <div className="space-y-2">
            {activeListings.map((listing) => {
              const available = listing.quantity - listing.filled_quantity;
              return (
                <div
                  key={listing.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm text-white truncate">
                      {listing.post_title?.trim() || t('fractions.postNumber', { id: listing.token_id })}
                    </p>
                    <FractionPostNumber title={listing.post_title} tokenId={listing.token_id} />
                    <p className="text-xs text-white/50 flex items-center gap-1">
                      {t('fractions.fractionCountDot', { count: available })}
                      <img src={dehubCoin} alt={tokenLabel()} className="w-3 h-3" />
                      {t('fractions.priceEach', { price: listing.price_per_fraction })}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-red-400 hover:text-red-300 text-xs h-8 shrink-0"
                    disabled={cancelListing.isPending}
                    onClick={async () => {
                      try {
                        await cancelListing.mutateAsync({
                          listingId: listing.id,
                          tokenId: listing.token_id,
                        });
                        toast.success(t('fractions.listingCancelled'));
                      } catch (err) {
                        toast.error((err as Error)?.message || t('fractions.cancelFailed'));
                      }
                    }}
                  >
                    <X className="w-3.5 h-3.5 mr-1" />
                    {t('fractions.cancel')}
                  </Button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Mine > Owned: open trades sit under the wallet and earnings rows,
          right above the offers you've made. */}
      {part === 'owned' ? <SettlementRail /> : null}

      {/* Your bids */}
      {showOwned && !!offers?.made.length && (
        <section className="space-y-3">
          <h2 className="text-sm font-medium text-white/60">{t('fractions.offersYouMade')}</h2>
          <div className="space-y-2">
            {offers.made.map((offer) => (
              <div
                key={offer.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-3"
              >
                <div className="min-w-0">
                  <p className="text-sm text-white truncate">{t('fractions.postNumber', { id: offer.token_id })}</p>
                  <p className="text-xs text-white/50 flex items-center gap-1">
                    {t('fractions.fractionCountDot', { count: offer.quantity })}
                    <img src={dehubCoin} alt={tokenLabel()} className="w-3 h-3" />
                    {t('fractions.priceEach', { price: offer.price_per_fraction })}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-red-400 hover:text-red-300 text-xs h-8 shrink-0"
                  disabled={cancelOffer.isPending}
                  onClick={async () => {
                    try {
                      await cancelOffer.mutateAsync({
                        offerId: offer.id,
                        tokenId: offer.token_id,
                      });
                      toast.success(t('fractions.offerWithdrawn'));
                    } catch (err) {
                      toast.error((err as Error)?.message || t('fractions.withdrawFailed'));
                    }
                  }}
                >
                  <X className="w-3.5 h-3.5 mr-1" />
                  {t('fractions.withdraw')}
                </Button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Bids aimed at you */}
      {showOwned && !!receivedOffers.length && (
        <section className="space-y-3">
          <h2 className="text-sm font-medium text-white/60">{t('fractions.offersForYourFractions')}</h2>
          <div className="space-y-2">
            {receivedOffers.map((offer) => (
              <button
                key={offer.id}
                onClick={() => navigate(`/app/post/${offer.token_id}/info`)}
                className="w-full flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-3 text-left hover:border-white/20 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm text-white truncate">{t('fractions.postNumber', { id: offer.token_id })}</p>
                  <p className="text-xs text-white/50 flex items-center gap-1">
                    {t('fractions.fractionCountDot', { count: offer.quantity })}
                    <img src={dehubCoin} alt={tokenLabel()} className="w-3 h-3" />
                    {t('fractions.priceEach', { price: offer.price_per_fraction })}
                  </p>
                </div>
                <span className="text-xs text-white/40 flex items-center gap-1 shrink-0">
                  <HandCoins className="w-3.5 h-3.5" />
                  {t('fractions.review')}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
