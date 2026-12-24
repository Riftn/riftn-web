import { useTranslation } from 'react-i18next';
import { useEffect, useRef } from 'react';
import { Star, ChevronLeft, Search, BadgeCheck } from 'lucide-react';
import { NftArt, formatPrice } from './NftCard';
import { FractionSearchResults } from './FractionSearchResults';
import { GlowTabs } from '@/components/app/page-kit/GlowTabs';
import { boards, networks, orders, keyOf, changeText, display, dateText, useDiscovery, type Entry } from '@/lib/market/useDiscovery';
import type { OpenSeaListing } from '@/lib/market/market';

function Tabs({ options, value, select }: { options: string[][]; value: string; select: (value: string) => void }) {
  return <GlowTabs tabs={options.map(([id, label]) => ({ id, label }))} value={value} onChange={select} />;
}
const fields = [['trait', 'Trait type'], ['value', 'Trait value'], ['rarity', 'Max rarity rank']] as const;
const field = 'min-w-0 rounded-xl border border-[color-mix(in_srgb,currentColor_18%,transparent)] bg-transparent px-3 py-2 text-sm text-inherit placeholder:text-current/60';
const line = 'flex items-center gap-1.5 sm:gap-3 min-w-0';
const metric = 'break-words text-right text-xs sm:text-sm tabular-nums font-semibold';
function Chart({ values }: { values: number[] }) {
  const min = Math.min(...values), spread = Math.max(...values) - min;
  const points = values.map((v, i) => (i * 600 / (values.length - 1)) + ',' + (spread ? 76 - (v - min) * 70 / spread : 40)).join(' ');
  return <svg className="w-full h-24 text-blue-500" viewBox="0 0 600 82" preserveAspectRatio="none" role="img" aria-label={'Floor price from ' + display(values[0]) + ' to ' + display(values[values.length - 1])}>
    <polyline fill="none" stroke="currentColor" strokeWidth="2.5" vectorEffect="non-scaling-stroke" points={points} />
  </svg>;
}
export function Discovery({ viewer, onBuy, onNative }: { viewer: string; onBuy: (l: OpenSeaListing) => void; onNative: (r: Entry) => void }) {
  const { t } = useTranslation();
  const localize = (items: string[][]) => items.map(([id, label]) => [id, t(`market.discovery.${id || "networks"}`, { defaultValue: label })]);
  const d = useDiscovery(viewer, true, true);
  const { item, collection, order, mode, feed, details, listing } = d;
  const sentinel = useRef<HTMLDivElement>(null);
  const start = useRef<HTMLElement>(null);
  const allowNext = feed.hasNextPage && !feed.isFetching && !feed.isError && !d.busy && !item && mode !== 'saved';
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !allowNext || !d.rows.length || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { observer.disconnect(); d.more(); }
    }, { rootMargin: '240px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [allowNext, d.rows.length, d.more]);
  const go = (row: Entry) => {
    if (row.mints) return onNative(row);
    d.open(row);
    start.current?.scrollIntoView({ block: 'start' });
  };
  const star = (r: Entry) => <button type="button" aria-label={(d.watching(r) ? t('market.discovery.unwatch', { defaultValue: 'Unwatch' }) + ' ' : t('market.discovery.watch', { defaultValue: 'Watch' }) + ' ') + r.name}
    className="grid h-10 w-8 sm:w-10 shrink-0 place-items-center hover:scale-105" aria-pressed={d.watching(r)} onClick={() => d.toggle(r)}>
    <Star size={17} strokeWidth={1.6} fill={d.watching(r) ? 'currentColor' : 'none'} />
  </button>;
  const meta = details.data?.collection || collection;
  const chart = details.data?.chart;
  const grid = mode === 'items';
  const showPeriod = !!collection || !['new', 'saved', 'search'].includes(mode);
  const showMetrics = !['new', 'saved', 'search', 'creators', 'activity'].includes(mode);
  return <section ref={start} data-page-bento className="flex min-w-0 scroll-mt-28 flex-col gap-3 rounded-2xl p-3 sm:p-5">
    {(item || collection) && <button type="button" className="flex min-h-10 items-center gap-1 self-start text-sm font-semibold" onClick={d.back}><ChevronLeft size={18} />{item && collection ? collection.name : t('market.rankings', { defaultValue: 'Rankings' })}</button>}
    {item ? <div className="grid gap-5 sm:grid-cols-2">
      <NftArt src={item.image} alt={item.name} className="aspect-square w-full rounded-2xl" />
      <div className="flex min-w-0 flex-col items-start gap-3">
        <h2 className="break-words text-xl font-bold">{item.name}</h2>
        <p className="break-all text-xs opacity-80">{item.chain} · {item.contract} · #{item.tokenId}</p>
        {item.rarity != null && <p>{t('market.discovery.rarity', { defaultValue: 'Rarity' })} #{item.rarity}</p>}
        {listing ? <button type="button" data-kit-chip onClick={() => onBuy(listing)}>{t('market.discovery.review', { defaultValue: 'Review purchase' })} · {formatPrice(listing.price, listing.currencyDecimals)} ETH</button>
          : <p className="text-sm" role="status">{d.quote.isFetching ? t('market.discovery.checking', { defaultValue: 'Checking listing…' }) : t('market.discovery.noListing', { defaultValue: 'No supported ETH listing available' })}</p>}
        {d.quote.isError && <button type="button" data-kit-chip onClick={() => d.quote.refetch()}>{t('market.discovery.checkAgain', { defaultValue: 'Check again' })}</button>}
        {!collection && item.slug && <button type="button" data-kit-chip onClick={() => { d.back(); d.open({ slug: item.slug, name: item.slug!, chain: item.chain, image: item.image }); }}>{t('market.discovery.view', { defaultValue: 'View collection' })}</button>}
        <div className="flex flex-wrap gap-2">{item.traits?.map(([name, value], i) => <button type="button" key={i} data-kit-chip disabled={!collection} onClick={() => d.filterBy(name, value)}>{name} · {value}</button>)}</div>
      </div>
    </div> : <>
      {!collection ? <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold">{t('market.discovery.title', { defaultValue: 'Collection rankings' })}</h2>
          <label data-search-surface className={line + ' w-full rounded-xl px-3 sm:w-80'}><Search size={17} className="shrink-0 opacity-70" />
            <input type="search" data-bare-field maxLength={100} className="w-full min-w-0 bg-transparent py-2 text-sm outline-none" placeholder={t('market.discovery.search', { defaultValue: 'Search collections and NFTs' })} aria-label={t('market.discovery.search', { defaultValue: 'Search collections and NFTs' })} value={d.input} onChange={e => d.setInput(e.target.value)} />
          </label>
        </div>
        <Tabs options={localize(boards)} value={mode} select={d.select} />
      </> : meta && <div className={line}>
        <NftArt src={meta.image} alt="" className="h-14 w-14 rounded-xl" />
        <div className="min-w-0 flex-1"><h2 className="truncate text-xl font-bold">{meta.name}</h2><p className="text-xs capitalize">{meta.chain} · OpenSea</p></div>
        {star(meta)}
      </div>}
      <div className="flex flex-wrap justify-between gap-2">
        {!collection && !['creators', 'saved'].includes(mode) && <Tabs options={localize(mode === 'new' ? networks.slice(1) : networks)} value={d.chain} select={d.setChain} />}
        {showPeriod && <Tabs options={d.periods} value={d.period} select={d.setPeriod} />}
      </div>
      {collection && meta && <>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[[t('market.discovery.floorPrice', { defaultValue: 'Floor' }), display(meta.floor, meta.unit)], [t('market.discovery.volumeLabel', { defaultValue: 'Volume' }), display(meta.volume, meta.volumeUnit)], [t('nftMarket.actSales', { defaultValue: 'Sales' }), display(meta.sales)], [t('market.discovery.owners', { defaultValue: 'Owners' }), display(meta.owners)]].map(([k,v]) =>
            <div key={k}><div className="text-xs opacity-75">{k}</div><strong className="tabular-nums">{v}</strong></div>)}
        </div>
        {chart && chart.points.length > 1 ? <div><p className="text-xs">{t('market.discovery.history', { defaultValue: 'Floor history' })} · {chart.unit} · {changeText(chart.change)}</p><Chart values={chart.points} /></div>
          : <p className="text-xs">{details.isLoading ? t('market.discovery.loadingHistory', { defaultValue: 'Loading history…' }) : t('market.discovery.noHistory', { defaultValue: 'No floor history available' })}</p>}
        <Tabs options={localize(orders)} value={order} select={d.setOrder} />
        {grid && <form className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_1fr_auto_auto]" onSubmit={e => { e.preventDefault(); d.apply(); }}>
          {fields.map(([id, label]) => <input key={id} className={field} aria-label={t(`market.discovery.field.${id}`, { defaultValue: label })} placeholder={t(`market.discovery.field.${id}`, { defaultValue: label })} maxLength={id === 'rarity' ? 9 : 100} value={d.draft[id]}
            onChange={e => d.setDraft({ ...d.draft, [id]: e.target.value })} />)}
          <button type="submit" data-kit-chip disabled={!d.canApply}>{t('common.apply', { defaultValue: 'Apply' })}</button><button type="button" data-kit-chip onClick={d.clear}>{t('common.clear', { defaultValue: 'Clear' })}</button>
        </form>}
      </>}
      {mode === 'search' && !d.busy && <FractionSearchResults search={d.search} />}
      {d.saveError && <p role="alert">{t('market.discovery.saveError', { defaultValue: 'Couldn’t save this watchlist on your device.' })}</p>}
      {!grid && <div className="flex items-center gap-1.5 sm:gap-3 text-xs font-semibold opacity-80">
        <span className="min-w-0 flex-1">{d.hint}</span>
        {showMetrics && <><span className="w-[19%] sm:w-24 text-right">{t('market.discovery.floorPrice', { defaultValue: 'Floor' })}</span><span className="w-[19%] sm:w-24 text-right">{d.movers ? t('market.discovery.change', { defaultValue: 'Change' }) : mode === 'sales' ? t('nftMarket.actSales', { defaultValue: 'Sales' }) : t('market.discovery.volumeLabel', { defaultValue: 'Volume' })}</span>
          {!d.movers && <span className="hidden w-20 text-right md:block">{mode === 'sales' ? t('market.discovery.volumeLabel', { defaultValue: 'Volume' }) : t('nftMarket.actSales', { defaultValue: 'Sales' })}</span>}<span className="w-8 sm:w-10" /></>}
      </div>}
      <div className={grid ? 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5' : 'divide-y divide-[color-mix(in_srgb,currentColor_10%,transparent)]'}>
        {d.rows.map((r, i) => grid ? <button type="button" key={keyOf(r)} className="min-w-0 text-left" onClick={() => go(r)}>
          <NftArt src={r.image} alt="" className="aspect-square w-full rounded-xl" />
          <div className="mt-2 truncate text-sm font-semibold">{r.name}</div>
          <div className="text-xs opacity-80">{r.rarity ? t('market.discovery.rarity', { defaultValue: 'Rarity' }) + ' #' + r.rarity : '#' + r.tokenId}</div>
        </button> : <div key={keyOf(r)} className={line}>
          <button type="button" className={line + ' flex-1 py-3 text-left'} onClick={() => go(r)}>
            {mode !== 'activity' && <span className="w-4 sm:w-6 text-xs tabular-nums opacity-75">{i + 1}</span>}
            <NftArt src={r.image} postTokenId={r.mints ? r.tokenId : undefined} alt="" className="h-8 w-8 sm:h-10 sm:w-10 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1"><div className="flex min-w-0 items-center gap-1"><span className="min-w-0 truncate text-sm font-bold">{r.name}</span>{r.verified && <BadgeCheck size={15} className="shrink-0 text-blue-500" />}</div>
              <div className="truncate text-xs capitalize opacity-80">{r.type ? r.type + ' · ' + dateText(r.at) : r.mints ? 'Riftn' : r.chain || r.slug}</div></div>
            {r.mints ? <span className={metric}>{t('market.discovery.minted', { n: r.mints, defaultValue: '{{n}} minted' })}</span> : r.type ? <span className={metric}>{display(r.price, r.unit)}</span> : showMetrics && <>
              <span className={metric + ' w-[19%] sm:w-24'}>{display(r.floor, r.unit)}</span>
              <span className={metric + ' w-[19%] sm:w-24'}>{d.movers ? changeText(r.change) : mode === 'sales' ? display(r.sales) : display(r.volume, r.volumeUnit)}</span>
              {!d.movers && <span className={metric + ' hidden w-20 md:block'}>{mode === 'sales' ? display(r.volume, r.volumeUnit) : display(r.sales)}</span>}
            </>}
          </button>
          {!r.tokenId && star(r)}
        </div>)}
      </div>
      {d.status && <p className="py-4 text-center text-sm" role="status">{d.status}</p>}
      {feed.isError && mode !== 'saved' && <button type="button" data-kit-chip onClick={() => feed.isFetchNextPageError ? feed.fetchNextPage() : feed.refetch()}>{t('market.retry', { defaultValue: 'Retry' })}</button>}
      {feed.hasNextPage && mode !== 'saved' && !d.busy && <div ref={sentinel} className="flex justify-center"><button type="button" data-kit-chip disabled={feed.isFetching} onClick={d.more}>{feed.isFetchingNextPage ? t('market.discovery.loading', { defaultValue: 'Loading…' }) : t('nftMarket.loadMore', { defaultValue: 'Load more' })}</button></div>}
    </>}
  </section>;
}
