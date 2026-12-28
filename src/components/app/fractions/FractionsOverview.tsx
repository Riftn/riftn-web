/**
 * Fractions overview
 * ==================
 * The main views of /fractions (the Market page): the parts of one Market tab
 * on one page. NFTs & Fractions shows Fractions, NFTs and Drops; Marketplace
 * shows Accounts, Usernames and Stores.
 *
 * Loading, empty and populated rows share a fixed tile height. Username
 * examples wrap below the row when fewer than five handles are listed.
 * "See all" opens the full view of that part.
 */
import { fractionPostNumber } from '@/lib/fraction-post-number';
import { Suspense, useContext, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Activity, AtSign, Gem, Store, Tag, Users } from 'lucide-react';
import Wallet from '@/components/ui/cut-icons/wallet';
import { AuthContext } from '@/contexts/AuthContext';
import { KitButton, PageSection } from '@/components/app/page-kit/PageKit';
import { FractionThumb } from './FractionThumb';
import { BuyFractionDrawer } from './BuyFractionDrawer';
import { WholeSaleDrawer, wholeSalePrice, fmtTokens } from './WholeSaleDrawer';
import { useWholeSales, shortLeft } from '@/hooks/use-whole-sales';
import type { WholeSale } from '@/lib/api/dehub/whole-sales';
import { NftArt, formatPrice } from '@/components/app/nft-market/NftCard';
import { fetchAuctions, fetchCurrentDrop } from '@/lib/api/dehub/collect';
import { fetchOrders, fetchShowcase, listingPostTokenId } from '@/lib/market/market-data';
import { useMarketListings, TOTAL_FRACTIONS, type FractionListing } from '@/hooks/use-fraction-marketplace';
import { useFractionPortfolio, livePositions } from '@/hooks/use-fraction-portfolio';
import { cn } from '@/lib/utils';
import { ppvTokenLabel, tokenLabel } from '@/lib/token-label';
import { useMarketActivity } from '@/hooks/use-market-activity';
import { ActivityRow as ActivityFeedRow, ActivityRowSkeleton } from './ActivityFeed';
import { UsernameExamples } from '@/components/app/usernames/UsernameExamples';
import { useBrowseUsernames } from '@/hooks/use-username-market';
import type { UsernameListing } from '@/lib/api/dehub/username-market';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { useBrowseAccounts } from '@/hooks/use-account-market';
import type { AccountListing } from '@/lib/api/dehub/account-market';
import { buildAvatarUrl, deviceWidth, sizedImage } from '@/lib/media-url';
import { formatCount } from '@/lib/format-count';
import { useBrowseListings } from '@/hooks/use-stores';
import { PersonName } from '@/components/app/person/PersonName';

// The buy sheet carries the payment code; load it on the first tap.
const BuyAccountDrawer = lazyWithRetry(() =>
  import('@/components/app/accounts/BuyAccountDrawer').then((m) => ({ default: m.BuyAccountDrawer })),
);
const BuyUsernameDrawer = lazyWithRetry(() =>
  import('@/components/app/usernames/BuyUsernameDrawer').then((m) => ({ default: m.BuyUsernameDrawer })),
);
const ListingDetailDrawer = lazyWithRetry(() =>
  import('@/components/app/stores/ListingDetailDrawer').then((m) => ({ default: m.ListingDetailDrawer })),
);

export type OverviewSection = 'browse' | 'nfts' | 'drops' | 'accounts' | 'usernames' | 'stores' | 'portfolio' | 'activity';

/** Tiles per row: phones scroll sideways through up to this many. */
const ROW_MAX = 10;
/** Desktop shows one fixed row of this many. */
const ROW_DESKTOP = 5;

export interface NftTarget {
  chainId: number;
  contract: string;
  tokenId: string;
}

const money = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: n >= 100 ? 0 : 2 });

