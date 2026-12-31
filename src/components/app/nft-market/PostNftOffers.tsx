import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { TokenAmount } from '@/components/app/DhbAmount';
import { KitButton, PageSection } from '@/components/app/page-kit/PageKit';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { PersonName } from '@/components/app/person/PersonName';
import { LoadFailed } from '@/components/app/LoadFailed';
import { SendFractionsDrawer } from '@/components/app/fractions/SendFractionsDrawer';
import { useAuth } from '@/contexts/AuthContext';
import { fetchMarketConfig, fetchNft, isBuyable, offerCurrency, type MarketOrder } from '@/lib/market/market';
import { priceNow } from '@/lib/market/seaport';
import { formatPrice } from './NftCard';
import { NftSheet, heldAmount, type NftSheetTarget } from './NftSheet';

interface Props {
  tokenId: string;
  chainId: number;
  contract: string | null;
  name?: string | null;
  image?: string | null;
}

/** Post info of an NFT: its price, the offers on it, and the way to buy, offer or list. */
export function PostNftOffers({ tokenId, chainId, contract, name, image }: Props) {
  const { t } = useTranslation();
  const { isAuthenticated, walletAddress, openLoginModal } = useAuth();
  const [target, setTarget] = useState<NftSheetTarget | null>(null);
  const [sending, setSending] = useState(false);
  const me = (walletAddress ?? '').toLowerCase();
  const nft: NftSheetTarget = { chainId, contract: contract ?? '', tokenId, standard: 'erc1155', name, image, postTokenId: tokenId };
  // Same keys as the sheet, so it opens on what is already here.
  const detail = useQuery({
    queryKey: ['nft-market', 'nft', chainId, contract, tokenId],
    queryFn: () => fetchNft(chainId, contract!, tokenId),
    enabled: !!contract,
    staleTime: 15_000,
  });
  const holding = useQuery({
    queryKey: ['nft-market', 'held', chainId, contract, tokenId, me],
    queryFn: () => heldAmount(nft, me),
    enabled: !!contract && !!me,
    staleTime: 15_000,
  });
  const config = useQuery({ queryKey: ['nft-market', 'config'], queryFn: fetchMarketConfig, staleTime: 10 * 60_000 });
  if (!contract) return null;

  const listing = detail.data?.listings.find(isBuyable);
  const offers = detail.data?.offers.filter(isBuyable) ?? [];
  const mine = listing?.maker.toLowerCase() === me;
  const holds = (holding.data?.held ?? 0n) > 0n;
  // Offers pay in a chain's wrapped coin; one chain has none.
  const canOffer = !!offerCurrency(config.data?.chains.find((c) => c.chainId === chainId)?.currencies ?? []);
  const open = (start?: NftSheetTarget['start']) => (isAuthenticated ? setTarget({ ...nft, start }) : openLoginModal());
  const price = (o: MarketOrder, wei = o.price) => (
    <span className="shrink-0 text-[14px] font-semibold tabular-nums text-white">
      <TokenAmount amount={formatPrice(wei, o.currencyDecimals)} currency={o.currencySymbol} />
    </span>
  );

  return (
    <PageSection data-post-nft-offers>
      {detail.isLoading || holding.isLoading || config.isLoading ? (
        <PageRowsLoading rows={2} bare />
      ) : detail.isLoadingError ? (
        <LoadFailed onRetry={detail.refetch} />
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-medium text-white/60">
              {listing ? t('nftMarket.price', { defaultValue: 'Price' }) : t('nftMarket.offers', { defaultValue: 'Offers' })}
            </h2>
            {listing ? price(listing, priceNow(listing)) : null}
          </div>
          {listing && offers.length ? <h2 className="text-sm font-medium text-white/60">{t('nftMarket.offers', { defaultValue: 'Offers' })}</h2> : null}
          {offers.length ? (
            <div className="divide-y divide-white/10">
              {offers.slice(0, 5).map((o) => (
                <button key={o.orderHash} type="button" onClick={() => open()} className="flex min-h-11 w-full items-center justify-between gap-3 text-start">
                  <span className="min-w-0 truncate text-[14px] text-white"><PersonName address={o.maker} person={o.makerProfile} /></span>
                  {price(o)}
                </button>
              ))}
            </div>
          ) : listing ? null : <p className="text-[14px] text-white/70">{t('fractions.noOffersYet')}</p>}
          <div className="flex flex-wrap gap-2">
            {holds ? <>
              <KitButton onClick={() => open(mine ? undefined : 'list')}>
                {mine ? t('nftMarket.yourListings', { defaultValue: 'Your listings' }) : t('nftMarket.listForSale', { defaultValue: 'List for sale' })}
              </KitButton>
              {/* One on sale has to come off sale first. */}
              {mine ? null : (
                <KitButton variant="quiet" onClick={() => setSending(true)}>{t('commandCentre.transfer', 'Transfer')}</KitButton>
              )}
            </> : <>
              {listing ? <KitButton onClick={() => open()}>{t('nftMarket.buy', { defaultValue: 'Buy' })}</KitButton> : null}
              {canOffer ? (
                <KitButton variant={listing ? 'quiet' : 'primary'} onClick={() => open('offer')}>
                  {t('nftMarket.makeOffer', { defaultValue: 'Make an offer' })}
                </KitButton>
              ) : null}
            </>}
          </div>
        </div>
      )}
      <NftSheet target={target} onClose={() => setTarget(null)} />
      <SendFractionsDrawer
        tokenId={tokenId}
        chainId={chainId}
        post={{ title: name ?? undefined, imageUrl: image ?? undefined }}
        open={sending}
        onOpenChange={setSending}
      />
    </PageSection>
  );
}
