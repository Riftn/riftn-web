/**
 * Mine
 * ====
 * The Market's Mine tab: everything of yours on the market in one place,
 * NFTs and fractions side by side. Owned (fractions you hold, and the NFTs in
 * your wallet), Created (what you minted), For sale (your open fraction asks
 * and NFT listings) and On auction (your live auctions).
 *
 * Open trades with a clock on them sit right under the Owned / Created /
 * For sale / On auction buttons on Created, For sale and On auction, so a
 * delivery window cannot run out while you look at another one. On Owned they sit under the wallet and earnings rows, next to the
 * offers you've made, so those two rows always lead the tab.
 */
import { fractionPostNumber } from '@/lib/fraction-post-number';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import ChevronRight from '@/components/ui/cut-icons/next';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { KitButton, PageEmpty, PageTabs } from '@/components/app/page-kit/PageKit';
import { NftCard } from '@/components/app/nft-market/NftCard';
import { AppState } from '@/components/app/AppState';
import { useAuth } from '@/contexts/AuthContext';
import { fetchAuctions, fetchCreations } from '@/lib/api/dehub/collect';
import { fetchOrders, listingPostTokenId } from '@/lib/market/market';
import { useFractionPortfolio, livePositions } from '@/hooks/use-fraction-portfolio';
import { useMyListings, TOTAL_FRACTIONS } from '@/hooks/use-fraction-marketplace';
import { PortfolioTab } from './PortfolioTab';
import { SettlementRail } from './SettlementRail';
import type { NftTarget } from './FractionsOverview';
import { formatCount } from '@/lib/format-count';

export type MinePart = 'owned' | 'created' | 'selling' | 'auctions';
const PARTS: MinePart[] = ['owned', 'created', 'selling', 'auctions'];
export const asMinePart = (v: string | null | undefined): MinePart | null =>
  v && (PARTS as string[]).includes(v) ? (v as MinePart) : null;

const GRID = 'grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4';
const Spinner = () => (
  <div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-zinc-500" /></div>
);