function ago(iso: string, t: TFunction): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return t('fractions.justNow');
  if (mins < 60) return t('fractions.minutesAgo', { count: mins });
  const hours = Math.floor(mins / 60);
  if (hours < 24) return t('fractions.hoursAgo', { count: hours });
  return t('fractions.daysAgo', { count: Math.floor(hours / 24) });
}

// Phones: one sideways row that runs to the section's edges. Desktop: one
// row of five, nothing past it.
const ROW_CLASS = cn(
  '-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-0.5 no-scrollbar scroll-px-4 [overflow-anchor:none]',
  'sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0 sm:pb-0',
  'sm:[&>*:nth-child(n+6)]:hidden',
);
const TILE_CLASS = 'relative block aspect-square w-[136px] shrink-0 snap-start overflow-hidden rounded-xl sm:w-auto';

function Tile({
  art,
  chip,
  title,
  postNumber,
  sub,
  onClick,
  to,
}: {
  art: ReactNode;
  chip?: ReactNode;
  title: string;
  postNumber?: string | null;
  sub?: ReactNode;
  onClick?: () => void;
  to?: string;
}) {
  const inner = (
    <>
      <span className="absolute inset-0 bg-white/5">{art}</span>
      {chip ? (
        <span
          data-on-media
          className="absolute left-2 top-2 max-w-[calc(100%-16px)] truncate rounded px-1.5 py-0.5 text-[10px] font-semibold"
          style={{ background: 'rgba(0,0,0,0.7)', color: 'rgba(255,255,255,0.92)' }}
        >
          {chip}
        </span>
      ) : null}
      {/* Inline colours: this text sits on the art, so light themes must not repaint it. */}
      <span
        data-on-media
        className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-0.5 px-2 pb-2 pt-8 text-left"
        style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.85), rgba(0,0,0,0))', color: '#fff' }}
      >
        <span className="truncate text-[12.5px] font-semibold leading-tight">{title}</span>
        {postNumber && <span className="text-[11.5px] leading-tight" style={{ color: 'rgba(255,255,255,0.72)' }}>{postNumber}</span>}
        {sub ? <span className="flex min-w-0 items-center gap-1 truncate text-[11.5px] leading-tight" style={{ color: 'rgba(255,255,255,0.72)' }}>{sub}</span> : null}
      </span>
    </>
  );
  const className = cn(TILE_CLASS, 'group transition-transform active:scale-[0.97]');
  return to ? (
    <Link to={to} data-overview-tile className={className}>{inner}</Link>
  ) : (
    <button type="button" data-overview-tile onClick={onClick} className={className}>{inner}</button>
  );
}

/** Same footprint as a full row of tiles: the skeleton and the empty state. */
function RowFrame({ loading, empty }: { loading?: boolean; empty?: ReactNode }) {
  return (
    <div className="relative" data-overview-row={loading ? 'loading' : 'empty'}>
      <div className={ROW_CLASS} aria-hidden="true">
        {Array.from({ length: ROW_DESKTOP }, (_, i) => (
          <span key={i} className={cn(TILE_CLASS, 'bg-white/5', loading ? 'animate-pulse' : 'invisible')} />
        ))}
      </div>
      {!loading && empty ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center">{empty}</div>
      ) : null}
    </div>
  );
}

function Empty({ icon, text, action }: { icon: ReactNode; text: string; action?: ReactNode }) {
  return (
    <>
      <span className="text-zinc-500 [&>svg]:h-8 [&>svg]:w-8">{icon}</span>
      <p className="text-[13px] text-zinc-400">{text}</p>
      {action}
    </>
  );
}

function Failed({ onRetry }: { onRetry: () => unknown }) {
  const { t } = useTranslation();
  return (
    <>
      <p className="text-[13px] text-zinc-400">{t('common.failedToLoad')}</p>
      <KitButton variant="quiet" onClick={() => void onRetry()}>{t('common.retry')}</KitButton>
    </>
  );
}

