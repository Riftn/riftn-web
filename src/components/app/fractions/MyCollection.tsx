/**
 * My collection
 * =============
 * Everything of yours on the market: two big tabs, NFTs and Fractions, each
 * with the same four parts. Owned (what you hold, minus what you hid), Created
 * (what you minted, with the same Hide from list), For sale (your open asks and auctions) and Earnings.
 *
 * Trades with a clock on them sit above every part, so a delivery window
 * cannot run out while you look at another one.
 */
import { fractionPostNumber } from '@/lib/fraction-post-number';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff } from 'lucide-react';
import MoreVertical from '@/components/ui/cut-icons/morevertical';
import { ChipRow, MarketChip } from '@/components/app/market/MarketChips';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { KitButton, PageEmpty, PageRowsLoading, PageSection, PageTabs } from '@/components/app/page-kit/PageKit';
import { PageTilesLoading } from '@/components/app/page-kit/PageRowsLoading';
import { NftCard } from '@/components/app/nft-market/NftCard';
import { AppState } from '@/components/app/AppState';
import { useAuth } from '@/contexts/AuthContext';
import { fetchAuctions, fetchCreations } from '@/lib/api/dehub/collect';
import { listingPostTokenId } from '@/lib/market/market-data';
import { useFractionPortfolio, livePositions } from '@/hooks/use-fraction-portfolio';
import { useCollectedNfts } from '@/hooks/use-collected-nfts';
import { useMyNftListings } from '@/hooks/use-my-nft-listings';
import { useHiddenCards } from '@/hooks/use-hidden-cards';
import { nftAsks } from '@/lib/market/my-asks';
import { cardKey } from '@/lib/hidden-cards';
import { useMyListings, TOTAL_FRACTIONS } from '@/hooks/use-fraction-marketplace';
import { PortfolioTab } from './PortfolioTab';
import { SettlementRail } from './SettlementRail';
import type { NftTarget } from './FractionsOverview';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';

const CollectedNfts = lazy(() => import('@/components/app/wallet/CollectedNfts'));
const FractionEarnings = lazy(() => import('./CollectionEarnings').then((m) => ({ default: m.FractionEarnings })));
const NftEarnings = lazy(() => import('./CollectionEarnings').then((m) => ({ default: m.NftEarnings })));

type Kind = 'nfts' | 'fractions';
type Part = 'owned' | 'created' | 'selling' | 'earnings';
const PARTS: Part[] = ['owned', 'created', 'selling', 'earnings'];

/** What a link asks for. Old links: a part alone was about fractions, except auctions. */
export function collectionView(params: URLSearchParams): { kind: Kind; part: Part } {
  const sub = params.get('sub') ?? '';
  const asked = params.get('kind');
  const kind: Kind = asked === 'nfts' || asked === 'fractions' ? asked
    : params.get('tab') === 'portfolio' || (PARTS as string[]).includes(sub) ? 'fractions' : 'nfts';
  return { kind, part: sub === 'auctions' ? 'selling' : (PARTS as string[]).includes(sub) ? (sub as Part) : 'owned' };
}

const GRID = 'grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4';
const CardsLoading = () => <PageTilesLoading onPage tiles={6} className={GRID} tile="aspect-[4/5] rounded-xl" />;

function KindTab({ kind, label, total, active, onClick }: { kind: Kind; label: string; total: string | null; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      data-collection-kind={kind}
      onClick={onClick}
      className={cn(
        'relative flex h-14 min-w-0 items-center justify-center gap-2.5 rounded-xl border px-3 text-[15px] font-semibold transition-[color,background-color,border-color,transform] active:scale-[0.98]',
        'border-white/10 bg-white/5',
        active ? 'text-white' : 'text-zinc-400 [@media(hover:hover)]:hover:text-white',
      )}
    >
      {/* Its own layer in the label's colour: themes that paint these keys themselves would hide a plain border. */}
      {active ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-px rounded-[inherit]"
          style={{ background: 'color-mix(in srgb, currentColor 11%, transparent)', boxShadow: 'inset 0 0 0 1px color-mix(in srgb, currentColor 45%, transparent)' }}
        />
      ) : null}
      <ThemedIcon icon={kind} alt="" className="h-6 w-6 shrink-0 object-contain" />
      <span className="truncate">{label}</span>
      {total ? <span className="text-[12px] font-medium tabular-nums text-zinc-400">{total}</span> : null}
    </button>
  );
}

