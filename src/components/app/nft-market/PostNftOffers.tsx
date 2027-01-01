import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { HandCoins, Tag, Users } from 'lucide-react';
import { TokenAmount } from '@/components/app/DhbAmount';
import { PageSection } from '@/components/app/page-kit/PageKit';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { PersonName } from '@/components/app/person/PersonName';
import { LoadFailed } from '@/components/app/LoadFailed';
import { SendFractionsDrawer } from '@/components/app/fractions/SendFractionsDrawer';
import { AppState } from '@/components/app/AppState';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/contexts/AuthContext';
import { fetchMarketConfig, fetchNft, isBuyable, offerCurrency, type MarketOrder } from '@/lib/market/market';
import { formatCount } from '@/lib/format-count';
import { priceNow } from '@/lib/market/seaport';
import { formatPrice } from './NftCard';
import { NftSheet, heldAmount, type NftSheetTarget } from './NftSheet';

interface Props {
  tokenId: string;
  chainId: number;
  contract: string | null;
  name?: string | null;
  image?: string | null;
  /** How many copies there are. */
  supply?: number;
}

const TAB = 'flex-1 rounded-none border-b-2 border-transparent data-[state=active]:border-white data-[state=active]:bg-transparent bg-transparent py-3 px-1 text-xs sm:text-sm text-white/60 data-[state=active]:text-white';

/** Post info of an NFT: its price, the offers on it, and the way to buy, offer or list. */
export function PostNftOffers({ tokenId, chainId, contract, name, image, supply }: Props) {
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

  const listings = detail.data?.listings.filter(isBuyable) ?? [];
  const sales = detail.data?.sales ?? [];
  const offers = detail.data?.offers.filter(isBuyable) ?? [];
  const listing = listings[0];
  const mine = !!me && listings.some((o) => o.maker.toLowerCase() === me);
  const holds = (holding.data?.held ?? 0n) > 0n;
  // Offers pay in a chain's wrapped coin; one chain has none.
  const canOffer = !!offerCurrency(config.data?.chains.find((c) => c.chainId === chainId)?.currencies ?? []);
  const open = (start?: NftSheetTarget['start']) => (isAuthenticated ? setTarget({ ...nft, start }) : openLoginModal());
  const price = (o: MarketOrder, wei = o.price) => (
    <span className="shrink-0 text-[14px] font-semibold tabular-nums text-white">
      <TokenAmount amount={formatPrice(wei, o.currencyDecimals)} currency={o.currencySymbol} />
    </span>
  );
  const row = (o: MarketOrder, address: string, wei?: string | bigint) => (
    <button key={o.orderHash} type="button" onClick={() => open()} className="flex min-h-12 w-full items-center justify-between gap-3 text-start">
      <span className="min-w-0">
        <span className="block truncate text-[14px] text-white"><PersonName address={address} person={address === o.maker ? o.makerProfile : undefined} /></span>
        {Number(o.amount) > 1 ? <span className="block text-xs text-white/60">{t('collect.copiesPill', { copies: formatCount(Number(o.amount)), defaultValue: '{{copies}} copies' })}</span> : null}
      </span>
      {price(o, wei as never)}
    </button>
  );
  const rows = (list: ReactNode[], empty: ReactNode) => (list.length ? <div className="mb-4 divide-y divide-white/10">{list}</div> : empty);
  const none = (title: string) => <AppState icon="nfts" size="drawer" title={title} />;
  const action = (label: string, onClick: () => void, main = true) => (
    <Button
      onClick={onClick}
      variant={main ? undefined : 'ghost'}
      className={main ? 'w-full bg-white/10 hover:bg-white/20 text-white border border-white/20' : 'w-full text-white/60 hover:text-white'}
    >
      {label}
    </Button>
  );
  const sell = holds ? action(mine ? t('nftMarket.yourListings', { defaultValue: 'Your listings' }) : t('nftMarket.listForSale', { defaultValue: 'List for sale' }), () => open(mine ? undefined : 'list')) : null;
  const offer = (main: boolean) => (canOffer && !holds ? action(t('nftMarket.makeOffer', { defaultValue: 'Make an offer' }), () => open('offer'), main) : null);

  return (
    <PageSection flush className="overflow-hidden" data-post-nft-offers>
      {detail.isLoading || holding.isLoading || config.isLoading ? (
        <PageRowsLoading rows={3} bare className="p-4" />
      ) : detail.isLoadingError ? (
        <LoadFailed onRetry={detail.refetch} />
      ) : (
        <Tabs defaultValue="listings" className="w-full">
          <TabsList data-keep-square className="w-full bg-transparent border-b border-white/10 rounded-none h-auto p-0">
            <TabsTrigger value="listings" data-keep-square className={TAB}>
              <Tag className="w-4 h-4 mr-1.5 shrink-0" />
              {t('fractions.forSaleTab')} {listings.length > 0 && `(${listings.length})`}
            </TabsTrigger>
            <TabsTrigger value="offers" data-keep-square className={TAB}>
              <HandCoins className="w-4 h-4 mr-1.5 shrink-0" />
              {t('fractions.offersTab')} {offers.length > 0 && `(${offers.length})`}
            </TabsTrigger>
            <TabsTrigger value="buyers" data-keep-square className={TAB}>
              <Users className="w-4 h-4 mr-1.5 shrink-0" />
              {t('fractions.buyersTab', 'Buyers')} {sales.length > 0 && `(${sales.length})`}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="listings" className="p-4 mt-0">
            {rows(listings.map((o) => row(o, o.maker, priceNow(o))), none(t('fractions.nothingForSaleYet')))}
            <div className="space-y-2">
              {listing && !holds ? action(t('nftMarket.buy', { defaultValue: 'Buy' }), () => open()) : null}
              {sell}
              {/* One on sale has to come off sale first. */}
              {holds && !mine ? action(t('commandCentre.transfer', 'Transfer'), () => setSending(true)) : null}
              {offer(false)}
            </div>
          </TabsContent>
          <TabsContent value="offers" className="p-4 mt-0">
            {rows(offers.map((o) => row(o, o.maker)), none(t('fractions.noOffersYet')))}
            <div className="space-y-2">{offer(true)}{sell}</div>
          </TabsContent>
          <TabsContent value="buyers" className="p-4 mt-0">
            {/* Whoever ended up with it: the taker of a listing, the maker of an offer. */}
            {rows(sales.map((o) => row(o, o.kind === 'listing' ? o.taker || o.maker : o.maker)), none(t('collect.noBuyersYet', { defaultValue: 'No one has bought this yet' })))}
          </TabsContent>
        </Tabs>
      )}
      <NftSheet target={target} onClose={() => setTarget(null)} />
      <SendFractionsDrawer
        tokenId={tokenId}
        chainId={chainId}
        copies={supply ?? 1}
        post={{ title: name ?? undefined, imageUrl: image ?? undefined }}
        open={sending}
        onOpenChange={setSending}
      />
    </PageSection>
  );
}