function Section({
  id,
  title,
  onSeeAll,
  children,
}: {
  id: OverviewSection;
  title: string;
  onSeeAll: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <section data-fr-section={id} id={`fractions-${id}`} style={{ scrollMarginTop: 'var(--fr-stick, 120px)' }}>
      <PageSection
        title={title}
        action={
          <button type="button" data-kit-chip data-size="sm" onClick={onSeeAll}>
            <span>{t('fractions.seeAll', { defaultValue: 'See all' })}</span>
          </button>
        }
      >
        {children}
      </PageSection>
    </section>
  );
}

function FractionsRow() {
  const { t } = useTranslation();
  const mine = String(useContext(AuthContext)?.walletAddress ?? '').toLowerCase();
  // Same query as the full Fractions view's default sort, so both share it.
  const { data: listings = [], isLoading, isError, refetch } = useMarketListings('newest', '');
  const [selected, setSelected] = useState<FractionListing | null>(null);
  // Whole posts (all 1,000 fractions, fixed price or auction) lead the row.
  const { data: wholes = [] } = useWholeSales('live');
  const [wholeSel, setWholeSel] = useState<WholeSale | null>(null);
  const rows = listings.slice(0, Math.max(0, ROW_MAX - wholes.length));
  return (
    <>
      <BuyFractionDrawer listing={selected} open={!!selected} onOpenChange={(v) => { if (!v) setSelected(null); }} />
      <WholeSaleDrawer sale={wholeSel} open={!!wholeSel} onOpenChange={(v) => { if (!v) setWholeSel(null); }} />
      {isLoading && !wholes.length ? (
        <RowFrame loading />
      ) : !rows.length && !wholes.length ? (
        <RowFrame empty={isError ? <Failed onRetry={refetch} /> : <Empty icon={<Tag />} text={t('fractions.noneForSale')} />} />
      ) : (
        <div className={ROW_CLASS}>
          {wholes.slice(0, ROW_MAX).map((w) => (
            <Tile
              key={`whole-${w.id}`}
              onClick={() => setWholeSel(w)}
              art={<FractionThumb tokenId={w.tokenId} imageUrl={w.post?.imageUrl} title={w.post?.title} postType={w.post?.postType} />}
              chip={w.seller.toLowerCase() === mine ? t('fractions.yours') : w.mode === 'auction' ? t('wholeSale.chipAuction', 'Auction · whole post') : t('wholeSale.tab', 'Whole post')}
              title={w.post?.title?.trim() || t('fractions.postNumber', { id: w.tokenId })}
              postNumber={fractionPostNumber(w.post?.title, w.tokenId)}
              sub={`${fmtTokens(wholeSalePrice(w))} ${t('wholeSale.tokens', 'tokens')}${w.mode === 'auction' ? ` · ${shortLeft(w.endsAt)}` : ''}`}
            />
          ))}
          {rows.map((l) => {
            const left = l.quantity - l.filled_quantity;
            const free = Number(l.price_per_fraction) === 0;
            return (
              <Tile
                key={l.id}
                onClick={() => setSelected(l)}
                art={<FractionThumb tokenId={String(l.token_id)} imageUrl={l.post_image_url} title={l.post_title} postType={l.post_type} />}
                chip={l.seller_address.toLowerCase() === mine ? t('fractions.yours') : `${left} / ${TOTAL_FRACTIONS}`}
                title={l.post_title?.trim() || t('fractions.postNumber', { id: l.token_id })}
                postNumber={fractionPostNumber(l.post_title, l.token_id)}
                sub={free
                  ? t('fractions.claim')
                  : `${l.price_per_fraction.toLocaleString(undefined, { maximumFractionDigits: 4 })} ${t('fractions.perFractionShort')}`}
              />
            );
          })}
        </div>
      )}
    </>
  );
}