export function MyCollection({
  controlSlot,
  onOpenNft,
  onOpenMaker,
}: {
  /** Where the tabs go: the island on computers, the top of the page on phones. */
  controlSlot: HTMLElement | null;
  /** Opens one NFT in the NFT market. */
  onOpenNft: (n: NftTarget) => void;
  /** The market's Create view, to make one or finish an unminted one. */
  onOpenMaker: (kind: Kind) => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { walletAddress, isAuthenticated, openLoginModal } = useAuth();
  const me = String(walletAddress ?? '').toLowerCase();
  const signedIn = isAuthenticated && !!me;
  const [params, setParams] = useSearchParams();
  const [{ kind, part }, setView] = useState(() => collectionView(params));
  const show = (next: { kind?: Kind; part?: Part }) => {
    const view = { kind, part, ...next };
    setView(view);
    const p = new URLSearchParams(window.location.search);
    p.set('tab', 'mine');
    p.set('kind', view.kind);
    if (view.part === 'owned') p.delete('sub');
    else p.set('sub', view.part);
    setParams(p, { replace: true });
  };

  const { data: allPositions = [], isLoading: positionsLoading } = useFractionPortfolio(walletAddress, { enabled: signedIn, includeWallet: signedIn });
  const { data: allListings = [] } = useMyListings(signedIn ? walletAddress : null);
  const collected = useCollectedNfts(walletAddress, signedIn);
  const { hidden, setHidden, saving } = useHiddenCards(signedIn ? walletAddress : null);
  const [createdHidden, setCreatedHidden] = useState(false);
  // Same key as the market's Create tab, so both share one list.
  const creations = useQuery({
    queryKey: ['nft-creations', me],
    queryFn: fetchCreations,
    enabled: signedIn && part === 'created',
    staleTime: 15_000,
  });
  // Owned marks what is for sale, so it reads these too.
  const withAsks = signedIn && kind === 'nfts' && (part === 'selling' || part === 'owned');
  const nftListings = useMyNftListings(me, withAsks);
  // A price can be on any page of them; the For sale part pages by itself.
  const { hasNextPage: moreAsks, isFetching: readingAsks, isFetchNextPageError: asksFailed, fetchNextPage: nextAsks } = nftListings;
  useEffect(() => {
    if (part === 'owned' && moreAsks && !readingAsks && !asksFailed) void nextAsks();
  }, [part, moreAsks, readingAsks, asksFailed, nextAsks]);
  const auctions = useQuery({
    queryKey: ['nft-market', 'auctions', 'seller', me],
    queryFn: () => fetchAuctions({ seller: me, limit: 40 }),
    enabled: withAsks,
    staleTime: 30_000,
  });

  const positions = useMemo(() => livePositions(allPositions), [allPositions]);
  // A post held as fractions is not shown again as an NFT.
  const asFractions = useMemo(() => new Set(allPositions.map((p) => cardKey(p))), [allPositions]);
  const nftTotal = collected.items.filter((n) => !n.riftnPost || !asFractions.has(cardKey(n))).length;
  const fractionTotal = positions.filter((p) => !hidden.has(cardKey(p))).length;
  const listings = allListings.filter((l) => l.status === 'active');
  const nftOrders = nftListings.orders;
  const liveAuctions = auctions.data?.items ?? [];
  const asks = useMemo(() => nftAsks((nftListings.data?.pages ?? []).flatMap((page) => page.items), auctions.data?.items ?? []), [nftListings.data, auctions.data]);

  // Created: what was made in the market's maker, then (fractions) the posts
  // you minted that are not already in that list.
  const created = useMemo(() => {
    const out: { key: string; tokenId: string; name: string; image: string | null; chainId: number; label: string; open: () => void; dimmed?: boolean }[] = [];
    const seen = new Set<string>();
    for (const c of creations.data?.items ?? []) {
      seen.add(String(c.tokenId));
      if ((c.creationKind === 'fraction') !== (kind === 'fractions')) continue;
      out.push({
        key: `c:${c.tokenId}`,
        tokenId: String(c.tokenId),
        name: c.name,
        image: c.image,
        chainId: c.chainId,
        dimmed: c.minting,
        label: c.minted
          ? (kind === 'fractions' ? t('nftCreate.fractionPieces', { pieces: formatCount(TOTAL_FRACTIONS) })
            : c.supply === 1 ? t('collect.oneOfOne', { defaultValue: '1 of 1' }) : t('collect.copiesPill', { copies: formatCount(c.supply), defaultValue: '{{copies}} copies' }))
          : c.minting ? t('nftCreate.minting', { defaultValue: 'Minting…' }) : t('nftCreate.finish', { defaultValue: 'Finish minting' }),
        open: () => {
          if (c.minted && c.contract) onOpenNft({ chainId: c.chainId, contract: c.contract, tokenId: String(c.tokenId) });
          else if (!c.minting) onOpenMaker(kind);
        },
      });
    }
    if (kind === 'fractions') {
      for (const p of positions) {
        if (!p.isCreator || seen.has(String(p.tokenId))) continue;
        seen.add(String(p.tokenId));
        const number = fractionPostNumber(p.title, p.tokenId);
        out.push({
          key: `p:${p.chainId}:${p.tokenId}`,
          tokenId: String(p.tokenId),
          name: p.title?.trim() || t('fractions.postNumber', { id: p.tokenId }),
          image: p.imageUrl,
          chainId: p.chainId,
          label: [number, `${p.balance} / ${TOTAL_FRACTIONS}`].filter(Boolean).join(' · '),
          open: () => navigate(`/app/post/${p.tokenId}/info`),
        });
      }
    }
    return out;
  }, [creations.data, positions, kind, t, onOpenNft, onOpenMaker, navigate]);

  // What you hid from your list is out of sight here too, and waits under Hidden.
  const createdShown = created.filter((c) => hidden.has(cardKey(c)) === createdHidden);

  if (!signedIn) {
    return (
      <PageEmpty
        icon="wallet"
        title={t('fractions.mineSignIn', { defaultValue: 'Sign in to see your NFTs and fractions' })}
        action={<KitButton onClick={() => openLoginModal()}>{t('fractions.signIn', { defaultValue: 'Sign in' })}</KitButton>}
      />
    );
  }

  // A list that could not be read says so, with a way to try again, instead
  // of passing for an empty one.
  const failed = (query: { refetch: () => unknown; isFetching: boolean }) => (
    <div className="rounded-xl border border-white/10 bg-white/5">
      <AppState
        kind="error"
        size="compact"
        title={t('common.failedToLoad')}
        primaryAction={{ label: t('common.retry'), onClick: () => void query.refetch(), loading: query.isFetching }}
      />
    </div>
  );

  const controls = (
    <>
      <div role="tablist" className="grid grid-cols-2 gap-2">
        <KindTab
          kind="nfts"
          label={t('nftMarket.shortTitle', { defaultValue: 'NFTs' })}
          total={collected.isLoading || positionsLoading ? null : `${formatCount(nftTotal)}${collected.hasNextPage ? '+' : ''}`}
          active={kind === 'nfts'}
          onClick={() => show({ kind: 'nfts' })}
        />
        <KindTab
          kind="fractions"
          label={t('fractions.title', { defaultValue: 'Fractions' })}
          total={positionsLoading ? null : formatCount(fractionTotal)}
          active={kind === 'fractions'}
          onClick={() => show({ kind: 'fractions' })}
        />
      </div>
      <PageTabs<Part>
        variant="underline"
        size="sm"
        value={part}
        onChange={(next) => show({ part: next })}
        tabs={[
          { id: 'owned', label: t('fractions.mineOwned', { defaultValue: 'Owned' }) },
          { id: 'created', label: t('fractions.mineCreated', { defaultValue: 'Created' }) },
          { id: 'selling', label: t('fractions.forSaleTab', { defaultValue: 'For sale' }) },
          { id: 'earnings', label: t('fractions.mineEarnings', { defaultValue: 'Earnings' }) },
        ]}
      />
    </>
  );
  const nothingForSale = (
    <PageEmpty
      icon="stores"
      title={t('fractions.mineNoneForSale', { defaultValue: 'Nothing of yours is for sale' })}
      body={kind === 'nfts'
        ? t('fractions.mineNoNftForSaleHint', { defaultValue: 'Open an NFT you own to list it or start an auction.' })
        : t('fractions.mineNoFractionForSaleHint', { defaultValue: 'Press Sell on any fractions you own.' })}
    />
  );

  return (
    <div className="space-y-4" data-my-collection={`${kind}-${part}`}>
      {controlSlot ? createPortal(controls, controlSlot) : null}
      <SettlementRail />

      {part === 'owned' && kind === 'fractions' ? <PortfolioTab part="owned" /> : null}
      {part === 'owned' && kind === 'nfts' ? (
        <Suspense fallback={<CardsLoading />}><CollectedNfts address={me} own manage skip={asFractions} asks={asks} /></Suspense>
      ) : null}
      {part === 'earnings' ? (
        <Suspense fallback={<PageSection><PageRowsLoading rows={5} bare /></PageSection>}>{kind === 'fractions' ? <FractionEarnings /> : <NftEarnings onOpenNft={onOpenNft} />}</Suspense>
      ) : null}

      {part === 'created' ? (
        (creations.isLoading || (kind === 'fractions' && positionsLoading)) && !created.length ? <CardsLoading /> : creations.isError && !created.length ? failed(creations) : created.length ? (
          <div className="space-y-2.5">
            <ChipRow>
              <MarketChip on={!createdHidden} onClick={() => setCreatedHidden(false)}>{t('collected.all', { defaultValue: 'All' })}</MarketChip>
              <MarketChip on={createdHidden} count={created.filter((c) => hidden.has(cardKey(c))).length} onClick={() => setCreatedHidden(true)}>{t('fractions.ownHidden', { defaultValue: 'Hidden' })}</MarketChip>
            </ChipRow>
            {createdShown.length ? (
              <div className={GRID} data-my-collection-grid>
                {createdShown.map((c, i) => (
                  <div className="relative min-w-0" key={c.key}>
                    <NftCard
                      compact
                      menuRoom
                      index={i}
                      name={c.name}
                      image={c.image}
                      postTokenId={c.tokenId}
                      chainId={c.chainId}
                      priceLabel={c.label}
                      dimmed={c.dimmed}
                      onClick={c.open}
                    />
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          data-created-menu
                          data-on-media
                          aria-label={t('fractions.ownMore', { name: c.name, defaultValue: 'More options for {{name}}' })}
                          className="absolute bottom-0 end-0 flex h-11 w-9 items-center justify-center"
                          style={{ color: '#fff' }}
                        >
                          <MoreVertical className="h-4 w-4" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem disabled={saving} onSelect={() => void setHidden(c, !createdHidden)}>
                          {createdHidden ? <Eye className="mr-2 h-4 w-4" /> : <EyeOff className="mr-2 h-4 w-4" />}
                          {createdHidden ? t('fractions.ownShow', { defaultValue: 'Show in list' }) : t('fractions.ownHide', { defaultValue: 'Hide from list' })}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-10 text-center">
                <p className="text-sm text-zinc-300">{createdHidden ? t('fractions.ownNoneHidden', { defaultValue: 'Nothing hidden' }) : t('fractions.ownNoneMatch', { defaultValue: 'None of your fractions here' })}</p>
                {createdHidden ? <p className="mt-1 text-xs text-zinc-400">{t('fractions.ownNoneHiddenHint', { defaultValue: 'Posts you hide from this list wait here. They leave your profile too, and you still own them.' })}</p> : null}
              </div>
            )}
          </div>
        ) : (
          <PageEmpty
            icon={kind}
            title={t('fractions.mineNoneCreated', { defaultValue: 'Nothing minted yet' })}
            action={<KitButton onClick={() => onOpenMaker(kind)}>{t('fractions.create', { defaultValue: 'Create' })}</KitButton>}
          />
        )
      ) : null}

      {part === 'selling' && kind === 'fractions' ? (listings.length ? <PortfolioTab part="listed" /> : nothingForSale) : null}

      {part === 'selling' && kind === 'nfts' ? (
        nftListings.isLoading || auctions.isLoading ? <CardsLoading />
          : nftListings.isError && !nftOrders.length ? failed(nftListings)
          : auctions.isError && !liveAuctions.length ? failed(auctions)
          : nftOrders.length + liveAuctions.length === 0 ? nothingForSale : (
          <div className="space-y-6">
            {liveAuctions.length ? (
              <section className="space-y-3">
                <h2 className="text-sm font-medium text-white/60">{t('fractions.mineOnAuction', { defaultValue: 'On auction' })}</h2>
                <div className={GRID} data-my-collection-grid>
                  {liveAuctions.map((a, i) => (
                    <NftCard
                      key={a.id}
                      compact
                      index={i}
                      name={a.nftName || `#${a.tokenId}`}
                      image={a.nftImage}
                      chainId={a.chainId}
                      price={{ amount: a.topBid ?? a.startPrice, decimals: a.currencyDecimals, symbol: a.currencySymbol }}
                      onClick={() => onOpenNft({ chainId: a.chainId, contract: a.contract, tokenId: a.tokenId })}
                    />
                  ))}
                </div>
              </section>
            ) : null}
            {nftOrders.length ? (
              <section className="space-y-3">
                <h2 className="text-sm font-medium text-white/60">{t('fractions.mineNftListings', { defaultValue: 'NFTs listed' })}</h2>
                <div className={GRID} data-my-collection-grid>
                  {nftOrders.map((o, i) => (
                    <NftCard
                      key={o.orderHash}
                      compact
                      index={i}
                      name={o.nftName || `#${o.tokenId}`}
                      collection={o.collectionName}
                      image={o.nftImage}
                      postTokenId={listingPostTokenId(o)}
                      chainId={o.chainId}
                      price={{ amount: o.price, decimals: o.currencyDecimals, symbol: o.currencySymbol }}
                      onClick={() => onOpenNft({ chainId: o.chainId, contract: o.contract, tokenId: o.tokenId })}
                    />
                  ))}
                </div>
                {nftListings.hasNextPage && (
                  <KitButton variant="quiet" disabled={nftListings.isFetching} onClick={() => void nftListings.fetchNextPage()}>
                    {nftListings.isFetchNextPageError ? t('common.retry') : t('nftMarket.loadMore', { defaultValue: 'Load more' })}
                  </KitButton>
                )}
              </section>
            ) : null}
          </div>
        )
      ) : null}
    </div>
  );
}
