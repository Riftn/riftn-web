import { TokenAmount } from '@/components/app/DhbAmount';
import { useTranslation } from 'react-i18next';
import { Check, Heart, Search, X } from 'lucide-react';
import { useState } from 'react';
import { formatUnits } from 'ethers';
import { CHAIN_LABEL, listingPostTokenId, type MarketCollection, type MarketOrder } from '@/lib/market/market-data';
import { assetKey, quote, type MarketBook } from '@/lib/market/useMarketBook';
import { ppvTokenLabel } from '@/lib/token-label';
import { NftArt, formatPrice } from './NftCard';
import { OrderSeller } from './OrderSeller';
import { GlowTabs } from '@/components/app/page-kit/GlowTabs';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { PageRowsLoading, PageTilesLoading } from '@/components/app/page-kit/PageRowsLoading';
import { LoadFailed } from '@/components/app/LoadFailed';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { deviceWidth, isMdUp } from '@/lib/media-url';

const nameOf = (o: MarketOrder) => o.nftName || (o.isCollection ? o.collectionName : null) || '#' + o.tokenId;
const price = (o?: MarketOrder) => o ? formatPrice(quote(o).toString(), o.currencyDecimals) + ' ' + ppvTokenLabel(o.currencySymbol) : '—';

interface Props {
  book: MarketBook;
  collections: MarketCollection[];
  collection: MarketCollection | null;
  onCollection: (item: MarketCollection | null) => void;
  listings: MarketOrder[];
  viewer: string;
  image?: string | null;
  onOpen: (o: MarketOrder) => void;
  onOffer: () => void;
  canOffer: boolean;
  cart: MarketOrder[];
  toggle: (o: MarketOrder) => void;
  cartMode: boolean;
  switchCart: () => void;
  reset: () => void;
  hasMore: boolean;
  listingsLoading: boolean;
}

function Analytics({ book }: { book: MarketBook }) {
  const { t } = useTranslation();
  const { history, levels, top, points, group } = book.stats;
  const peak = Math.max(1, ...levels.map(([, count]) => count));
  return (
    <aside className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,220px),1fr))] gap-3">
      <section data-page-bento className="rounded-2xl bg-zinc-900 p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">{t('market.sales', { defaultValue: 'Sale prices' })}</h3>
          <GlowTabs className="mx-0 -mr-3 w-auto pb-1" tabs={[1, 7, 30].map(n => ({ id: String(n), label: n + 'D' }))} value={String(book.days)} onChange={v => book.setDays(Number(v))} />
        </div>
        {group && <div className="mt-1 truncate text-xs text-zinc-400">{group.isDehub ? book.postsName : group.collectionName || group.contract} · {CHAIN_LABEL[group.chainId]}</div>}
        <p className="mt-2 text-xl font-bold tabular-nums">{price(history[history.length - 1])}</p>
        {history.length > 1 ? (
          <svg viewBox="0 0 300 82" role="img" aria-label={t('market.sales', { defaultValue: 'Sale prices' })} className="mt-2 w-full">
            {[6, 41, 76].map(y => <path key={y} d={'M0 ' + y + 'h300'} stroke="currentColor" opacity=".12" />)}
            <polyline points={points} stroke="#438aff" strokeWidth="2" strokeLinejoin="round" fill="none" />
          </svg>
        ) : <p className="pt-2 text-xs text-zinc-400">{book.sales.isLoading ? <span aria-hidden="true" className="theme-skeleton mt-1 block h-3 w-32 rounded" /> : book.sales.isError ? t('market.noData', { defaultValue: 'Data unavailable' }) : t('market.noHistory', { defaultValue: 'Waiting for more sales' })}</p>}
      </section>
      <section data-page-bento className="rounded-2xl bg-zinc-900 p-4">
        <h3 className="mb-2 text-sm font-semibold">{t('market.depth', { defaultValue: 'Bid depth' })}</h3>
        {top ? levels.map(([amount, count]) => (
          <div key={amount} className="relative flex justify-between gap-2 py-1.5 text-sm tabular-nums">
            <div className="absolute inset-y-0.5 left-0 rounded bg-emerald-500/20" style={{ width: (100 * count / peak) + '%' }} />
            <span className="relative pl-1"><TokenAmount amount={formatPrice(amount, top.currencyDecimals)} currency={top.currencySymbol} /></span>
            <span>{t('market.bidCount', { defaultValue: '{{n}} bids', n: count })}</span>
          </div>
        )) : <p className="text-xs text-zinc-400">{book.bids.isLoading ? <span aria-hidden="true" className="theme-skeleton block h-3 w-28 rounded" /> : book.bids.isError ? t('market.noData', { defaultValue: 'Data unavailable' }) : t('market.noBids', { defaultValue: 'No open bids' })}</p>}
      </section>
    </aside>
  );
}