function NftsRow({ onOpenNft }: { onOpenNft: (n: NftTarget) => void }) {
  const { t } = useTranslation();
  const listings = useQuery({
    queryKey: ['nft-market', 'overview-listings'],
    queryFn: () => fetchOrders({ kind: 'listing', sort: 'new', limit: ROW_MAX }),
    staleTime: 20_000,
  });
  // Minted Riftn posts fill the row when little is listed (same query as the market's).
  const showcase = useQuery({
    queryKey: ['nft-market', 'showcase', 'all'],
    queryFn: () => fetchShowcase({ chainId: undefined, limit: 30 }),
    staleTime: 60_000,
  });
  const items = useMemo(() => {
    const out: { key: string; target: NftTarget; name: string; image: string | null; postTokenId?: string; sub: string }[] = [];
    const seen = new Set<string>();
    for (const o of listings.data?.items ?? []) {
      const key = `${o.chainId}:${o.contract}:${o.tokenId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        key,
        target: { chainId: o.chainId, contract: o.contract, tokenId: o.tokenId },
        name: o.nftName?.trim() || `#${o.tokenId}`,
        image: o.nftImage,
        postTokenId: listingPostTokenId(o),
        sub: `${formatPrice(o.price, o.currencyDecimals)} ${ppvTokenLabel(o.currencySymbol)}`,
      });
    }
    for (const n of showcase.data?.items ?? []) {
      if (out.length >= ROW_MAX) break;
      const key = `${n.chainId}:${n.contract}:${n.tokenId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        key,
        target: { chainId: n.chainId, contract: n.contract, tokenId: n.tokenId },
        name: n.name?.trim() || `#${n.tokenId}`,
        image: n.image,
        sub: t('nftMarket.openToOffers', { defaultValue: 'Open to offers' }),
      });
    }
    return out.slice(0, ROW_MAX);
  }, [listings.data, showcase.data, t]);
  // Wait for both, so listings never land in front of mints already on screen.
  if (listings.isLoading || showcase.isLoading) return <RowFrame loading />;
  if (!items.length) return <RowFrame empty={<Empty icon={<Gem />} text={t('nftMarket.emptyTitle', { defaultValue: 'Nothing listed yet' })} />} />;
  return (
    <div className={ROW_CLASS}>
      {items.map((n) => (
        <Tile
          key={n.key}
          onClick={() => onOpenNft(n.target)}
          art={<NftArt src={n.image} postTokenId={n.postTokenId} alt={n.name} className="h-full w-full" />}
          title={n.name}
          sub={n.sub}
        />
      ))}
    </div>
  );
}

function DropsRow({ onOpenNft }: { onOpenNft: (n: NftTarget) => void }) {
  const { t } = useTranslation();
  const drop = useQuery({ queryKey: ['drops', 'current'], queryFn: fetchCurrentDrop, staleTime: 60_000 });
  const auctions = useQuery({ queryKey: ['nft-market', 'auctions', 'live'], queryFn: () => fetchAuctions({ limit: 20 }), staleTime: 30_000 });
  const items = drop.data?.items ?? [];
  const live = auctions.data?.items ?? [];
  if (drop.isLoading || (!items.length && auctions.isLoading)) return <RowFrame loading />;
  if (items.length) {
    return (
      <div className={ROW_CLASS}>
        {items.slice(0, ROW_MAX).map((item) => (
          <Tile
            key={item.tokenId}
            to={`/app/post/${item.tokenId}`}
            art={<FractionThumb tokenId={String(item.tokenId)} imageUrl={item.image} title={item.name} />}
            chip={item.auctionId ? t('collect.auctionChip', { defaultValue: 'Auction' }) : undefined}
            title={item.name}
            sub={item.floor
              ? t('collect.floor', { defaultValue: 'From {{price}}', price: `${formatPrice(item.floor.price, item.floor.currencyDecimals)} ${item.floor.currencySymbol}` })
              : item.creatorProfile?.username ? `@${item.creatorProfile.username}` : undefined}
          />
        ))}
      </div>
    );
  }
  // An empty drop still shows what is being bid on right now.
  if (live.length) {
    return (
      <div className={ROW_CLASS}>
        {live.slice(0, ROW_MAX).map((a) => (
          <Tile
            key={a.id}
            onClick={() => onOpenNft({ chainId: a.chainId, contract: a.contract, tokenId: a.tokenId })}
            art={<NftArt src={a.nftImage} alt={a.nftName || ''} className="h-full w-full" />}
            chip={t('collect.auctionChip', { defaultValue: 'Auction' })}
            title={a.nftName || `#${a.tokenId}`}
            sub={`${formatPrice(a.topBid ?? a.startPrice, a.currencyDecimals)} ${ppvTokenLabel(a.currencySymbol)}`}
          />
        ))}
      </div>
    );
  }
  return <RowFrame empty={<Empty icon={<Gem />} text={t('collect.emptyDrop', { defaultValue: 'Nothing in this drop yet' })} />} />;
}

