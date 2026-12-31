import { PageRowsLoading, PageTilesLoading } from '@/components/app/page-kit/PageRowsLoading';
import { formatCount } from '@/lib/format-count';
import { TokenAmount } from '@/components/app/DhbAmount';
/**
 * NFT Market
 * ==========
 * Buy, sell and make offers on any NFT on BNB or Base: Riftn posts and any
 * other collection in your wallet. Each trade is one Seaport swap, so the NFT
 * and the payment move together and nobody waits on the other side.
 *
 * Built on the page kit like the other marketplaces.
 */
import { useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import Check from '@/components/ui/cut-icons/check';
import Search from '@/components/ui/cut-icons/search';
import { Input } from '@/components/ui/input';
import { ChainChips, ChipRow, MarketChip } from '@/components/app/market/MarketChips';
import { CHAIN_ORDER } from '@/lib/market/chain-dot';
import { chainPicked, newestFirst, onChains } from '@/lib/market/on-chains';
import { SEOHead } from '@/components/SEOHead';
import { KitButton, PageBody, PageEmpty, PageIsland, PageSection, PageTabs } from '@/components/app/page-kit/PageKit';
import { LoadFailed } from '@/components/app/LoadFailed';
import { AuthContext } from '@/contexts/AuthContext';
import { NftArt, NftCard, formatPrice } from '@/components/app/nft-market/NftCard';
import { NftSheet, errorText, type NftSheetTarget } from '@/components/app/nft-market/NftSheet';
import { toast } from 'sonner';
import { SweepReview } from '@/components/app/nft-market/MarketBoard';
import { Discovery } from '@/components/app/nft-market/Discovery';
import { OrderSeller } from '@/components/app/nft-market/OrderSeller';
import { OpenSeaSheet } from '@/components/app/nft-market/OpenSeaSheet';
import { CreateNftPanel, type NftMakeStart } from '@/components/app/nft-market/CreateNftPanel';
import { EarnTab } from '@/components/app/earn/EarnNft';
import { orderByPrice, useMarketBook } from '@/lib/market/useMarketBook';
import { CHAIN_LABEL, EXPLORER, MARKET_CHAINS, OPENSEA_CHAINS, fillListings, walletAddress, fetchBestOffers, fetchCollections, fetchOpenSea, fetchOrders, fetchShowcase, fetchWalletNfts, listingPostTokenId, type MarketCollection, type MarketOrder, type OpenSeaListing, type ShowcaseNft } from '@/lib/market/market';
import { currentPrice } from '@/lib/market/seaport';
import { pollLoaded } from '@/lib/poll-loaded';
import { deviceWidth } from '@/lib/media-url';
import { shortDay } from '@/lib/short-date';
import { shortestSpan } from '@/lib/short-span';
import i18n from 'i18next';
import { formatRelativeTime } from '@/i18n/date-locale';

type Tab = 'rankings' | 'browse' | 'create' | 'earn' | 'sell' | 'mine' | 'activity';
type ActivityKind = 'all' | 'sale' | 'listing' | 'offer';

/** How long ago, short: 5m, 3h, 2d. */
function ago(iso: string | null | undefined): string {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return formatRelativeTime(iso, i18n.language || 'en', 'narrow');
  if (s < 86400 * 30) return shortestSpan(s);
  return shortDay(iso);
}
type Sort = 'new' | 'price_asc' | 'price_desc';

/** The one card that stands for Riftn Posts on every chain. */
const DEHUB_ALL = 'dehub:all';

const JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  name: 'Riftn NFT Market',
  description: 'Buy, sell and make offers on NFTs on BNB Chain and Base. Every trade swaps the NFT and the payment in one step.',
  url: 'https://riftn.com/nfts',
};

const EmbeddedBody = ({ children }: { children: ReactNode }) => <>{children}</>;

function targetOf(o: MarketOrder): NftSheetTarget {
  return { chainId: o.chainId, contract: o.contract, tokenId: o.tokenId, standard: o.standard, name: o.nftName, image: o.nftImage, postTokenId: listingPostTokenId(o), collectionName: o.collectionName };
}

/**
 * `embedded`: rendered as the NFTs tab of the Fractions page. The Fractions
 * page owns the SEO tags and the island; this market's own tabs and filters
 * are portalled into `controlSlot` (the island on computers, the top of the
 * page on phones) and its search into `searchSlot`.
 * Its sub tab rides in `?view=` because `?tab=` is the Fractions page's.
 */
