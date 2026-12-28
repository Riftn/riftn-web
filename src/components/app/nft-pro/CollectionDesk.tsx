/**
 * One collection on the trader desk: header numbers, filters, the item grid
 * (tap to pick, the i opens the item), the sweep bar (buy the cheapest N in
 * one go) and the right rail with how thin the floor is and the offer ladder.
 */
import { useContext, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { BadgeCheck, Check, Info, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { AuthContext } from '@/contexts/AuthContext';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { NftArt } from '@/components/app/nft-market/NftCard';
import { CollectionArt } from './CollectionArt';
import { NftSheet, errorText, type NftSheetTarget } from '@/components/app/nft-market/NftSheet';
import { OpenSeaSheet } from '@/components/app/nft-market/OpenSeaSheet';
import { CHAIN_LABEL, walletAddress, type OpenSeaListing } from '@/lib/market/market';
import { formatCount } from '@/lib/format-count';
import {
  RIFTN, buyLots, changeText, depth, moveOf, pickSweep, priceText, useDesk, unitText,
  type Lot, type ProPeriod,
} from '@/lib/market/proMarket';
import { LoadFailed } from '@/components/app/LoadFailed';
import { FadeRow } from '@/components/ui/fade-row';

type Status = 'buy' | 'all';
type Sort = 'price_asc' | 'price_desc' | 'rarity';

export function CollectionDesk({
  slug, name, image, verified, period, viewer, chainId, chains, setChainId,
}: {
  slug: string;
  name: string;
  image: string | null;
  verified?: boolean;
  period: ProPeriod;
  viewer: string;
  /** Riftn Posts only: which chain's book is open. */
  chainId: number;
  chains: number[];
  setChainId: (c: number) => void;
}) {
  const { t } = useTranslation();
  const auth = useContext(AuthContext);
  const qc = useQueryClient();
  const riftn = slug === RIFTN;
  const desk = useDesk(slug, chainId, period, viewer, true);
  const [status, setStatus] = useState<Status>('buy');
  const [sort, setSort] = useState<Sort>('price_asc');
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [buying, setBuying] = useState<string | null>(null);
  const [phonePane, setPhonePane] = useState<'items' | 'offers'>('items');
  const [sheet, setSheet] = useState<NftSheetTarget | null>(null);
  const [osSheet, setOsSheet] = useState<OpenSeaListing | null>(null);

  const shown = useMemo(() => {
    const lo = Number(min) || 0;
    const hi = Number(max) || Infinity;
    const rows = desk.lots.filter((l) => (status === 'all' || l.buy) && (l.price == null ? status === 'all' && !min && !max : l.price >= lo && l.price <= hi));
    const priced = rows.filter((l) => l.price != null);
    const rest = rows.filter((l) => l.price == null);
    if (sort === 'rarity') priced.sort((a, b) => (a.rarity ?? 1e9) - (b.rarity ?? 1e9));
    else priced.sort((a, b) => (sort === 'price_desc' ? b.price! - a.price! : a.price! - b.price!));
    return [...priced, ...rest];
  }, [desk.lots, status, sort, min, max]);

  const buyable = useMemo(() => pickSweep(shown, 1000), [shown]);
  const sweepMax = Math.min(buyable.length, 50);
  const chosen = useMemo(() => picked.map((k) => shown.find((l) => l.key === k)).filter((l): l is Lot => !!l), [picked, shown]);
  const total = chosen.reduce((s, l) => s + (l.price || 0), 0);
  const bands = useMemo(() => depth(desk.lots), [desk.lots]);
  const bandMax = Math.max(1, ...bands.map((b) => b.count));
  const unit = desk.stats?.unit || buyable[0]?.unit || '';

  const toggle = (l: Lot) => {
    if (!l.buy || l.price == null) return;
    if (picked.includes(l.key)) { setPicked(picked.filter((k) => k !== l.key)); return; }
    const first = chosen[0];
    if (first && (first.chainId !== l.chainId || first.unit !== l.unit || first.buy!.kind !== l.buy.kind)) {
      toast(t('nftMarket.cartOneCoin', { defaultValue: 'One chain and one coin per cart. Clear it to switch.' }));
      return;
    }
    setPicked([...picked, l.key]);
  };
  const sweepTo = (n: number) => setPicked(pickSweep(shown, n).map((l) => l.key));
  const info = (l: Lot) => {
    if (l.buy?.kind === 'opensea') setOsSheet(l.buy.listing);
    else setSheet({ chainId: l.chainId, contract: l.contract, tokenId: l.tokenId, name: l.name, image: l.image, postTokenId: l.postTokenId, collectionName: riftn ? null : name });
  };
  const buy = async () => {
    if (buying || !chosen.length) return;
    if (!viewer) { auth?.openLoginModal?.(); return; }
    setBuying(t('nftPro.confirming', { defaultValue: 'Confirm in your wallet' }));
    try {
      const buyer = await walletAddress();
      if (buyer !== viewer) throw new Error(t('market.changedWallet', { defaultValue: 'Wallet changed. Review your selection again.' }));
      const done = await buyLots(chosen, buyer, (d, n) => n > 1 && setBuying(t('nftPro.buyingStep', { defaultValue: 'Buying {{d}} of {{n}}', d: Math.min(d + 1, n), n })));
      if (done === chosen.length) toast.success(t('nftMarket.cartBought', { defaultValue: 'Bought {{n}}. They are in your wallet now.', n: done }));
      else toast(t('market.partial', { defaultValue: '{{n}} of {{total}} purchases confirmed. Check activity for details.', n: done, total: chosen.length }));
      setPicked([]);
      qc.invalidateQueries({ queryKey: ['nft-pro'] });
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBuying(null);
    }
  };

  const s = desk.stats;
  const stat = (label: string, value: string, cls = '') => (
    <div className="min-w-0">
      <div className="nft-pro-muted2 text-[11px] font-semibold">{label}</div>
      <div className={`mt-0.5 truncate text-[14px] font-extrabold tabular-nums ${cls}`}>{value}</div>
    </div>
  );
  const listedCount = desk.lots.filter((l) => l.buy).length;

  const rail = (
    <div className="space-y-4 p-3">
      <section>
        <h3 className="text-[12.5px] font-extrabold">{t('nftPro.forSaleByPrice', { defaultValue: 'For sale by price' })}</h3>
        <div className="mt-2 space-y-1">
          {bands.length ? bands.map((b) => (
            <div key={b.from} className="flex items-center gap-2 text-[11.5px] font-semibold tabular-nums">
              <span className="nft-pro-muted w-14 shrink-0 text-right">{priceText(b.from)}</span>
              <span className="nft-pro-bar h-3 flex-1 rounded-[3px]"><span style={{ width: `${(b.count / bandMax) * 100}%` }} /></span>
              <span className="w-7 shrink-0 text-right">{formatCount(b.count)}</span>
            </div>
          )) : <p className="nft-pro-muted text-[12px]">{t('nftPro.noneListed', { defaultValue: 'Nothing for sale right now.' })}</p>}
        </div>
      </section>
      <section>
        <div className="flex items-baseline justify-between">
          <h3 className="text-[12.5px] font-extrabold">{t('nftPro.offers', { defaultValue: 'Offers' })}</h3>
          {desk.book?.count ? <span className="nft-pro-muted2 text-[11px] font-semibold">{t('nftPro.offerCount', { defaultValue: '{{n}} open', n: formatCount(desk.book.count) })}</span> : null}
        </div>
        <div className="nft-pro-muted2 mt-2 grid grid-cols-[1fr_auto_auto] gap-x-3 text-xs font-bold">
          <span>{t('nftPro.price', { defaultValue: 'Price' })}</span>
          <span className="text-right">{t('nftPro.size', { defaultValue: 'Size' })}</span>
          <span className="text-right">{t('nftPro.bidders', { defaultValue: 'Bidders' })}</span>
        </div>
        <div className="mt-1 space-y-0.5">
          {desk.book?.levels.length ? desk.book.levels.map((l) => (
            <div key={l.price} className="grid grid-cols-[1fr_auto_auto] gap-x-3 text-[12px] font-semibold tabular-nums">
              <span className="nft-pro-up">{priceText(l.price)} <span className="nft-pro-muted2">{unitText(desk.book!.unit)}</span></span>
              <span className="text-right">{formatCount(l.quantity)}</span>
              <span className="nft-pro-muted text-right">{formatCount(l.makers)}</span>
            </div>
          )) : <p className="nft-pro-muted text-[12px]">{t('nftPro.noOffers', { defaultValue: 'No offers yet.' })}</p>}
        </div>
      </section>
    </div>
  );

  return (
    <div className="space-y-3 pb-28">
      <section data-page-bento className="nft-pro-pane rounded-2xl bg-zinc-900 p-3">
        <div className="flex items-center gap-3">
          <CollectionArt image={image} riftn={riftn} className="h-12 w-12 shrink-0 overflow-hidden rounded-[20%]" />
          <div className="min-w-0">
            <h2 className="flex items-center gap-1.5 text-[17px] font-extrabold">
              <span className="truncate">{name}</span>
              {verified ? <BadgeCheck className="nft-pro-ink h-4 w-4 shrink-0" /> : null}
            </h2>
            {riftn && chains.length > 1 ? (
              <div className="mt-1.5 flex gap-1.5">
                {chains.map((c) => (
                  <button key={c} type="button" data-kit-chip data-size="sm" data-active={c === chainId ? 'true' : undefined} onClick={() => { setChainId(c); setPicked([]); }}>
                    {CHAIN_LABEL[c] ?? c}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
        <div className={`mt-3 grid grid-cols-3 gap-x-4 gap-y-2 ${riftn ? '' : 'sm:grid-cols-6'}`}>
          {stat(t('nftPro.colFloor', { defaultValue: 'Floor' }), desk.loading && s?.floor == null ? '\u00a0' : `${priceText(s?.floor)} ${s?.unit ?? ''}`)}
          {/* Our own posts have no day change, volume or owner count to show. */}
          {riftn ? null : stat(period === '24h' ? '1D' : period.toUpperCase(), changeText(s?.change), `nft-pro-${moveOf(s?.change)}`)}
          {stat(t('nftPro.colTopOffer', { defaultValue: 'Top offer' }), desk.book?.top != null ? `${priceText(desk.book.top)} ${unitText(desk.book.unit)}` : '—')}
          {riftn ? null : stat(t('nftPro.volume', { defaultValue: 'Volume' }), s?.volume != null ? `${priceText(s.volume)} ${s.volumeUnit}` : '—')}
          {riftn ? null : stat(t('nftPro.colOwners', { defaultValue: 'Owners' }), s?.owners != null ? formatCount(s.owners) : '—')}
          {stat(t('nftPro.listed', { defaultValue: 'For sale' }), desk.loading ? '\u00a0' : formatCount(listedCount))}
        </div>
      </section>

      {/* Phones: items or offers. */}
      <div className="flex gap-1.5 lg:hidden">
        {(['items', 'offers'] as const).map((p) => (
          <button key={p} type="button" data-kit-chip data-size="sm" data-active={phonePane === p ? 'true' : undefined} onClick={() => setPhonePane(p)}>
            {p === 'items' ? t('nftPro.items', { defaultValue: 'Items' }) : t('nftPro.offersAndDepth', { defaultValue: 'Offers and depth' })}
          </button>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-[188px_minmax(0,1fr)_280px]">
        <aside data-page-bento className="nft-pro-pane hidden self-start rounded-2xl bg-zinc-900 p-3 lg:block">
          <Filters status={status} setStatus={setStatus} sort={sort} setSort={setSort} min={min} setMin={setMin} max={max} setMax={setMax} unit={unit} riftn={riftn} />
        </aside>

        <section data-page-bento className={`nft-pro-pane min-w-0 rounded-2xl bg-zinc-900 p-3 ${phonePane === 'offers' ? 'hidden lg:block' : ''}`}>
          <div className="mb-3 lg:hidden">
            <Filters compact status={status} setStatus={setStatus} sort={sort} setSort={setSort} min={min} setMin={setMin} max={max} setMax={setMax} unit={unit} riftn={riftn} />
          </div>
          {desk.loading ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-7" aria-hidden>
              {Array.from({ length: 14 }, (_, i) => <div key={i} className="nft-pro-skel aspect-[4/5] rounded-[10px]" />)}
            </div>
          ) : shown.length ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-7">
              {shown.map((l) => {
                const on = picked.includes(l.key);
                return (
                  <div key={l.key} data-picked={on ? 'true' : undefined} className="nft-pro-tile group relative overflow-hidden rounded-[10px]">
                    <button type="button" onClick={() => (l.buy ? toggle(l) : info(l))} className="block w-full text-left">
                      <NftArt src={l.image} postTokenId={l.postTokenId} alt="" className="aspect-square w-full" />
                      <span className="block px-2 pb-2 pt-1.5">
                        <span className="block truncate text-[11.5px] font-bold">{l.name}</span>
                        <span className="mt-0.5 flex items-baseline justify-between gap-1">
                          <span className="truncate text-[12.5px] font-extrabold tabular-nums">{l.price != null ? `${priceText(l.price)} ${l.unit}` : <span className="nft-pro-muted2">{t('nftPro.notListed', { defaultValue: 'Not listed' })}</span>}</span>
                          {l.rarity != null ? <span className="nft-pro-muted2 shrink-0 text-[10.5px] font-semibold tabular-nums">#{formatCount(l.rarity)}</span> : null}
                        </span>
                      </span>
                    </button>
                    {on ? <span className="nft-pro-check absolute left-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span> : null}
                    <button type="button" aria-label={t('nftPro.details', { defaultValue: 'Details' })} onClick={() => info(l)}
                      className="nft-pro-info absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-lg" data-on-media>
                      <Info className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : desk.error ? (
            <LoadFailed icon="nftmarket" onRetry={desk.refetch} size="section" />
          ) : (
            <p className="nft-pro-muted py-12 text-center text-[13px]">
              {t('nftPro.noneListed', { defaultValue: 'Nothing for sale right now.' })}
            </p>
          )}
        </section>

        <aside data-page-bento className={`nft-pro-pane min-w-0 self-start rounded-2xl bg-zinc-900 ${phonePane === 'items' ? 'hidden lg:block' : ''}`}>
          {rail}
        </aside>
      </div>

      {sweepMax > 0 ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex justify-center px-3 lg:bottom-6">
          <div data-glass-menu className="nft-pro-sweep pointer-events-auto flex w-full max-w-2xl items-center gap-3 rounded-2xl px-3 py-2.5">
            <div className="hidden shrink-0 sm:block">
              <div className="text-[12.5px] font-extrabold">{t('nftPro.sweep', { defaultValue: 'Sweep' })}</div>
              <div className="nft-pro-muted2 text-[11px] font-semibold">{t('nftPro.sweepHint', { defaultValue: 'Cheapest first' })}</div>
            </div>
            <input type="range" min={0} max={sweepMax} value={Math.min(chosen.length, sweepMax)} onChange={(e) => sweepTo(Number(e.target.value))}
              aria-label={t('nftPro.sweep', { defaultValue: 'Sweep' })} className="nft-pro-range min-w-0 flex-1" />
            <div className="w-[5.5rem] shrink-0 text-right">
              <div className="text-[13px] font-extrabold tabular-nums">{chosen.length ? `${priceText(total)} ${chosen[0].unit}` : '—'}</div>
              <div className="nft-pro-muted2 text-[11px] font-semibold">{chosen.length ? (CHAIN_LABEL[chosen[0].chainId] ?? '') : t('nftPro.pickSome', { defaultValue: 'Pick or slide' })}</div>
            </div>
            {chosen.length ? (
              <KitButton variant="quiet" onClick={() => setPicked([])} className="hidden sm:inline-flex">{t('nftPro.clear', { defaultValue: 'Clear' })}</KitButton>
            ) : null}
            <KitButton disabled={!chosen.length || !!buying} onClick={buy}>
              {buying ? <><Loader2 className="h-4 w-4 animate-spin" /><span className="hidden sm:inline">{buying}</span></> : t('nftPro.buyN', { defaultValue: 'Buy {{n}}', n: chosen.length })}
            </KitButton>
          </div>
        </div>
      ) : null}

      <NftSheet target={sheet} onClose={() => setSheet(null)} />
      <OpenSeaSheet item={osSheet} onClose={() => setOsSheet(null)} />
    </div>
  );
}

function Filters({
  compact, status, setStatus, sort, setSort, min, setMin, max, setMax, unit, riftn,
}: {
  compact?: boolean;
  status: Status; setStatus: (s: Status) => void;
  sort: Sort; setSort: (s: Sort) => void;
  min: string; setMin: (v: string) => void;
  max: string; setMax: (v: string) => void;
  unit: string;
  riftn: boolean;
}) {
  const { t } = useTranslation();
  const sorts: Array<[Sort, string]> = [
    ['price_asc', t('nftPro.sortLow', { defaultValue: 'Price low to high' })],
    ['price_desc', t('nftPro.sortHigh', { defaultValue: 'Price high to low' })],
    ...(riftn ? [] : [['rarity', t('nftPro.sortRarity', { defaultValue: 'Rarest first' })] as [Sort, string]]),
  ];
  const statuses: Array<[Status, string]> = [
    ['buy', t('nftPro.buyNow', { defaultValue: 'Buy now' })],
    ['all', t('nftPro.showAll', { defaultValue: 'All items' })],
  ];
  if (compact) {
    return (
      <FadeRow className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {statuses.map(([id, label]) => (
          <button key={id} type="button" data-kit-chip data-size="sm" data-active={status === id ? 'true' : undefined} onClick={() => setStatus(id)}>{label}</button>
        ))}
        {sorts.map(([id, label]) => (
          <button key={id} type="button" data-kit-chip data-size="sm" data-active={sort === id ? 'true' : undefined} onClick={() => setSort(id)}>{label}</button>
        ))}
      </FadeRow>
    );
  }
  return (
    <div className="space-y-4">
      <div>
        <h3 className="nft-pro-muted2 text-xs font-bold">{t('nftPro.status', { defaultValue: 'Status' })}</h3>
        <div className="mt-2 flex flex-col gap-1.5">
          {statuses.map(([id, label]) => (
            <button key={id} type="button" data-kit-chip data-size="sm" data-active={status === id ? 'true' : undefined} onClick={() => setStatus(id)} className="justify-start">{label}</button>
          ))}
        </div>
      </div>
      <div>
        <h3 className="nft-pro-muted2 text-xs font-bold">{t('nftPro.price', { defaultValue: 'Price' })}{unit ? ` (${unit})` : ''}</h3>
        <div className="mt-2 flex items-center gap-1.5">
          <input inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value.replace(/[^0-9.]/g, ''))} placeholder={t('nftPro.min', { defaultValue: 'Min' })} className="nft-pro-input w-full min-w-0" />
          <input inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value.replace(/[^0-9.]/g, ''))} placeholder={t('nftPro.max', { defaultValue: 'Max' })} className="nft-pro-input w-full min-w-0" />
        </div>
      </div>
      <div>
        <h3 className="nft-pro-muted2 text-xs font-bold">{t('nftPro.sort', { defaultValue: 'Sort' })}</h3>
        <div className="mt-2 flex flex-col gap-1.5">
          {sorts.map(([id, label]) => (
            <button key={id} type="button" data-kit-chip data-size="sm" data-active={sort === id ? 'true' : undefined} onClick={() => setSort(id)} className="justify-start">{label}</button>
          ))}
        </div>
      </div>
    </div>
  );
}