/**
 * Handle type size on a tile: as big as the whole name fits on one line of a
 * phone tile (about 112px of text), never under 11px.
 */
function handleTilePx(length: number): number {
  return Math.max(11, Math.min(24, Math.floor(180 / (length + 1))));
}

function AccountsRow() {
  const { t } = useTranslation();
  // Same query (and cache) as the full Browse view's first load.
  const { data, isLoading, isError, refetch } = useBrowseAccounts({ search: '', sort: 'newest', minPriceDhb: undefined, maxPriceDhb: undefined });
  const [selected, setSelected] = useState<AccountListing | null>(null);
  const [drawerWanted, setDrawerWanted] = useState(false);
  const rows = (data?.listings ?? []).slice(0, ROW_MAX);
  return (
    <>
      {drawerWanted ? (
        <Suspense fallback={null}>
          <BuyAccountDrawer listing={selected} open={!!selected} onClose={() => setSelected(null)} />
        </Suspense>
      ) : null}
      {isLoading ? (
        <RowFrame loading />
      ) : !rows.length ? (
        <RowFrame empty={isError ? <Failed onRetry={refetch} /> : <Empty icon={<Users />} text={t('accounts.noneForSale')} />} />
      ) : (
        <div className={ROW_CLASS}>
          {rows.map((l) => {
            // The account's face is the art.
            const avatar = l.seller.avatarUrl ? buildAvatarUrl(l.seller.address, l.seller.avatarUrl, deviceWidth(160)) : undefined;
            // No picture: the account's name on a dark plate (the handle is on the strip below).
            const plate = l.seller.displayName?.trim() || l.username;
            return (
              <Tile
                key={l.id}
                onClick={() => { setDrawerWanted(true); setSelected(l); }}
                art={avatar ? (
                  <img src={avatar} alt="" loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <span
                    data-on-media
                    className="flex h-full w-full items-center justify-center px-3 pb-10 text-center"
                    style={{ background: '#141416', color: '#fff' }}
                  >
                    <span className="line-clamp-3 break-words font-bold leading-tight" style={{ fontSize: handleTilePx(plate.length) }}>
                      {l.seller.displayName ? plate : <><span style={{ color: 'rgba(255,255,255,0.45)' }}>@</span>{l.username}</>}
                    </span>
                  </span>
                )}
                chip={t('accounts.followersCount', { value: formatCount(l.seller.followers) })}
                title={`@${l.username}`}
                sub={`${l.priceDhb.toLocaleString()} ${tokenLabel()}`}
              />
            );
          })}
        </div>
      )}
    </>
  );
}

