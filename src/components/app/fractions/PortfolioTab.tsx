import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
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

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { HandCoins } from "lucide-react";

import X from "@/components/ui/cut-icons/close";
import { PageEmpty, PageSection } from '@/components/app/page-kit/PageKit';

import { Button } from '@/components/ui/button';
import { AppState } from '@/components/app/AppState';
import { OwnedFractions } from './OwnedFractions';
import { useMyNftAsks } from '@/hooks/use-my-nft-asks';
import { DEHUB_CONTRACTS } from '@/lib/api/token-holders';
import { postAsks } from '@/lib/market/my-asks';
import { useAuth } from '@/contexts/AuthContext';
import { offersToAnswer } from '@/lib/fraction-offers-to-answer';
import { hasDeletedPosition } from '@/lib/fraction-post-status';
import { useFractionPortfolio, livePositions, wholeDeletedPositions, type PortfolioPosition } from '@/hooks/use-fraction-portfolio';
import {
  useMyListings,
  useMyOffers,
  useCancelListing,
  useCancelOffer,
  type FractionOffer,
} from '@/hooks/use-fraction-marketplace';
import { useOfferResponse } from '@/hooks/use-fraction-checkout';
import { getFractionBalance } from '@/lib/api/token-holders';
import { SellFractionsDrawer } from './SellFractionsDrawer';
import { SendFractionsDrawer } from './SendFractionsDrawer';
import { SettlementRail } from './SettlementRail';
import { toast } from 'sonner';
import dehubCoin from '@/assets/dehub-coin.png';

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

/**
 * The Market shows this in pieces. 'owned' is what you hold (and offers on
 * it), 'sell' only what you hold, 'listed' your open asks and offers to answer, 'orders' your
 * asks and every open offer with the trades still waiting on someone. 'owned'
 * and 'listed' leave those trades to My collection, which keeps them on top.
 */
export function PortfolioTab({ part, empty }: {
  part: 'owned' | 'sell' | 'listed' | 'orders';
  /** What 'listed' says with nothing in it. */
  empty?: ReactNode;
}) {
  const { t } = useTranslation();
  const { walletAddress, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [selling, setSelling] = useState<PortfolioPosition | null>(null);
  const [sending, setSending] = useState<PortfolioPosition | null>(null);

  const held = part === 'owned' || part === 'sell';
  const {
    data: allPositions = [],
    isLoading,
    isError: positionsFailed,
    isFetching: positionsFetching,
    refetch: refetchPositions,
  } = useFractionPortfolio(walletAddress, { refreshOnMount: held, includeWallet: isAuthenticated });
  const { data: listings = [] } = useMyListings(walletAddress);
  const { asks } = useMyNftAsks(String(walletAddress ?? '').toLowerCase(), isAuthenticated && !!walletAddress && held);
  const nftPrices = useMemo(() => postAsks(asks, DEHUB_CONTRACTS), [asks]);
  const { data: offers } = useMyOffers(walletAddress);
  const cancelListing = useCancelListing();
  const cancelOffer = useCancelOffer();
  const deadOffers = useCloseDeadOffers(walletAddress, offers?.received);
  const receivedOffers = offersToAnswer(offers, allPositions, walletAddress).filter(
    (o) => !deadOffers.has(o.id) && !hasDeletedPosition(allPositions, o),
  );

  // Fractions of a deleted post stay on-chain, but the post is gone, so the
  // portfolio leaves them out. The ones you hold all of wait under their own
  // chip, where they can be deleted too.
  const positions = livePositions(allPositions);
  const deletedPosts = wholeDeletedPositions(allPositions);
  const activeListings = listings.filter(l => l.status === 'active');
  const postTitle = (tokenId: string) =>
    positions.find((p) => String(p.tokenId) === String(tokenId))?.title?.trim() || t('fractions.postNumber', { id: tokenId });
  const totalHeld = positions.reduce((sum, p) => sum + p.balance, 0);
  const showListed = part === 'listed' || part === 'orders';
  const showOffers = part === 'owned' || part === 'orders';

  if (!isAuthenticated) {
    return (
      <PageEmpty icon="fractions" title={t('fractions.signInToSee')} />
    );
  }

  return (
    <div className="space-y-6">
      {/* Bids aimed at you wait for an answer, so they come first */}
      {part !== 'sell' && !!receivedOffers.length && (
        <PageSection flush title={t('fractions.offersForYourFractions')}>
          <div className="divide-y divide-white/10">
            {receivedOffers.map((offer) => (
              <button
                key={offer.id}
                onClick={() => navigate(`/app/post/${offer.token_id}/info`)}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left transition-colors [@media(hover:hover)]:hover:bg-white/[0.04]"
              >
                <div className="min-w-0">
                  <p className="text-sm text-white truncate">{postTitle(offer.token_id)}</p>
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
        </PageSection>
      )}

      {selling && (
        <SellFractionsDrawer
          tokenId={selling.tokenId}
          chainId={selling.chainId}
          post={{
            title: selling.title || undefined,
            imageUrl: selling.imageUrl || undefined,
            type: selling.postType || undefined,
          }}
          held={selling.balance}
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

      {part === 'orders' ? <SettlementRail /> : null}

      {/* Holdings */}
      {held && (
      <section className="space-y-3">
        <div data-on-scene data-scene-pane="bar" className="flex items-baseline justify-between">
          <h2 className="text-sm font-medium text-white/60">{t('fractions.yourFractions')}</h2>
          {totalHeld > 0 && (
            <span className="text-xs text-white/30">
              {totalHeld.toLocaleString()} {t('fractions.acrossPosts', { count: positions.length })}
            </span>
          )}
        </div>

        {isLoading ? (
          <PageRowsLoading rows={5} className="py-3" />
        ) : positionsFailed && allPositions.length === 0 ? (
          <PageSection as="div" flush>
            <AppState
              kind="error"
              size="compact"
              title={t('common.failedToLoad')}
              primaryAction={{ label: t('common.retry'), onClick: () => void refetchPositions(), loading: positionsFetching }}
            />
          </PageSection>
        ) : positions.length + deletedPosts.length === 0 ? (
          <PageEmpty icon="stores" title={t('fractions.noneHeldYet')} body={t('fractions.noneHeldHint')} />
        ) : (
          <OwnedFractions
            wallet={walletAddress}
            positions={positions}
            deletedPosts={deletedPosts}
            listings={activeListings}
            nftPrices={nftPrices}
            onSell={setSelling}
            onSend={setSending}
            onOpen={(position) => navigate(`/app/post/${position.tokenId}/info`)}
          />
        )}
      </section>
      )}

      {/* Your asks */}
      {showListed && activeListings.length > 0 && (
        <PageSection flush title={t('fractions.listedForSale')}>
          <div className="divide-y divide-white/10">
            {activeListings.map((listing) => {
              const available = listing.quantity - listing.filled_quantity;
              return (
                <div
                  key={listing.id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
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
        </PageSection>
      )}

      {/* Your bids */}
      {showOffers && !!offers?.made.length && (
        <PageSection flush title={t('fractions.offersYouMade')}>
          <div className="divide-y divide-white/10">
            {offers.made.map((offer) => (
              <div
                key={offer.id}
                className="flex items-center justify-between gap-3 px-4 py-3"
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
        </PageSection>
      )}

      {part === 'listed' && !activeListings.length && !receivedOffers.length ? empty : null}
      {part === 'orders' && !activeListings.length && !offers?.made.length && !receivedOffers.length ? (
        <PageEmpty icon="stores" title={t('nftMarket.noOrders', { defaultValue: 'No open listings or offers' })} />
      ) : null}
    </div>
  );
}
