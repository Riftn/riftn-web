import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { AppState } from '@/components/app/AppState';
import { useTranslation as _useCopy } from 'react-i18next';
import { tokenLabel } from '@/lib/token-label';
/**
 * Fraction Market Panel
 * =====================
 * One post's order book: asks, bids, and your position in it.
 *
 * Lifted out of PostInfoPage so the post page and the marketplace are the same
 * code. They were never going to stay in step otherwise — the panel on the post
 * page was the only fraction UI that existed, and everything it got wrong
 * (whole-listing buys, unverified settlement, a balance read from a five-minute
 * cache) would have had to be got wrong twice.
 */

import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DhbCoin } from '@/components/app/DhbAmount';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Loader2, Tag, HandCoins, Users, Clock } from "lucide-react";
import Send from '@/components/ui/cut-icons/send';
import Plus from "@/components/ui/cut-icons/add";

import {
  useFractionListings,
  useFractionOffers,
  useFractionTrades,
  useCancelListing,
  useCancelOffer,
  useSellerStatsBatch,
  TOTAL_FRACTIONS,
  type FractionListing,
  type FractionOffer,
  type FractionTrade,
} from '@/hooks/use-fraction-marketplace';
import { useOfferResponse, type PostSnapshot } from '@/hooks/use-fraction-checkout';
import { useFractionBalance } from '@/hooks/use-fraction-balance';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { BuyFractionDrawer } from './BuyFractionDrawer';
import { MakeOfferDrawer } from './MakeOfferDrawer';
import { SellFractionsDrawer } from './SellFractionsDrawer';
import { SendFractionsDrawer } from './SendFractionsDrawer';
import { WholeSaleBanner } from './WholeSaleBanner';
import { SellerTrustBadge } from './SellerTrustBadge';
import { SettlementRail } from './SettlementRail';
import dehubCoin from '@/assets/dehub-coin.png';
import { PersonName } from '@/components/app/person/PersonName';
import { incomingBook, offerIdFrom, offerNotice, verifiedRows } from '@/lib/fraction-offer-status';
import { hiddenOfferIds, hideOfferForMe } from '@/lib/fraction-offer-hide';
import { PageSection } from '@/components/app/page-kit/PageKit';
import { LoadFailed } from '@/components/app/LoadFailed';
import { shortDay } from '@/lib/short-date';

interface FractionMarketPanelProps {
  tokenId: string;
  chainId?: number;
  post?: PostSnapshot;
  fromOffer?: boolean;
  offerId?: string;
}