function UsernamesRow() {
  const { t } = useTranslation();
  // Same query (and cache) as the full Browse view's first load.
  const query = useBrowseUsernames({ search: '', sort: 'newest', minPriceUsd: undefined, maxPriceUsd: undefined });
  const { data, isLoading, isError, refetch } = query;
  const [selected, setSelected] = useState<UsernameListing | null>(null);
  const [drawerWanted, setDrawerWanted] = useState(false);
  const rows = (data?.listings ?? []).slice(0, ROW_MAX);
  return (
    <>
      {drawerWanted ? (
        <Suspense fallback={null}>
          <BuyUsernameDrawer listing={selected} open={!!selected} onClose={() => setSelected(null)} />
        </Suspense>
      ) : null}
      {isLoading ? (
        <RowFrame loading />
      ) : !rows.length ? (
        <RowFrame empty={isError ? <Failed onRetry={refetch} /> : <Empty icon={<AtSign />} text={t('usernames.noneForSale')} />} />
      ) : (
        <div className={ROW_CLASS}>
          {rows.map((l) => (
            <Tile
              key={l.id}
              onClick={() => { setDrawerWanted(true); setSelected(l); }}
              art={
                // A handle has no picture: the name itself is the art, on a
                // dark plate so the white type reads in every theme.
                <span
                  data-on-media
                  className="flex h-full w-full items-center justify-center px-3 pb-10 text-center"
                  style={{ background: '#141416', color: '#fff' }}
                >
                  <span className="break-all font-bold leading-tight" style={{ fontSize: handleTilePx(l.username.length) }}>
                    <span style={{ color: 'rgba(255,255,255,0.45)' }}>@</span>
                    {l.username}
                  </span>
                </span>
              }
              title={`$${l.priceUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
              sub={<PersonName address={l.seller.address} person={l.seller} />}
            />
          ))}
        </div>
      )}
      <UsernameExamples query={query} />
    </>
  );
}

interface StoreRowListing {
  id: string;
  title: string;
  price: number | string;
  images?: string[] | null;
  stores?: { name?: string | null } | null;
}

function StoresRow() {
  const { t } = useTranslation();
  // Same query (and cache) as the Stores browse grid's first load.
  const { data, isLoading, isError, refetch } = useBrowseListings('all', 'newest', '');
  const [selected, setSelected] = useState<StoreRowListing | null>(null);
  const [drawerWanted, setDrawerWanted] = useState(false);
  const rows = ((data ?? []) as StoreRowListing[]).slice(0, ROW_MAX);
  const usd = (n: number | string) => `$${Number(n).toLocaleString(undefined, { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
  return (
    <>
      {drawerWanted ? (
        <Suspense fallback={null}>
          <ListingDetailDrawer listing={selected} open={!!selected} onClose={() => setSelected(null)} />
        </Suspense>
      ) : null}
      {isLoading ? (
        <RowFrame loading />
      ) : !rows.length ? (
        <RowFrame empty={isError ? <Failed onRetry={refetch} /> : <Empty icon={<Store />} text={t('fractions.storesNoneForSale', { defaultValue: 'Nothing in the stores yet' })} />} />
      ) : (
        <div className={ROW_CLASS}>
          {rows.map((l) => {
            const image = Array.isArray(l.images) ? l.images[0] : undefined;
            return (
              <Tile
                key={l.id}
                onClick={() => { setDrawerWanted(true); setSelected(l); }}
                art={image ? (
                  <img src={sizedImage(image, 400)} alt="" loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full w-full items-center justify-center pb-10 text-zinc-500 [&>svg]:h-8 [&>svg]:w-8"><Store /></span>
                )}
                title={l.title}
                sub={l.stores?.name ? `${usd(l.price)} · ${l.stores.name}` : usd(l.price)}
              />
            );
          })}
        </div>
      )}
    </>
  );
}

function PortfolioRow() {
  const { t } = useTranslation();
  const auth = useContext(AuthContext);
  const signedIn = !!auth?.isAuthenticated;
  const { data: all = [], isLoading, isError, refetch } = useFractionPortfolio(auth?.walletAddress, { enabled: signedIn });
  const positions = livePositions(all);
  if (!signedIn) {
    return (
      <RowFrame
        empty={
          <Empty
            icon={<Wallet />}
            text={t('fractions.signInToSee')}
            action={
              <button type="button" data-kit-chip data-size="sm" onClick={() => auth?.openLoginModal?.()}>
                <span>{t('fractions.signIn', { defaultValue: 'Sign in' })}</span>
              </button>
            }
          />
        }
      />
    );
  }
  if (isLoading) return <RowFrame loading />;
  if (!positions.length) return <RowFrame empty={isError ? <Failed onRetry={refetch} /> : <Empty icon={<Wallet />} text={t('fractions.noneHeldYet')} />} />;
  return (
    <div className={ROW_CLASS}>
      {positions.slice(0, ROW_MAX).map((p) => (
        <Tile
          key={`${p.chainId}:${p.tokenId}`}
          to={`/app/post/${p.tokenId}/info`}
          art={<FractionThumb tokenId={String(p.tokenId)} imageUrl={p.imageUrl} title={p.title} postType={p.postType} width={300} />}
          chip={p.isCreator ? t('fractions.yours') : `${p.balance} / ${TOTAL_FRACTIONS}`}
          title={p.title?.trim() || t('fractions.postNumber', { id: p.tokenId })}
          postNumber={fractionPostNumber(p.title, p.tokenId)}
          sub={t('fractions.pctOfPost', { pct: p.percentage.toFixed(1) })}
        />
      ))}
    </div>
  );
}

/** Rows the main view shows: three on phones, six (two columns) on desktop. */
const FEED_ROWS = 6;

function ActivityPart({ onOpenNft }: { onOpenNft: (n: NftTarget) => void }) {
  const { t } = useTranslation();
  // Same query (and cache) as the full Activity view.
  const { data, isLoading, isError, refetch } = useMarketActivity();
  const events = data?.pages[0]?.items ?? [];
  // Fixed footprint: three rows on phones, three rows of two on desktop.
  const frame = 'grid grid-cols-1 gap-x-6 sm:grid-cols-2 [&>*:nth-child(n+4)]:hidden sm:[&>*:nth-child(n+4)]:flex';
  if (isLoading || !events.length) {
    return (
      <div className="relative" data-overview-row={isLoading ? 'loading' : 'empty'}>
        <ul className={frame}>
          {Array.from({ length: FEED_ROWS }, (_, i) => (
            <ActivityRowSkeleton key={i} invisible={!isLoading} />
          ))}
        </ul>
        {!isLoading ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center">
            {isError ? <Failed onRetry={refetch} /> : <Empty icon={<Activity />} text={t('fractions.feed.empty', { defaultValue: 'Nothing has happened yet' })} />}
          </div>
        ) : null}
      </div>
    );
  }
  return (
    <ul className={frame} data-overview-row="activity">
      {events.slice(0, FEED_ROWS).map((e) => (
        <ActivityFeedRow key={e.id} event={e} onOpenNft={onOpenNft} />
      ))}
      {Array.from({ length: Math.max(0, FEED_ROWS - events.length) }, (_, i) => (
        <ActivityRowSkeleton key={`pad${i}`} invisible />
      ))}
    </ul>
  );
}

export function FractionsOverview({
  sections,
  titles,
  onSeeAll,
  onOpenNft,
}: {
  sections: OverviewSection[];
  titles: Partial<Record<OverviewSection, string>>;
  onSeeAll: (id: OverviewSection) => void;
  onOpenNft: (n: NftTarget) => void;
}) {
  const body: Record<OverviewSection, ReactNode> = {
    browse: <FractionsRow />,
    nfts: <NftsRow onOpenNft={onOpenNft} />,
    drops: <DropsRow onOpenNft={onOpenNft} />,
    accounts: <AccountsRow />,
    usernames: <UsernamesRow />,
    stores: <StoresRow />,
    portfolio: <PortfolioRow />,
    activity: <ActivityPart onOpenNft={onOpenNft} />,
  };
  return (
    <div className="flex flex-col gap-3" data-fractions-overview>
      {sections.map((id) => (
        <Section key={id} id={id} title={titles[id] ?? ''} onSeeAll={() => onSeeAll(id)}>
          {body[id]}
        </Section>
      ))}
    </div>
  );
}