export function MineTab({
  initialPart,
  onOpenNft,
  onOpenWallet,
  onOpenMaker,
}: {
  initialPart?: MinePart | null;
  /** Opens one NFT in the NFT market. */
  onOpenNft: (n: NftTarget) => void;
  /** The NFT market's Sell view: every NFT in your wallet, per chain. */
  onOpenWallet: () => void;
  /** The NFT market's Create view, to finish an unminted creation. */
  onOpenMaker: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { walletAddress, isAuthenticated, openLoginModal } = useAuth();
  const me = String(walletAddress ?? '').toLowerCase();
  const signedIn = isAuthenticated && !!me;
  const [part, setPart] = useState<MinePart>(initialPart ?? 'owned');

  const { data: allPositions = [], isLoading: positionsLoading } = useFractionPortfolio(walletAddress, { enabled: signedIn && part !== 'owned' });
  const { data: fractionListings = [] } = useMyListings(signedIn ? walletAddress : null);
  // Same key as the market's Create tab, so both share one list.
  const creations = useQuery({
    queryKey: ['nft-creations', me],
    queryFn: fetchCreations,
    enabled: signedIn,
    staleTime: 15_000,
  });
  const nftListings = useQuery({
    queryKey: ['nft-market', 'my-listings', me],
    queryFn: () => fetchOrders({ kind: 'listing', maker: me, limit: 60 }),
    enabled: signedIn,
    staleTime: 20_000,
  });
  const auctions = useQuery({
    queryKey: ['nft-market', 'auctions', 'seller', me],
    queryFn: () => fetchAuctions({ seller: me, limit: 40 }),
    enabled: signedIn,
    staleTime: 30_000,
  });

  const activeFractionListings = fractionListings.filter((l) => l.status === 'active');
  const nftOrders = nftListings.data?.items ?? [];
  const liveAuctions = auctions.data?.items ?? [];
  const sellingCount = activeFractionListings.length + nftOrders.length;

  // Created: NFTs made in the market's maker, then posts you minted that are
  // not already in that list.
  const created = useMemo(() => {
    const out: { key: string; tokenId: string; name: string; image: string | null; chainId: number; label: string; open: () => void; dimmed?: boolean }[] = [];
    const seen = new Set<string>();
    for (const c of creations.data?.items ?? []) {
      seen.add(String(c.tokenId));
      out.push({
        key: `c:${c.tokenId}`,
        tokenId: String(c.tokenId),
        name: c.name,
        image: c.image,
        chainId: c.chainId,
        dimmed: c.minting,
        label: c.minted
          ? (c.supply === 1 ? t('collect.oneOfOne', { defaultValue: '1 of 1' }) : t('collect.copiesPill', { copies: formatCount(c.supply), defaultValue: '{{copies}} copies' }))
          : c.minting ? t('nftCreate.minting', { defaultValue: 'Minting…' }) : t('nftCreate.finish', { defaultValue: 'Finish minting' }),
        open: () => {
          if (c.minted && c.contract) onOpenNft({ chainId: c.chainId, contract: c.contract, tokenId: String(c.tokenId) });
          else if (!c.minting) onOpenMaker();
        },
      });
    }
    for (const p of livePositions(allPositions)) {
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
    return out;
  }, [creations.data, allPositions, t, onOpenNft, onOpenMaker, navigate]);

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

  return (
    <div className="space-y-4" data-market-mine={part}>
      <PageTabs
        size="sm"
        value={part}
        onChange={setPart}
        tabs={[
          { id: 'owned', label: t('fractions.mineOwned', { defaultValue: 'Owned' }) },
          { id: 'created', label: t('fractions.mineCreated', { defaultValue: 'Created' }) },
          { id: 'selling', label: t('fractions.forSaleTab', { defaultValue: 'For sale' }), count: sellingCount || undefined },
          { id: 'auctions', label: t('fractions.mineOnAuction', { defaultValue: 'On auction' }), count: liveAuctions.length || undefined },
        ]}
      />
      {part !== 'owned' ? <SettlementRail /> : null}

      {part === 'owned' ? (
        <div className="space-y-4">
          {/* NFTs live in the wallet, one chain at a time: the market's Sell view lists them. */}
          <button
            type="button"
            onClick={onOpenWallet}
            data-market-mine-wallet
            className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-3 text-left motion-safe:transition-transform motion-safe:active:scale-[0.98] [@media(hover:hover)]:hover:border-white/20"
          >
            <ThemedIcon icon="nfts" alt="" className="h-7 w-7 shrink-0 object-contain" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-white">{t('fractions.mineWalletNfts', { defaultValue: 'NFTs in your wallet' })}</span>
              <span className="block truncate text-xs text-white/50">{t('fractions.mineWalletNftsHint', { defaultValue: 'See, list and sell what you hold on each chain' })}</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-white/40" />
          </button>
          <PortfolioTab part="owned" />
        </div>
      ) : null}

      {part === 'created' ? (
        (creations.isLoading || positionsLoading) && !created.length ? <Spinner /> : creations.isError && !created.length ? failed(creations) : created.length ? (
          <div className={GRID} data-market-mine-grid>
            {created.map((c, i) => (
              <NftCard
                key={c.key}
                compact
                index={i}
                name={c.name}
                image={c.image}
                postTokenId={c.tokenId}
                chainId={c.chainId}
                priceLabel={c.label}
                dimmed={c.dimmed}
                onClick={c.open}
              />
            ))}
          </div>
        ) : (
          <PageEmpty
            icon="nfts"
            title={t('fractions.mineNoneCreated', { defaultValue: 'Nothing minted yet' })}
            body={t('fractions.noneHeldHint')}
            action={<KitButton onClick={onOpenMaker}>{t('fractions.create', { defaultValue: 'Create' })}</KitButton>}
          />
        )
      ) : null}

      {part === 'selling' ? (
        nftListings.isLoading && !activeFractionListings.length ? <Spinner /> : nftListings.isError && !sellingCount ? failed(nftListings) : sellingCount ? (
          <div className="space-y-6">
            <PortfolioTab part="listed" />
            {nftOrders.length ? (
              <section className="space-y-3">
                <h2 className="text-sm font-medium text-white/60">{t('fractions.mineNftListings', { defaultValue: 'NFTs listed' })}</h2>
                <div className={GRID} data-market-mine-grid>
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
              </section>
            ) : null}
          </div>
        ) : (
          <PageEmpty
            icon="stores"
            title={t('fractions.mineNoneForSale', { defaultValue: 'Nothing of yours is for sale' })}
            body={t('fractions.mineNoneForSaleHint', { defaultValue: 'List fractions from Owned, or an NFT from your wallet.' })}
          />
        )
      ) : null}

      {part === 'auctions' ? (
        auctions.isLoading ? <Spinner /> : auctions.isError && !liveAuctions.length ? failed(auctions) : liveAuctions.length ? (
          <div className={GRID} data-market-mine-grid>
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
        ) : (
          <PageEmpty
            icon="nfts"
            title={t('fractions.mineNoAuctions', { defaultValue: 'No auctions running' })}
            body={t('fractions.mineNoAuctionsHint', { defaultValue: 'Start one from any NFT you own.' })}
          />
        )
      ) : null}
    </div>
  );
}