export function FractionMarketPanel({ tokenId, chainId = 8453, post, fromOffer, offerId }: FractionMarketPanelProps) {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const [sellOpen, setSellOpen] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const [offerOpen, setOfferOpen] = useState(false);
  const [buyListing, setBuyListing] = useState<FractionListing | null>(null);

  const me = walletAddress?.toLowerCase() ?? '';
  const id = offerIdFrom({ offerId });
  const asks = useFractionListings(tokenId, fromOffer);
  const bids = useFractionOffers(tokenId, fromOffer ? { viewer: me, offerId: id } : undefined);
  const loadingListings = asks.isLoading || (fromOffer && asks.isFetching && !asks.isFetchedAfterMount);
  const loadingOffers = bids.isLoading || (fromOffer && bids.isFetching && !bids.isFetchedAfterMount);
  const listings = (fromOffer ? verifiedRows(asks) : asks.data) ?? [];
  const verified = verifiedRows(bids);
  const offers = (fromOffer ? verified : bids.data) ?? [];
  const { data: trades = [], isLoading: loadingTrades, isLoadingError: tradesFailed, refetch: refetchTrades } = useFractionTrades(tokenId);
  // Who bought into this post: every paid or settled trade, newest first.
  const buys = trades;
  const { data: balance } = useFractionBalance(tokenId, chainId);
  const { data: sellerStats = {} } = useSellerStatsBatch(listings.map(l => l.seller_address));
  const cancelListing = useCancelListing();
  const cancelOffer = useCancelOffer();
  const { accept, reject } = useOfferResponse();

  const held = balance ?? 0;
  const holdsFractions = held > 0;
  // Offers someone hid for themselves (an open offer they can't fill).
  const [hidden, setHidden] = useState<Set<string>>(() => hiddenOfferIds(me));
  useEffect(() => setHidden(hiddenOfferIds(me)), [me]);
  const visible = offers.filter(o => !hidden.has(o.id));
  const book = fromOffer ? incomingBook(visible, tokenId, me, id) : null;
  const shownOffers = book?.offers ?? visible;
  const notice = book && !loadingOffers
    ? offerNotice(verified ? book.state : 'error', t)
    : null;

  // An offer aimed at you is dead once you hold none of this post: close it
  // so it stops showing as something you could still answer. Only once the
  // balance read has come back as a real zero (null means unknown).
  const closedRef = useRef(new Set<string>());
  useEffect(() => {
    if (fromOffer || !me || balance !== 0) return;
    for (const o of offers) {
      if (o.target_seller?.toLowerCase() !== me || closedRef.current.has(o.id)) continue;
      closedRef.current.add(o.id);
      reject.mutate({ offerId: o.id, tokenId: o.token_id, quiet: true });
    }
  }, [fromOffer, me, balance, offers, reject]);

  const hideOffer = (offer: FractionOffer) => {
    hideOfferForMe(me, offer.id);
    setHidden(hiddenOfferIds(me));
    toast.success(t('fractions.offerHidden', { defaultValue: 'Offer hidden' }));
  };
  const holdsEverything = held >= TOTAL_FRACTIONS;

  const handleCancelListing = async (listing: FractionListing) => {
    try {
      await cancelListing.mutateAsync({ listingId: listing.id, tokenId: listing.token_id });
      toast.success(t('fractions.listingCancelled'));
    } catch (err) {
      toast.error((err as Error)?.message || t('fractions.cancelFailed'));
    }
  };

  const handleCancelOffer = async (offer: FractionOffer) => {
    try {
      await cancelOffer.mutateAsync({ offerId: offer.id, tokenId: offer.token_id });
      toast.success(t('fractions.offerWithdrawn'));
    } catch (err) {
      toast.error((err as Error)?.message || t('fractions.withdrawFailed'));
    }
  };

  return (
    <div className="space-y-4">
      <SettlementRail tokenId={tokenId} />
      <WholeSaleBanner tokenId={tokenId} />

      <PageSection flush className="overflow-hidden">
        <SellFractionsDrawer
          tokenId={tokenId}
          chainId={chainId}
          post={post}
          open={sellOpen}
          onOpenChange={setSellOpen}
        />
        <SendFractionsDrawer
          tokenId={tokenId}
          chainId={chainId}
          post={post}
          open={sendOpen}
          onOpenChange={setSendOpen}
        />
        <BuyFractionDrawer
          listing={buyListing}
          open={!!buyListing}
          onOpenChange={(v) => { if (!v) setBuyListing(null); }}
        />
        <MakeOfferDrawer
          tokenId={tokenId}
          postTitle={post?.title}
          chainId={chainId}
          open={offerOpen}
          onOpenChange={setOfferOpen}
        />

        <Tabs defaultValue={fromOffer ? 'offers' : 'listings'} className="w-full">
          <TabsList
            data-keep-square
            className="w-full bg-transparent border-b border-white/10 rounded-none h-auto p-0"
          >
            <TabsTrigger
              value="listings"
              data-keep-square
              className="flex-1 rounded-none border-b-2 border-transparent data-[state=active]:border-white data-[state=active]:bg-transparent bg-transparent py-3 px-1 text-xs sm:text-sm text-white/60 data-[state=active]:text-white"
            >
              <Tag className="w-4 h-4 mr-1.5 shrink-0" />
              {t('fractions.forSaleTab')} {listings.length > 0 && `(${listings.length})`}
            </TabsTrigger>
            <TabsTrigger
              value="offers"
              data-keep-square
              className="flex-1 rounded-none border-b-2 border-transparent data-[state=active]:border-white data-[state=active]:bg-transparent bg-transparent py-3 px-1 text-xs sm:text-sm text-white/60 data-[state=active]:text-white"
            >
              <HandCoins className="w-4 h-4 mr-1.5 shrink-0" />
              {t('fractions.offersTab')} {shownOffers.length > 0 && `(${shownOffers.length})`}
            </TabsTrigger>
            <TabsTrigger
              value="buyers"
              data-keep-square
              className="flex-1 rounded-none border-b-2 border-transparent data-[state=active]:border-white data-[state=active]:bg-transparent bg-transparent py-3 px-1 text-xs sm:text-sm text-white/60 data-[state=active]:text-white"
            >
              <Users className="w-4 h-4 mr-1.5 shrink-0" />
              {t('fractions.buyersTab', 'Buyers')} {buys.length > 0 && `(${buys.length})`}
            </TabsTrigger>
          </TabsList>

          {/* Asks */}
          <TabsContent value="listings" className="p-4 mt-0">
            {loadingListings ? (
              <PageRowsLoading rows={3} bare className="pb-4" />
            ) : fromOffer && asks.isLoadingError ? (
              <p className="text-sm text-white/60">{t('postInfo.unavailable')}</p>
            ) : listings.length === 0 ? (
              <AppState icon="fractions" size="drawer" title={t('fractions.nothingForSaleYet')} />
            ) : (
              <div className="mb-4 divide-y divide-white/10">
                {listings.map((listing) => {
                  const isMine =
                    walletAddress?.toLowerCase() === listing.seller_address.toLowerCase();
                  const available = listing.quantity - listing.filled_quantity;
                  const free = Number(listing.price_per_fraction) === 0;
                  return (
                    <div
                      key={listing.id}
                      className="py-3 first:pt-0"
                    >
                      <div className="flex items-center justify-between mb-2 gap-2">
                        <span className="text-[13px] text-white/60 flex items-center gap-2 min-w-0">
                          <span className="truncate"><PersonName address={listing.seller_address} /></span>
                          {isMine && <span className="text-primary shrink-0">{t('fractions.you')}</span>}
                        </span>
                        <SellerTrustBadge
                          stats={sellerStats[listing.seller_address.toLowerCase()]}
                          compact
                        />
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-white font-medium">{t('fractions.fractionCount', { count: available })}</p>
                          <p className="text-xs text-white/60">
                            {free ? (
                              t('fractions.freeShare', { pct: ((available / TOTAL_FRACTIONS) * 100).toFixed(1) })
                            ) : (
                              <>
                                {listing.price_per_fraction} <DhbCoin /> {t('fractions.eachDot')}{' '}
                                {t('fractions.pctOfPost', { pct: ((available / TOTAL_FRACTIONS) * 100).toFixed(1) })}
                              </>
                            )}
                          </p>
                          {isMine && (
                            <p className="text-[11px] text-zinc-400 mt-0.5">
                              {t('fractions.soldOfListing', 'Sold {{sold}} of {{total}}', { sold: listing.filled_quantity, total: listing.quantity })}
                            </p>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-white font-bold">
                            {free ? t('fractions.freeBadge') : (
                              <>
                                {(available * listing.price_per_fraction).toLocaleString(undefined, {
                                  maximumFractionDigits: 2,
                                })}{' '}
                                <DhbCoin />
                              </>
                            )}
                          </p>
                          {isMine ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-red-400 hover:text-red-300 text-xs mt-1 h-7 px-2"
                              onClick={() => handleCancelListing(listing)}
                              disabled={cancelListing.isPending}
                            >
                              {t('fractions.cancel')}
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              className="bg-white/10 hover:bg-white/20 text-white text-xs mt-1 h-7 px-3"
                              onClick={() => setBuyListing(listing)}
                            >
                              {free ? t('fractions.claim') : t('fractions.buy')}
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="space-y-2">
              {holdsFractions && (
                <Button
                  onClick={() => setSellOpen(true)}
                  className="w-full bg-white/10 hover:bg-white/20 text-white border border-white/20"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  {t('fractions.sellYourFractions', { held })}
                </Button>
              )}
              {holdsFractions && (
                <Button
                  onClick={() => setSendOpen(true)}
                  className="w-full bg-white/10 hover:bg-white/20 text-white border border-white/20"
                >
                  <Send className="w-4 h-4 mr-2" />
                  {t('fractions.giftTitle')}
                </Button>
              )}
              {!holdsEverything && (
                <Button
                  onClick={() => setOfferOpen(true)}
                  variant="ghost"
                  className="w-full text-white/60 hover:text-white"
                >
                  <HandCoins className="w-4 h-4 mr-2" />
                  {t('fractions.makeAnOfferAction')}
                </Button>
              )}
            </div>
          </TabsContent>

          {/* Bids */}
          <TabsContent value="offers" className="p-4 mt-0">
            {notice && <p role="status" className="mb-3 text-sm text-white/70">{notice}</p>}
            {loadingOffers ? (
              <PageRowsLoading rows={3} bare className="pb-4" />
            ) : notice && shownOffers.length === 0 ? null : shownOffers.length === 0 ? (
              <AppState icon="fractions" size="drawer" title={t('fractions.noOffersYet')} />
            ) : (
              <div className="mb-4 divide-y divide-white/10">
                {shownOffers.map((offer) => {
                  const isBuyer =
                    walletAddress?.toLowerCase() === offer.buyer_address.toLowerCase();
                  const aimedAtMe = !!me && offer.target_seller?.toLowerCase() === me;
                  // Anyone the offer is aimed at, or any holder of an open
                  // offer, can turn it down, even holding fewer than it asks.
                  const canDecline = !isBuyer && (aimedAtMe || (!offer.target_seller && holdsFractions));
                  const isRejecting = reject.isPending && reject.variables?.offerId === offer.id;
                  // Only a holder can fill a bid, and only for as much as they
                  // hold — the old panel offered Accept to anyone with any
                  // balance and let the transfer revert.
                  const canFill = holdsFractions && !isBuyer && held >= offer.quantity;
                  const isAccepting = accept.isPending && accept.variables?.id === offer.id;
                  return (
                    <div key={offer.id} className="py-3 first:pt-0">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[13px] text-white/60">
                          <PersonName address={offer.buyer_address} />
                          {book && String(offer.id) === id && (
                            <span className="ml-1 text-primary">{t('fractions.notifiedOffer', { defaultValue: 'Offer from notification' })}</span>
                          )}
                          {isBuyer && <span className="text-primary ml-1">{t('fractions.you')}</span>}
                        </span>
                        {offer.target_seller && (
                          <span className="text-xs text-zinc-400">{_copy("copy.855ffa7d1809", { defaultValue: "Directed" })}</span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-white font-medium">{t('fractions.fractionCount', { count: offer.quantity })}</p>
                          <p className="text-xs text-white/60">
                            {offer.price_per_fraction} <DhbCoin /> {t('fractions.each')}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-white font-bold flex items-center gap-1 justify-end">
                            <img src={dehubCoin} alt={tokenLabel()} className="w-3.5 h-3.5" />
                            {(offer.quantity * offer.price_per_fraction).toLocaleString(undefined, {
                              maximumFractionDigits: 2,
                            })}
                          </p>
                          {isBuyer ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-red-400 hover:text-red-300 text-xs mt-1 h-7 px-2"
                              onClick={() => handleCancelOffer(offer)}
                              disabled={cancelOffer.isPending}
                            >
                              {t('fractions.withdraw')}
                            </Button>
                          ) : canFill ? (
                            <div className="flex gap-1 mt-1 justify-end">
                              <Button
                                size="sm"
                                variant="secondary" className="text-xs h-7 px-2"
                                onClick={() => accept.mutate(offer)}
                                disabled={isAccepting}
                              >
                                {isAccepting ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  t('fractions.sell')
                                )}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-red-400 hover:text-red-300 text-xs h-7 px-2"
                                onClick={() =>
                                  reject.mutate({ offerId: offer.id, tokenId: offer.token_id })
                                }
                                disabled={isAccepting || reject.isPending}
                              >
                                {isRejecting ? <Loader2 className="w-3 h-3 animate-spin" /> : t('fractions.declineOffer', { defaultValue: 'Decline' })}
                              </Button>
                            </div>
                          ) : canDecline ? (
                            <div className="flex items-center gap-2 mt-1 justify-end">
                              {holdsFractions ? (
                                <span className="text-[11px] text-white/55">
                                  {t('fractions.needsYouHold', { needed: offer.quantity, held })}
                                </span>
                              ) : null}
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-red-400 hover:text-red-300 text-xs h-7 px-2"
                                onClick={() => reject.mutate({ offerId: offer.id, tokenId: offer.token_id })}
                                disabled={reject.isPending}
                                data-decline-offer
                              >
                                {isRejecting ? <Loader2 className="w-3 h-3 animate-spin" /> : t('fractions.declineOffer', { defaultValue: 'Decline' })}
                              </Button>
                            </div>
                          ) : !isBuyer && me ? (
                            // Holding none of this post: an open offer is for
                            // the people who do. Say so, and let you hide it.
                            <div className="flex items-center gap-2 mt-1 justify-end">
                              <span className="text-[11px] text-white/55 max-w-[11rem] text-right">
                                {t('fractions.openToHolders', { defaultValue: 'Open to anyone who holds fractions of this post' })}
                              </span>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-white/60 hover:text-white text-xs h-7 px-2"
                                onClick={() => hideOffer(offer)}
                                data-hide-offer
                              >
                                {t('fractions.hideOffer', { defaultValue: 'Hide' })}
                              </Button>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="space-y-2">
              {!holdsEverything && (
                <Button
                  onClick={() => setOfferOpen(true)}
                  className="w-full bg-white/10 hover:bg-white/20 text-white border border-white/20"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  {t('fractions.makeAnOfferAction')}
                </Button>
              )}
              {holdsFractions && (
                <Button
                  onClick={() => setSellOpen(true)}
                  variant="ghost"
                  className="w-full text-white/60 hover:text-white"
                >
                  <Tag className="w-4 h-4 mr-2" />
                  {t('fractions.sellYourFractions', { held })}
                </Button>
              )}
            </div>
          </TabsContent>

          {/* Who bought: one row per trade on this post */}
          <TabsContent value="buyers" className="p-4 mt-0">
            {loadingTrades ? (
              <PageRowsLoading rows={3} bare />
            ) : tradesFailed && !buys.length ? (
              <LoadFailed onRetry={refetchTrades} />
            ) : buys.length === 0 ? (
              <AppState icon="accounts" size="drawer" title={t('fractions.noBuyersYet', 'No one has bought fractions of this post yet')} />
            ) : (
              <div className="divide-y divide-white/10" data-fraction-buyers>
                {buys.map(trade => (
                  <BuyerRow key={trade.id} trade={trade} me={walletAddress} />
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </PageSection>
    </div>
  );
}

function BuyerRow({ trade, me }: { trade: FractionTrade; me?: string | null }) {
  const { t } = useTranslation();
  const mine = me?.toLowerCase();
  const soldByMe = !!mine && trade.seller_address.toLowerCase() === mine;
  const boughtByMe = !!mine && trade.buyer_address.toLowerCase() === mine;
  const settled = trade.status === 'settled';
  const when = new Date(trade.settled_at || trade.created_at);
  return (
    <div className="flex items-center justify-between gap-3 py-3 first:pt-0">
      <div className="min-w-0">
        <p className="text-[13px] text-white/70 truncate">
          <PersonName address={trade.buyer_address} />
          {boughtByMe && <span className="text-primary ml-1">{t('fractions.you')}</span>}
        </p>
        <p className="text-white text-sm font-medium">
          {t('fractions.fractionCount', { count: trade.quantity })}
          {soldByMe && <span className="text-white/40 text-[11px] font-normal ml-1">{t('fractions.fromYou', 'from you')}</span>}
        </p>
        <p className="text-[11px] text-white/55 flex items-center gap-1">
          <Clock className="w-3 h-3" />
          {shortDay(when)}
        </p>
      </div>
      <div className="text-right shrink-0">
        {trade.price_per_fraction > 0 ? (
          <p className="text-white font-semibold text-sm flex items-center gap-1 justify-end">
            <img src={dehubCoin} alt={tokenLabel()} className="w-3.5 h-3.5" />
            {(trade.quantity * trade.price_per_fraction).toLocaleString(undefined, { maximumFractionDigits: 2 })}
          </p>
        ) : (
          <p className="text-white font-semibold text-sm">{t('fractions.freeBadge')}</p>
        )}
        <p className={trade.status === 'overdue' && !settled ? 'text-[11px] text-red-300' : 'text-[11px] text-white/60'}>
          {settled ? t('fractions.statusSettled') : trade.status === 'overdue' ? t('fractions.statusOverdue', 'Late') : t('fractions.statusInProgress', 'In progress')}
        </p>
      </div>
    </div>
  );
}