export default function NftMarketPage({ embedded = false, controlSlot = null, searchSlot = null }: { embedded?: boolean; controlSlot?: HTMLElement | null; searchSlot?: HTMLElement | null } = {}) {
  const { t } = useTranslation();
  const auth = useContext(AuthContext);
  const me = String(auth?.walletAddress ?? '').toLowerCase();
  const [params, setParams] = useSearchParams();
  const tabParam = embedded ? 'view' : 'tab';
  const [tab, setTabState] = useState<Tab>(() => {
    const asked = params.get(tabParam);
    // Browse is the first section and the default (Request 01a530f5).
    if (asked === 'rankings') return 'rankings';
    if (asked === 'sales' || asked === 'activity') return 'activity';
    return asked === 'sell' || asked === 'mine' || asked === 'create' || asked === 'earn' ? asked : 'browse';
  });
  const setTab = (next: Tab) => {
    if (next !== tab) exitCart();
    if (next !== 'create') setEarnMake(false);
    setTabState(next);
    if (!embedded) return;
    const p = new URLSearchParams(window.location.search);
    if (next === 'browse') p.delete('view');
    else p.set('view', next);
    setParams(p, { replace: true });
  };
  // "Create NFT" from the + menu opens the maker at once (?make=1|nft|fraction).
  const [makeStart] = useState<NftMakeStart | null>(() => {
    const m = params.get('make');
    return m === 'nft' || m === 'fraction' ? m : m && m !== 'earn' ? 'pick' : null;
  });
  // The earned NFT maker (?make=earn, or the Earn tab's "Make one").
  const [earnMake, setEarnMake] = useState(() => params.get('make') === 'earn');
  useEffect(() => {
    if (!params.has('make')) return;
    const p = new URLSearchParams(window.location.search);
    p.delete('make');
    setParams(p, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Any number of chains; none picked means all of them.
  const [chains, setChains] = useState<number[]>(() => {
    const c = Number(params.get('chain'));
    return (MARKET_CHAINS as readonly number[]).includes(c) ? [c] : [];
  });
  const chainKey = chains.join(',');
  const [sellChain, setSellChain] = useState<number>(56);
  const [sort, setSort] = useState<Sort>('new');
  const [dehubOnly, setDehubOnly] = useState(false);
  const [open, setOpen] = useState<NftSheetTarget | null>(null);
  // Collections first: pick a collection from the trending row to see only its items.
  const [coll, setColl] = useState<MarketCollection | null>(null);
  const [collOffer, setCollOffer] = useState<NftSheetTarget | null>(null);
  // Bundle builder on the Sell tab: pick two to four NFTs, list them together.
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<NftSheetTarget[]>([]);
  const [bundle, setBundle] = useState<NftSheetTarget[] | null>(null);
  const togglePick = (n: NftSheetTarget) =>
    setPicked((list) =>
      list.some((p) => p.contract === n.contract && p.tokenId === n.tokenId)
        ? list.filter((p) => !(p.contract === n.contract && p.tokenId === n.tokenId))
        : list.length >= 4 ? list : [...list, n],
    );

  // A shared NFT link (?chain=56&contract=0x…&token=12) opens its sheet.
  useEffect(() => {
    const contract = params.get('contract');
    const token = params.get('token');
    const c = Number(params.get('chain'));
    if (contract && token && (MARKET_CHAINS as readonly number[]).includes(c)) {
      setOpen({ chainId: c, contract: contract.toLowerCase(), tokenId: token });
    }
    // Read once for the incoming link.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const closeSheet = () => {
    setOpen(null);
    if (params.get('contract')) {
      const next = new URLSearchParams(params);
      next.delete('contract');
      next.delete('token');
      setParams(next, { replace: true });
    }
  };

  const browse = useInfiniteQuery({
    queryKey: ['nft-market', 'browse', chainKey, sort, dehubOnly, coll?.chainId, coll?.contract, me],
    queryFn: async ({ pageParam }) => {
      const pages = await onChains(coll ? [coll.chainId] : chains, (chainId) =>
        fetchOrders({
          kind: 'listing',
          chainId,
          contract: coll?.contract,
          sort,
          dehub: dehubOnly ? 'true' : undefined,
          limit: 24,
          offset: pageParam,
        }));
      return { items: pages.flatMap((p) => p.items), hasMore: pages.some((p) => p.hasMore) };
    },
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.hasMore ? pages.length * 24 : undefined),
    enabled: tab === 'browse',
    staleTime: 20_000,
    refetchInterval: pollLoaded(45_000),
  });

  const collections = useQuery({
    queryKey: ['nft-market', 'collections', chainKey],
    queryFn: async () => ({ items: (await onChains(chains, (chainId) => fetchCollections({ chainId, limit: 12 }))).flatMap((r) => r.items) }),
    enabled: tab === 'browse',
    staleTime: 30_000,
  });

  // Minted Riftn posts, listed or not, so the market never looks empty.
  const showcase = useQuery({
    queryKey: ['nft-market', 'showcase', chainKey],
    queryFn: async () => {
      const parts = await onChains(chains, (chainId) => fetchShowcase({ chainId, limit: 30 }));
      return { items: parts.flatMap((p) => p.items), collections: parts.flatMap((p) => p.collections ?? []) };
    },
    enabled: tab === 'browse',
    staleTime: 60_000,
  });

  // A chain or filter change can hide the picked collection; drop it then.
  useEffect(() => {
    if (coll && !chainPicked(chains, coll.chainId)) setColl(null);
  }, [chains, coll]);

  const wallet = useQuery({
    queryKey: ['nft-market', 'wallet', me, sellChain],
    queryFn: () => fetchWalletNfts(me, sellChain),
    enabled: tab === 'sell' && !!me,
    staleTime: 60_000,
  });

  // Best open offer on each NFT you hold, so a good offer is visible without opening each one.
  const bestOffers = useQuery({
    queryKey: ['nft-market', 'best-offers', sellChain, (wallet.data?.items ?? []).map((n) => `${n.contract}:${n.tokenId}`).join(',')],
    queryFn: () => fetchBestOffers(sellChain, (wallet.data?.items ?? []).map((n) => ({ contract: n.contract, tokenId: n.tokenId }))),
    enabled: tab === 'sell' && !!wallet.data?.items.length,
    staleTime: 30_000,
  });
  const offerOn = useMemo(() => {
    const m = new Map<string, { amount: string; decimals: number; symbol: string }>();
    for (const o of bestOffers.data?.items ?? []) m.set(`${o.contract}:${o.tokenId}`, { amount: o.price, decimals: o.currencyDecimals, symbol: o.currencySymbol });
    return m;
  }, [bestOffers.data]);

  // OpenSea's best listings on their top collections (Base and Ethereum),
  // buyable here, so the market is full from day one.
  const [osOpen, setOsOpen] = useState<OpenSeaListing | null>(null);
  const osChains = OPENSEA_CHAINS.filter((c) => chainPicked(chains, c));
  const openSea = useQuery({
    queryKey: ['nft-market', 'opensea', osChains.join(',')],
    queryFn: async () => {
      // One chain may be missing; none at all is a failure, not an empty shelf.
      const lists = await Promise.allSettled(osChains.map((c) => fetchOpenSea(c)));
      const first = lists[0];
      if (first.status === 'rejected' && lists.every((l) => l.status === 'rejected')) throw first.reason;
      return lists.flatMap((l): OpenSeaListing[] => (l.status === 'fulfilled' ? l.value.items : []));
    },
    enabled: tab === 'browse' && osChains.length > 0,
    staleTime: 5 * 60_000,
  });

  const mine = useQuery({
    queryKey: ['nft-market', 'mine', me],
    queryFn: async () => {
      const [l, o] = await Promise.all([
        fetchOrders({ kind: 'listing', maker: me, limit: 60 }),
        fetchOrders({ kind: 'offer', maker: me, limit: 60 }),
      ]);
      return [...l.items, ...o.items];
    },
    enabled: tab === 'mine' && !!me,
    staleTime: 20_000,
  });

  // Activity: sales, new listings and offers on one tape, newest first.
  const [activityKind, setActivityKind] = useState<ActivityKind>('all');
  const activity = useQuery({
    queryKey: ['nft-market', 'activity', chainKey],
    queryFn: async () => {
      const parts = await onChains(chains, (chainId) => Promise.all([
        fetchOrders({ kind: 'listing', status: 'filled', chainId, limit: 40 }),
        fetchOrders({ kind: 'listing', chainId, sort: 'new', limit: 40 }),
        fetchOrders({ kind: 'offer', chainId, limit: 40 }).catch(() => ({ items: [] as MarketOrder[], hasMore: false })),
      ]));
      const [sold, listed, offered] = [0, 1, 2].map((i) => ({ items: parts.flatMap((p) => p[i].items) }));
      const rows = [
        ...sold.items.map((o) => ({ type: 'sale' as const, at: o.filledAt ?? o.createdAt, o })),
        ...listed.items.map((o) => ({ type: 'listing' as const, at: o.createdAt, o })),
        ...offered.items.map((o) => ({ type: 'offer' as const, at: o.createdAt, o })),
      ];
      return rows.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
    },
    enabled: tab === 'activity',
    staleTime: 30_000,
  });
  const activityRows = useMemo(
    () => (activity.data ?? []).filter((r) => activityKind === 'all' || r.type === activityKind),
    [activity.data, activityKind],
  );

  // Cart: pick several listings and buy them in one transaction. One chain
  // and one currency per cart, because one transaction pays in one coin.
  const qc = useQueryClient();
  const [cartMode, setCartMode] = useState(false);
  const [cart, setCart] = useState<MarketOrder[]>([]);
  const [buying, setBuying] = useState(false);
  const [review, setReview] = useState(false);
  useEffect(() => {
    setCart([]);
    setCartMode(false);
    setReview(false);
  }, [me, chainKey, coll, dehubOnly]);
  const cartFits = (o: MarketOrder) =>
    o.maker.toLowerCase() !== me && (!cart.length || (o.chainId === cart[0].chainId && o.currency === cart[0].currency));
  const toggleCart = (o: MarketOrder) => {
    if (buying || review) return;
    if (cart.some((c) => c.orderHash === o.orderHash)) {
      setCart((list) => list.filter((c) => c.orderHash !== o.orderHash));
      return;
    }
    if (o.maker.toLowerCase() === me) {
      toast(t('nftMarket.cartOwn', { defaultValue: 'That one is yours' }));
      return;
    }
    if (!cartFits(o)) {
      toast(t('nftMarket.cartOneCoin', { defaultValue: 'One chain and one coin per cart. Clear it to switch.' }));
      return;
    }
    if (cart.length >= 20) {
      toast(t('nftMarket.cartFull', { defaultValue: 'Up to 20 at a time' }));
      return;
    }
    setCart((list) => [...list, o]);
  };
  const priceOf = (o: MarketOrder) => (o.endPrice && o.endPrice !== o.price ? currentPrice(o.components) : BigInt(o.price));
  const cartTotal = cart.reduce((sum, o) => sum + priceOf(o), 0n);
  const exitCart = () => {
    setReview(false);
    setCartMode(false);
    setCart([]);
  };
  const buyCart = async () => {
    if (buying || !cart.length) return;
    setReview(false);
    if (!me) {
      auth?.openLoginModal?.();
      return;
    }
    setBuying(true);
    try {
      const buyer = await walletAddress();
      if (buyer.toLowerCase() !== me) throw new Error(t('market.changedWallet', { defaultValue: 'Wallet changed. Review your selection again.' }));
      let confirmed = 0;
      await fillListings(cart, buyer, count => { confirmed = count; });
      if (confirmed === cart.length) {
        toast.success(t('nftMarket.cartBought', { defaultValue: 'Bought {{n}}. They are in your wallet now.', n: confirmed }));
      } else {
        toast(t('market.partial', { defaultValue: '{{n}} of {{total}} purchases confirmed. Check activity for details.', n: confirmed, total: cart.length }));
      }
      exitCart();
      qc.invalidateQueries({ queryKey: ['nft-market'] });
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBuying(false);
    }
  };

  const listings = useMemo(() => {
    const items = browse.data?.pages.flatMap(p => p.items) ?? [];
    return sort === 'new' ? (chains.length > 1 ? newestFirst(items) : items) : orderByPrice(items, sort === 'price_desc');
  }, [browse.data, sort, chains.length]);
  const book = useMarketBook(listings, coll, chains.length === 1 ? chains[0] : 'all', dehubOnly, tab === 'browse', me);

  // Riftn Posts live on every chain as one contract each; show them as one
  // collection, not one card per chain. Other collections keep their own card.
  const dehubTotals = useMemo(() => {
    const per = showcase.data?.collections ?? [];
    const listedDehub = (collections.data?.items ?? []).filter((c) => c.isDehub);
    return {
      minted: per.reduce((s, c) => s + (c.minted ?? 0), 0),
      listed: listedDehub.reduce((s, c) => s + c.listed, 0),
      image: per[0]?.image ?? listedDehub[0]?.image ?? null,
      any: per.length > 0 || listedDehub.length > 0,
    };
  }, [collections.data, showcase.data]);

  const allCollections = useMemo<MarketCollection[]>(() => {
    const others = (collections.data?.items ?? []).filter((c) => !c.isDehub);
    if (!dehubTotals.any) return others;
    const dehub: MarketCollection = {
      chainId: 0,
      contract: DEHUB_ALL,
      name: t('nftMarket.dehubPostsName', { defaultValue: 'Riftn posts' }),
      image: dehubTotals.image,
      isDehub: true,
      listed: dehubTotals.listed,
      floor: null,
      minted: dehubTotals.minted,
    };
    return [dehub, ...others];
  }, [collections.data, dehubTotals, t]);

  const pickCollection = (c: MarketCollection | null) => {
    book.setSearch('');
    book.setSavedOnly(false);
    if (c?.contract === DEHUB_ALL) {
      setColl(null);
      setDehubOnly((v) => !v);
      return;
    }
    setDehubOnly(false);
    setColl(c);
  };
  const pickedCollection = dehubOnly ? allCollections.find(c => c.contract === DEHUB_ALL) ?? null : coll;
  const showcaseItems = useMemo<ShowcaseNft[]>(() => {
    const items = showcase.data?.items ?? [];
    return coll ? items.filter((n) => n.chainId === coll.chainId && n.contract === coll.contract) : items;
  }, [showcase.data, coll]);

  const showcaseTarget = (n: ShowcaseNft): NftSheetTarget => ({
    chainId: n.chainId,
    contract: n.contract,
    tokenId: n.tokenId,
    standard: 'erc1155',
    name: n.name,
    image: n.image,
    collectionName: t('nftMarket.dehubPostsName', { defaultValue: 'Riftn posts' }),
  });
  const titleOf = (name: string | null | undefined, tokenId: string) => name?.trim() || `#${tokenId}`;

  const gridMints = showcaseItems.filter(n => book.matches(n.name, n.contract, '#' + n.tokenId));
  const gridClass = 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4';
  const showExtras = !book.savedOnly && !book.pro && book.section === 'items' && !cartMode && !book.search.trim();
  const offerTarget = coll && !coll.isDehub ? listings.find(o => (o.items?.length ?? 1) === 1) : undefined;

  // Browse: the listing count with the floor, then the cards. Search, sort and
  // chains sit with the tabs above. Prices stay in the coin each NFT is listed
  // in (ETH, BNB, POL).
  const shownListings = useMemo(
    () => listings.filter((o) => book.matches(o.nftName, o.collectionName, o.makerProfile?.username, o.makerProfile?.displayName, '#' + o.tokenId, o.tokenId)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [listings, book.search],
  );
  const floor = useMemo(() => {
    // Mixed coins cannot be compared: use the coin most listings are in.
    const byCoin = new Map<string, MarketOrder[]>();
    for (const o of shownListings) {
      if (!o.price || o.price === '0') continue;
      const key = `${o.chainId}:${o.currencySymbol}`;
      byCoin.set(key, [...(byCoin.get(key) ?? []), o]);
    }
    let best: MarketOrder[] = [];
    for (const list of byCoin.values()) if (list.length > best.length) best = list;
    if (!best.length) return null;
    const cheapest = best.reduce((m, o) => (priceOf(o) < priceOf(m) ? o : m), best[0]);
    return { amount: priceOf(cheapest).toString(), decimals: cheapest.currencyDecimals, symbol: cheapest.currencySymbol };
  }, [shownListings]);
  const creatorOf = (o: MarketOrder) =>
    o.makerProfile?.username ? `@${o.makerProfile.username}` : o.makerProfile?.displayName || o.collectionName || null;
  const searchBox = (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
      <Input
        type="search"
        value={book.search}
        onChange={(e) => book.setSearch(e.target.value)}
        placeholder={t('fractions.searchPlaceholder')}
        className="h-9 border-white/10 bg-white/5 pl-9 text-white placeholder:text-white/30"
      />
    </div>
  );
  const browseTop = floor ? (
    <p data-nft-floor data-on-scene data-scene-pane="note" className="text-xs text-white/40">
      {t('fractions.listingsFloor', { count: shownListings.length })}{' '}
      <span className="text-white/70"><TokenAmount amount={formatPrice(floor.amount, floor.decimals)} currency={floor.symbol} /></span>
    </p>
  ) : null;
  const browseGrid = shownListings.length ? (
    <div data-nft-grid className={gridClass}>
      {shownListings.map((o) => (
        <NftCard
          key={o.orderHash}
          name={titleOf(o.nftName, o.tokenId)}
          collection={creatorOf(o)}
          image={o.nftImage}
          postTokenId={listingPostTokenId(o)}
          chainId={o.chainId}
          price={{ amount: priceOf(o).toString(), decimals: o.currencyDecimals, symbol: o.currencySymbol }}
          onClick={() => setOpen(targetOf(o))}
        />
      ))}
    </div>
  ) : book.search.trim() && !browse.isLoading ? (
    <PageEmpty icon="nfts" title={t('fractions.noSearchMatch')} />
  ) : null;

  const chainChips = <ChainChips chains={CHAIN_ORDER} labels={CHAIN_LABEL} value={chains} onChange={setChains} />;

  const filters =
    tab === 'browse' ? (
      <>
        <div className="flex items-center gap-3">
          <ChipRow>
            {([
              ['new', 'fractions.sortNewest'],
              ['price_asc', 'fractions.sortCheapest'],
              ['price_desc', 'fractions.sortPriciest'],
            ] as const).map(([value, key]) => (
              <MarketChip key={value} on={sort === value} onClick={() => setSort(value)}>{t(key)}</MarketChip>
            ))}
            <MarketChip on={dehubOnly} onClick={() => { setColl(null); setDehubOnly((v) => !v); }}>
              {t('nftMarket.dehubPosts', { defaultValue: 'Riftn posts' })}
            </MarketChip>
          </ChipRow>
          {embedded && searchSlot ? null : <div className="ml-auto hidden w-72 shrink-0 lg:block">{searchBox}</div>}
        </div>
        {chainChips}
      </>
    ) : tab === 'sell' && me ? (
      <PageTabs
        variant="underline"
        size="sm"
        value={String(sellChain)}
        onChange={(v) => setSellChain(Number(v))}
        tabs={MARKET_CHAINS.map((c) => ({ id: String(c), label: CHAIN_LABEL[c] }))}
      />
    ) : tab === 'activity' ? (
      <>
        {chainChips}
        <PageTabs
          variant="underline"
          size="sm"
          value={activityKind}
          onChange={setActivityKind}
          tabs={[
            { id: 'all', label: t('nftMarket.actAll', { defaultValue: 'All' }) },
            { id: 'sale', label: t('nftMarket.actSales', { defaultValue: 'Sales' }) },
            { id: 'listing', label: t('nftMarket.actListings', { defaultValue: 'Listings' }) },
            { id: 'offer', label: t('nftMarket.actOffers', { defaultValue: 'Offers' }) },
          ]}
        />
      </>
    ) : null;

  const signedOut = (
    <PageEmpty
      icon="nfts"
      title={t('nftMarket.signInTitle', { defaultValue: 'Sign in to trade' })}
      action={<KitButton onClick={() => auth?.openLoginModal?.()}>{t('accounts.signIn')}</KitButton>}
    />
  );

  const subTabs = (
    <PageTabs
      variant="underline"
      size="sm"
      value={tab}
      onChange={setTab}
      tabs={[
        { id: 'browse', label: t('nftMarket.tabBrowse', { defaultValue: 'Browse' }) },
        { id: 'create', label: t('nftMarket.tabCreate', { defaultValue: 'Create' }) },
        { id: 'earn', label: t('nftMarket.tabEarn', { defaultValue: 'Earn' }) },
        { id: 'sell', label: t('nftMarket.tabSell', { defaultValue: 'Sell' }) },
        { id: 'mine', label: t('nftMarket.tabMine', { defaultValue: 'My orders' }) },
        { id: 'rankings', label: t('market.rankings', { defaultValue: 'Rankings' }) },
        // NFT trades only; the page's own Activity tab has the whole market.
        { id: 'activity', label: t('fractions.tabActivity', { defaultValue: 'Activity' }) },
      ]}
    />
  );

  const embeddedControls = (
    <>
      {subTabs}
      {filters}
    </>
  );

  // Embedded: the Fractions page already wraps us in its PageBody.
  const Body = embedded ? EmbeddedBody : PageBody;
  return (
    <div className={embedded ? undefined : 'min-h-screen'}>
      {embedded ? (
        <>
          {controlSlot ? createPortal(embeddedControls, controlSlot) : null}
          {searchSlot && tab === 'browse' ? createPortal(searchBox, searchSlot) : null}
        </>
      ) : (
        <>
          <SEOHead
            title={t('nftMarket.seoTitle', { defaultValue: 'NFT Market: buy and sell NFTs on BNB and Base | Riftn' })}
            description={t('nftMarket.seoDescription', {
              defaultValue: 'Buy, sell and make offers on NFTs on BNB Chain and Base. Pay in BNB, ETH or tokens. Every trade swaps the NFT and the payment in one step.',
            })}
            image="https://riftn.com/og/nfts.jpg"
            url="https://riftn.com/nfts"
            jsonLd={JSON_LD}
          />
          <PageIsland icon="nfts" title={t('nftMarket.shortTitle', { defaultValue: 'NFTs' })} tabs={subTabs}>
            {filters}
          </PageIsland>
        </>
      )}

      <Body>
        <div className="flex flex-col gap-3">
          {tab === 'rankings' && <Discovery viewer={me} onBuy={setOsOpen} onNative={r => setOpen({ chainId: r.chainId!, contract: r.contract!, tokenId: r.tokenId!, image: r.image, postTokenId: r.tokenId })} />}
          {tab === 'browse' ? (
            <>
              {browseTop}
              {browse.isLoading && showcase.isLoading ? (
                <div className={gridClass}>
                  {Array.from({ length: 8 }).map((_, i) => <div key={i} className="theme-skeleton aspect-square rounded-xl" />)}
                </div>
              ) : (
                <>
                  {browseGrid}
                  {!book.savedOnly && !book.pro && book.section === 'items' && !cartMode && gridMints.length && (!coll || !listings.length) ? (
                    <section className="flex flex-col gap-2">
                      <div data-page-bento className="flex items-center justify-between gap-2 rounded-xl bg-zinc-900 px-3 py-2">
                        <h2 className="text-lg font-semibold text-white">
                          {coll ? t('nftMarket.openToOffers', { defaultValue: 'Open to offers' }) : t('nftMarket.latestMints', { defaultValue: 'Latest mints' })}
                        </h2>
                        <span className="text-[11.5px] text-zinc-500">{t('nftMarket.tapToOffer', { defaultValue: 'Tap one to make an offer' })}</span>
                      </div>
                      <div data-nft-grid className={gridClass}>
                        {gridMints.map((n) => (
                          <NftCard
                            key={`${n.chainId}:${n.contract}:${n.tokenId}`}
                            compact
                            name={titleOf(n.name, n.tokenId)}
                            image={n.image}
                            chainId={n.chainId}
                            onClick={() => setOpen(showcaseTarget(n))}
                          />
                        ))}
                      </div>
                    </section>
                  ) : null}

                  {showExtras && !coll && !dehubOnly && openSea.data?.length ? (
                    <section data-nft-opensea className="flex flex-col gap-2">
                      <div data-page-bento className="flex items-center justify-between gap-2 rounded-xl bg-zinc-900 px-3 py-2">
                        <h2 className="text-lg font-semibold text-white">{t('nftMarket.fromOpenSea', { defaultValue: 'Top collections on OpenSea' })}</h2>
                        <button type="button" data-kit-chip onClick={() => setTab('rankings')}>{t('market.discovery.allCollections', { defaultValue: 'All collections' })}</button>
                      </div>
                      <div data-nft-grid className={gridClass}>
                        {openSea.data.map((l) => (
                          <NftCard
                            key={l.orderHash}
                            compact
                            name={l.nftName || `${l.collectionName ?? ''} #${l.tokenId}`}
                            collection={l.collectionName}
                            image={l.nftImage}
                            chainId={l.chainId}
                            price={{ amount: l.price, decimals: l.currencyDecimals, symbol: l.currencySymbol }}
                            onClick={() => setOsOpen(l)}
                          />
                        ))}
                      </div>
                    </section>
                  ) : null}

                  {browse.isLoadingError && !listings.length && !showcaseItems.length && !openSea.data?.length ? (
                    <PageSection flush>
                      <LoadFailed onRetry={() => Promise.all([browse.refetch(), showcase.refetch()])} size="section" icon="nfts" />
                    </PageSection>
                  ) : null}

                  {showExtras && !browse.isLoadingError && !listings.length && !showcaseItems.length && !openSea.data?.length ? (
                    <PageEmpty
                      icon="nfts"
                      title={t('nftMarket.emptyTitle', { defaultValue: 'Nothing listed yet' })}
                      action={<KitButton onClick={() => setTab('sell')}>{t('nftMarket.sellOne', { defaultValue: 'Sell an NFT' })}</KitButton>}
                    />
                  ) : null}
                </>
              )}
            </>
          ) : null}

          {tab === 'create' ? <CreateNftPanel onOpen={setOpen} start={makeStart} startEarn={earnMake} onEarnDone={() => { setEarnMake(false); setTab('earn'); }} /> : null}

          {tab === 'earn' ? <EarnTab onMake={() => { setEarnMake(true); setTab('create'); }} /> : null}

          {tab === 'sell' ? (
            !me ? signedOut : (
              <>
                {wallet.isLoading ? (
                  <PageTilesLoading onPage tiles={6} className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4" tile="aspect-[4/5] rounded-xl" />
                ) : wallet.isLoadingError ? (
                  <PageSection flush><LoadFailed onRetry={wallet.refetch} size="section" icon="nfts" /></PageSection>
                ) : wallet.data?.items.length ? (
                  <>
                  <div className="flex flex-wrap items-center gap-2 pb-2.5">
                    {picking ? (
                      <>
                        <KitButton disabled={picked.length < 2} onClick={() => setBundle(picked)}>
                          {t('nftMarket.listPicked', { defaultValue: 'List {{n}} as a bundle', n: picked.length })}
                        </KitButton>
                        <KitButton variant="quiet" onClick={() => { setPicking(false); setPicked([]); }}>
                          {t('nftMarket.cancel', { defaultValue: 'Cancel' })}
                        </KitButton>
                        <span className="text-[12px] text-zinc-500">{t('nftMarket.pickHint', { defaultValue: 'Pick 2 to 4' })}</span>
                      </>
                    ) : (
                      <KitButton variant="quiet" onClick={() => setPicking(true)}>
                        {t('nftMarket.makeBundle', { defaultValue: 'Make a bundle' })}
                      </KitButton>
                    )}
                  </div>
                  <div data-nft-grid className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
                    {wallet.data.items.map((n) => {
                      const target: NftSheetTarget = { chainId: sellChain, contract: n.contract, tokenId: n.tokenId, standard: n.standard, name: n.name, image: n.image, collectionName: n.collectionName };
                      const isPicked = picked.some((p) => p.contract === n.contract && p.tokenId === n.tokenId);
                      return (
                        <NftCard
                          key={`${n.contract}:${n.tokenId}`}
                          name={n.name || `#${n.tokenId}`}
                          collection={n.collectionName}
                          image={n.image}
                          chainId={sellChain}
                          badge={picking ? (isPicked ? <Check size={12} /> : null) : n.standard === 'erc1155' && n.balance !== '1' ? `×${formatCount(Number(n.balance))}` : null}
                          price={picking ? null : offerOn.get(`${n.contract.toLowerCase()}:${n.tokenId}`) ?? null}
                          priceLabel={t('nftMarket.bestOffer', { defaultValue: 'Best offer' })}
                          onClick={() => (picking ? togglePick(target) : setOpen(target))}
                        />
                      );
                    })}
                  </div>
                  </>
                ) : (
                  <PageEmpty
                    icon="nfts"
                    title={t('nftMarket.noNfts', { defaultValue: 'No NFTs on {{chain}}', chain: CHAIN_LABEL[sellChain] })}
                    body={t('nftMarket.noNftsBody', { defaultValue: 'Mint a post as an NFT, or switch chains to see what else you hold.' })}
                  />
                )}
              </>
            )
          ) : null}

          {tab === 'mine' ? (
            !me ? signedOut : mine.isLoading ? (
              <PageSection flush><PageRowsLoading rows={4} bare className="gap-6 px-4 py-4" /></PageSection>
            ) : mine.isLoadingError ? (
              <PageSection flush><LoadFailed onRetry={mine.refetch} size="section" icon="stores" /></PageSection>
            ) : mine.data?.length ? (
              <PageSection flush>
                {mine.data.map((o) => (
                  <button
                    key={o.orderHash}
                    type="button"
                    onClick={() => setOpen(targetOf(o))}
                    className="flex w-full items-center justify-between gap-3 border-b border-white/10 px-4 py-3 text-left last:border-b-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-semibold text-white">{o.nftName || `#${o.tokenId}`}</p>
                      <p className="text-[12px] text-zinc-500">
                        {o.kind === 'listing' ? t('nftMarket.listing', { defaultValue: 'Listing' }) : t('nftMarket.offer', { defaultValue: 'Offer' })} · {CHAIN_LABEL[o.chainId]}
                      </p>
                    </div>
                    <span className="shrink-0 text-[13px] tabular-nums text-white"><TokenAmount amount={formatPrice(o.price, o.currencyDecimals)} currency={o.currencySymbol} /></span>
                  </button>
                ))}
              </PageSection>
            ) : (
              <PageEmpty icon="stores" title={t('nftMarket.noOrders', { defaultValue: 'No open listings or offers' })} />
            )
          ) : null}

          {tab === 'activity' ? (
            activity.isLoading ? (
              <PageSection flush><PageRowsLoading picture="h-11 w-11" className="gap-5 px-3 py-3" /></PageSection>
            ) : activity.isLoadingError ? (
              <PageSection flush><LoadFailed onRetry={activity.refetch} size="section" icon="stats" /></PageSection>
            ) : activityRows.length ? (
              <PageSection flush>
                {activityRows.map(({ type, at, o }) => (
                  <div key={`${type}:${o.orderHash}`} data-nft-activity className="flex items-center gap-3 border-b border-white/10 px-3 py-2.5 last:border-b-0">
                    <button type="button" onClick={() => setOpen(targetOf(o))} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                      <NftArt width={deviceWidth(44)} src={o.nftImage} postTokenId={listingPostTokenId(o)} alt="" className="h-11 w-11 shrink-0 rounded-lg" />
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-semibold text-white">{o.isCollection ? (o.collectionName || t('nftMarket.anyInCollection', { defaultValue: 'Any in collection' })) : titleOf(o.nftName, o.tokenId)}</p>
                        {type === 'sale' ? <OrderSeller address={o.maker} profile={o.makerProfile} /> : null}
                        <p className="truncate text-[12px] text-zinc-400">
                          <span data-nft-activity-kind={type} className="font-semibold text-zinc-200">
                            {type === 'sale'
                              ? t('nftMarket.actSale', { defaultValue: 'Sale' })
                              : type === 'listing'
                                ? t('nftMarket.actListed', { defaultValue: 'Listed' })
                                : o.isCollection
                                  ? t('nftMarket.actCollectionOffer', { defaultValue: 'Collection offer' })
                                  : t('nftMarket.actOffer', { defaultValue: 'Offer' })}
                          </span>
                          {' · '}
                          {CHAIN_LABEL[o.chainId]}
                          {type !== 'sale' && o.makerProfile?.username ? ` · @${o.makerProfile.username}` : ''}
                        </p>
                      </div>
                    </button>
                    <div className="flex shrink-0 flex-col items-end">
                      {type === 'sale' && o.fillTxHash ? (
                        <a href={`${EXPLORER[o.chainId]}/tx/${o.fillTxHash}`} target="_blank" rel="noreferrer" className="text-[13.5px] font-semibold tabular-nums text-white underline-offset-2 hover:underline">
                          <TokenAmount amount={formatPrice(o.price, o.currencyDecimals)} currency={o.currencySymbol} />
                        </a>
                      ) : (
                        <span className="text-[13.5px] font-semibold tabular-nums text-white"><TokenAmount amount={formatPrice(o.price, o.currencyDecimals)} currency={o.currencySymbol} /></span>
                      )}
                      <span className="text-[11px] tabular-nums text-zinc-400">{ago(at)}</span>
                    </div>
                  </div>
                ))}
              </PageSection>
            ) : (
              <PageEmpty icon="stats" title={t('nftMarket.noActivity', { defaultValue: 'Nothing here yet' })} />
            )
          ) : null}
        </div>
      </Body>

      {review && cart.length > 0 && <SweepReview cart={cart} busy={buying} close={() => setReview(false)} buy={buyCart} />}
      {(cartMode || book.pro) && cart.length ? (
        <div data-nft-cart className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4 lg:bottom-6">
          <div data-page-bento className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-zinc-900 px-4 py-3 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.7)]">
            <div className="flex -space-x-2">
              {cart.slice(0, 3).map((o) => (
                <NftArt key={o.orderHash} width={deviceWidth(32)} src={o.nftImage} postTokenId={listingPostTokenId(o)} alt="" className="h-8 w-8 rounded-lg ring-2 ring-zinc-900" />
              ))}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[13.5px] font-bold text-white">{t('nftMarket.cartCount', { defaultValue: '{{n}} in cart', n: cart.length })}</p>
              <p className="truncate text-[12px] tabular-nums text-zinc-400">
                <TokenAmount amount={formatPrice(cartTotal.toString(), cart[0].currencyDecimals)} currency={cart[0].currencySymbol} /> · {CHAIN_LABEL[cart[0].chainId]}
              </p>
            </div>
            <KitButton disabled={buying} onClick={() => setReview(true)}>
              {buying ? <Loader2 className="h-4 w-4 animate-spin" /> : t('market.review', { defaultValue: 'Review sweep' })}
            </KitButton>
          </div>
        </div>
      ) : null}

      <NftSheet target={open} onClose={closeSheet} />
      <NftSheet target={collOffer} collectionOffer onClose={() => setCollOffer(null)} />
      <OpenSeaSheet item={osOpen} onClose={() => setOsOpen(null)} />
      <NftSheet
        target={bundle?.[0] ?? null}
        bundle={bundle}
        onClose={() => {
          setBundle(null);
          setPicking(false);
          setPicked([]);
        }}
      />
    </div>
  );
}