export function MarketBoard({ book, collection, collections, onCollection, listings, image, viewer, onOpen, onOffer, canOffer, cart, toggle, cartMode, switchCart, reset, hasMore, listingsLoading }: Props) {
  const { t } = useTranslation();
  const { pro, section, stats, rows } = book;
  const { savedOnly, setSavedOnly } = book;
  const storageKey = 'riftn:market:saved:' + (viewer || 'guest');
  const [saved, setSaved] = useState<string[]>(() => {
    try {
      const ids = JSON.parse(localStorage.getItem(storageKey) || '[]');
      return Array.isArray(ids) ? ids : [];
    } catch { return []; }
  });
  const save = (id: string) => {
    const next = saved.includes(id) ? saved.filter(v => v !== id) : [...saved, id];
    setSaved(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Session-only when storage is unavailable. */ }
  };
  const visible = savedOnly ? rows.filter(o => saved.includes(assetKey(o))) : rows;
  const cover = collection?.image || (!collection && collections[0]?.image) || listings[0]?.nftImage || image;
  const coverPost = listings[0] && cover === listings[0].nftImage ? listingPostTokenId(listings[0]) : undefined;
  const title = collection?.name || t('nftMarket.collections', { defaultValue: 'Collections' });
  const loading = section === 'items' ? listingsLoading : book.query?.isLoading;
  const table = pro || section !== 'items';
  const showStats = !!collection?.chainId || pro;
  const header = [
    [t('market.low', { defaultValue: 'Lowest shown' }), price(stats.floor)],
    [t('market.topBid', { defaultValue: 'Top bid' }), price(stats.top)],
    [t('market.listed', { defaultValue: 'Listed' }), String(collection?.listed ?? listings.length) + (!collection && hasMore ? '+' : '')],
  ];
  return (
    <div className="flex min-w-0 flex-col gap-3 text-white">
      <div className={'relative isolate overflow-hidden rounded-2xl bg-zinc-900 ' + (pro ? 'min-h-24' : 'min-h-40 sm:min-h-52')}>
        {cover && <NftArt width={deviceWidth(isMdUp() ? 900 : 390)} src={cover} postTokenId={coverPost} fallback={image} alt="" className="absolute inset-0 -z-20 h-full w-full" />}
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/95 via-black/50 to-black/5" />
        <div className="flex min-h-[inherit] flex-col items-start justify-center gap-2 p-4 sm:p-6" style={{ color: '#fff' }}>
          <h2 className="line-clamp-2 text-2xl font-bold tracking-tight sm:text-3xl">{title}</h2>
          <p className="text-xs font-medium">{collection?.chainId ? CHAIN_LABEL[collection.chainId] : 'Riftn'}</p>
          {canOffer && <button type="button" data-kit-chip data-active="true" className="mt-1" onClick={onOffer}><span>{t('nftMarket.collectionOffer', { defaultValue: 'Offer on any' })}</span></button>}
        </div>
      </div>
      {/* The controls sit on one pane so they read over every theme's backdrop
          (on Jungle they were bare words on the forest). */}
      <section data-page-bento className="flex min-w-0 flex-col gap-3 rounded-2xl p-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {showStats ? <div className="flex min-w-0 flex-1 justify-between gap-3 overflow-x-auto sm:justify-start sm:gap-8">
          {header.map(([label, value]) => <div key={label} className="whitespace-nowrap"><div className="text-xs text-zinc-400">{label}</div><strong className="text-sm tabular-nums sm:text-base">{value}</strong></div>)}
        </div> : null}
        <GlowTabs className="sm:mx-0 sm:w-auto" value={pro ? 'pro' : 'collect'}
          tabs={[{ id: 'collect', label: t('market.collect', { defaultValue: 'Collect' }) }, { id: 'pro', label: t('market.pro', { defaultValue: 'Pro' }) }]}
          onChange={v => { const mode = v === 'pro'; if (pro !== mode) { reset(); book.setSection('items'); book.setPro(mode); } }} />
      </div>
      <GlowTabs value={collection ? collection.chainId + ':' + collection.contract : 'all'}
        onChange={id => onCollection(id === 'all' ? null : collections.find(c => c.chainId + ':' + c.contract === id) ?? null)}
        tabs={[{ id: 'all', label: t('nftMarket.showAll', { defaultValue: 'Show all' }) }, ...collections.map(c => ({
          id: c.chainId + ':' + c.contract,
          label: <><NftArt width={deviceWidth(20)} src={c.image} alt="" className="h-5 w-5 shrink-0 rounded-md" /><span>{c.name || c.contract.slice(0, 8)}{c.chainId ? ' · ' + CHAIN_LABEL[c.chainId] : ''}</span></>,
        }))]} />
      <div className="flex flex-wrap items-center gap-2">
        <label data-search-surface className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-3 py-2">
          <Search size={16} className="shrink-0 opacity-70" /><input type="search" data-bare-field value={book.search} className="min-w-0 flex-1 bg-transparent text-sm outline-none" placeholder={t('market.search', { defaultValue: 'Search loaded items and creators' })} onChange={e => book.setSearch(e.target.value)} />
        </label>
        <button type="button" aria-pressed={savedOnly} aria-label={t('market.watch', { defaultValue: 'Watchlist' })} onClick={() => setSavedOnly(!savedOnly)} className="p-2"><Heart size={18} fill={savedOnly ? 'currentColor' : 'none'} /></button>
        {section === 'items' && !pro && (listings.length > 1 || cartMode) && <button type="button" onClick={switchCart} data-kit-chip><span>{cartMode ? t('nftMarket.cancel', { defaultValue: 'Cancel' }) : t('nftMarket.buySeveral', { defaultValue: 'Buy several' })}</span></button>}
      </div>
      <GlowTabs className="-mb-1.5" value={section} onChange={id => { if (section !== id) { reset(); book.setSection(id); } }}
        tabs={[
          { id: 'items', label: pro ? t('market.listings', { defaultValue: 'Listings' }) : t('market.items', { defaultValue: 'Items' }) },
          { id: 'bids', label: t('market.bids', { defaultValue: 'Bids' }) },
          { id: 'sales', label: t('nftMarket.actSales', { defaultValue: 'Sales' }) },
        ]} />
      </section>
      <div className={pro ? 'flex min-w-0 flex-wrap items-start gap-3' : ''}>
        {pro && <div className="min-w-0 flex-[1_1_220px] sm:order-2"><Analytics book={book} /></div>}
        <div data-page-bento={table ? '' : undefined} className={(pro ? 'min-w-0 flex-[3_1_520px]' : 'min-w-0') + (table ? ' rounded-2xl px-3 py-1' : '')}>
          {loading ? (
            table ? <PageRowsLoading rows={5} picture="h-9 w-9" className="py-3" /> : <PageTilesLoading tile="aspect-[4/5] rounded-2xl" className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 xl:grid-cols-4" />
          ) : book.query?.isError && !visible.length ? <LoadFailed onRetry={book.query.refetch} /> : null}
          {!visible.length && (savedOnly || section !== 'items' || !!book.search || pro) && !loading && !book.query?.isError && <p className="py-4 text-center text-sm text-zinc-400">{t('market.noMatches', { defaultValue: 'No matching orders' })}</p>}
          {table && visible.length > 0 && <div className="flex gap-2 px-1 py-2 text-xs text-zinc-400">
            <span className="flex-1">{t('market.item', { defaultValue: 'Item' })}</span>
            <span className="w-[22%] text-right">{t('market.price', { defaultValue: 'Price' })}</span>
            <span className="w-[22%] text-right">{section === 'items' ? t('market.topBid', { defaultValue: 'Top bid' }) : t('market.network', { defaultValue: 'Network' })}</span>
            {section === 'items' && <span className="hidden w-[16%] text-right xl:block">{t('market.lastSale', { defaultValue: 'Last sale' })}</span>}
          </div>}
          <div data-nft-grid={table ? undefined : ''} className={table ? 'divide-y divide-zinc-500/20' : 'grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 xl:grid-cols-4'}>
            {visible.map(o => {
              const selected = cart.some(c => c.orderHash === o.orderHash);
              const id = assetKey(o);
              const own = viewer === o.maker.toLowerCase();
              const pick = section === 'items' && (pro || cartMode) && !own;
              const badge = (o.items?.length ?? 1) > 1 ? t('nftMarket.bundleBadge', { defaultValue: 'Bundle ×{{n}}', n: o.items!.length }) : o.amount !== '1' ? '×' + o.amount : '';
              const label = o.isCollection ? t('nftMarket.anyInCollection', { defaultValue: 'Any in collection' }) : nameOf(o);
              if (table) return (
                <div key={o.orderHash} className={'flex items-center gap-2 px-1 py-3 ' + (selected ? 'bg-white/[0.06]' : '')}>
                  {pick && <input type="checkbox" aria-label={label} checked={selected} onChange={() => toggle(o)} className="h-4 w-4 shrink-0 accent-blue-600" />}
                  <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left" disabled={o.isCollection} onClick={() => onOpen(o)}>
                    <NftArt width={deviceWidth(36)} src={o.nftImage} postTokenId={listingPostTokenId(o)} alt="" className="h-9 w-9 shrink-0 rounded-lg" />
                    <span className="min-w-0"><span title={label} className="line-clamp-2 break-words text-sm font-semibold">{label}</span>{section === 'sales' ? <OrderSeller address={o.maker} profile={o.makerProfile} /> : <span className="block truncate text-xs text-zinc-400">{badge} {o.collectionName || CHAIN_LABEL[o.chainId]}</span>}</span>
                  </button>
                  <span className="w-[22%] text-right text-xs font-semibold tabular-nums">{section === 'sales' && o.endPrice && o.endPrice !== o.price ? '—' : price(o)}</span>
                  <span className="w-[22%] text-right text-xs tabular-nums">{section === 'items' ? price(stats.best(o)) : CHAIN_LABEL[o.chainId]}</span>
                  {section === 'items' && <span className="hidden w-[16%] text-right text-xs tabular-nums xl:block">{price(stats.last.get(id))}</span>}
                </div>
              );
              return (
                <article key={o.orderHash} data-page-bento className={'relative min-w-0 overflow-hidden rounded-2xl border bg-zinc-900 ' + (selected ? 'border-current' : 'border-zinc-500/20')}>
                  <button type="button" aria-pressed={pick ? selected : undefined} onClick={() => pick ? toggle(o) : onOpen(o)} className="block w-full text-left">
                    <NftArt src={o.nftImage} postTokenId={listingPostTokenId(o)} alt="" className="aspect-square w-full" />
                    <span className="block truncate px-2.5 pt-2 text-sm font-semibold">{nameOf(o)}</span>
                    <span className="block truncate px-2.5 text-xs text-zinc-400">{CHAIN_LABEL[o.chainId]}</span>
                    <span className="flex flex-wrap items-center justify-between gap-1 p-2.5 pt-1 text-sm font-bold tabular-nums">{price(o)}
                      {!cartMode && !own && <span data-kit-chip data-size="sm" data-static>{t('nftMarket.buy', { defaultValue: 'Buy' })}</span>}
                    </span>
                    {badge ? <span data-on-media data-keep-dark className="absolute left-2 top-2 rounded-md px-1.5 py-1 text-[10px] font-semibold" style={{ color: '#fff', background: 'rgba(0,0,0,0.62)' }}>{badge}</span> : null}
                  </button>
                  {cartMode ? selected && <Check className="absolute right-2 top-2 rounded-md bg-white p-0.5 text-black" data-keep-white /> :
                    <button type="button" onClick={() => save(id)} aria-label={t('market.watch', { defaultValue: 'Watchlist' })} aria-pressed={saved.includes(id)} className="absolute right-1 top-1 p-2" style={{ color: '#fff', filter: 'drop-shadow(0 1px 2px #111)' }}><Heart size={19} fill={saved.includes(id) ? 'currentColor' : 'none'} /></button>}
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export function SweepReview({ cart, busy, close, buy }: { cart: MarketOrder[]; busy: boolean; close: () => void; buy: () => void }) {
  const { t } = useTranslation();
  const first = cart[0];
  const amount = (n: bigint) => formatUnits(n, first.currencyDecimals) + ' ' + ppvTokenLabel(first.currencySymbol);
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) close(); }}>
      <DialogContent aria-describedby={undefined} className="gap-0 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 sm:max-w-md sm:pb-4">
      <DialogTitle className="mt-4 pr-8 text-lg font-semibold text-white sm:mt-0">{t('market.review', { defaultValue: 'Review sweep' })}</DialogTitle>
      <div className="my-4 max-h-[45vh] overflow-auto">
        {cart.map(o => <div className="flex justify-between gap-2 py-2 text-sm" key={o.orderHash}><span className="min-w-0 break-words">{nameOf(o)} ×{o.amount}{o.items && o.items.length > 1 && <small className="block">{o.items.map(i => '#' + i.tokenId + ' ×' + i.amount).join(', ')}</small>}</span><span>{amount(BigInt(o.price))}</span></div>)}
      </div>
      <p className="mb-4 text-sm">{CHAIN_LABEL[first.chainId]} · {t('market.max', { defaultValue: 'Maximum before gas' })} {amount(cart.reduce((a, o) => a + BigInt(o.price), 0n))}</p>
      <KitButton disabled={busy} onClick={buy} className="w-full">{t('nftMarket.buyAll', { defaultValue: 'Buy all' })}</KitButton>
      </DialogContent>
    </Dialog>
  );
}
