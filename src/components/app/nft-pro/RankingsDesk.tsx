/**
 * The rankings desk: every collection in one dense table (phones: a list),
 * the board and time window above it, and the live tape beside it.
 */
import { useTranslation } from 'react-i18next';
import { BadgeCheck, Star } from 'lucide-react';
import { NftArt } from '@/components/app/nft-market/NftCard';
import { formatCount } from '@/lib/format-count';
import {
  RIFTN, changeText, priceText, unitText,
  type ProBoard, type ProPeriod, type Ranked,
} from '@/lib/market/proMarket';
import { LiveTape } from './LiveTape';

const CHAIN_NAME: Record<string, string> = { ethereum: 'Ethereum', base: 'Base', polygon: 'Polygon', solana: 'Solana', ronin: 'Ronin', bnb: 'BNB Chain', multiple: 'Multi-chain' };

export function Spark({ points, up, w = 84, h = 26 }: { points?: number[]; up: boolean; w?: number; h?: number }) {
  if (!points || points.length < 2) return <span className="nft-pro-muted2">—</span>;
  const lo = Math.min(...points);
  const hi = Math.max(...points);
  const d = points.map((p, i) => `${((i / (points.length - 1)) * w).toFixed(1)},${(h - 2 - ((p - lo) / (hi - lo || 1)) * (h - 4)).toFixed(1)}`).join(' ');
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden className={up ? 'nft-pro-up' : 'nft-pro-down'}>
      <polyline points={d} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

interface RiftnRow { image: string | null; floor: number | null; unit: string; listed: number; minted: number; sales: number }

export function RankingsDesk({
  rows, riftn, board, setBoard, period, setPeriod, loading, error, watching, toggleWatch, onOpen, showRiftn,
}: {
  rows: Ranked[];
  riftn: RiftnRow;
  board: ProBoard;
  setBoard: (b: ProBoard) => void;
  period: ProPeriod;
  setPeriod: (p: ProPeriod) => void;
  loading: boolean;
  error: boolean;
  watching: (r: Ranked) => boolean;
  toggleWatch: (r: Ranked) => void;
  onOpen: (slug: string) => void;
  showRiftn: boolean;
}) {
  const { t } = useTranslation();
  const boards: Array<[ProBoard, string]> = [
    ['trending', t('nftPro.trending', { defaultValue: 'Trending' })],
    ['volume', t('nftPro.topVolume', { defaultValue: 'Top volume' })],
    ['gainers', t('nftPro.gainers', { defaultValue: 'Gainers' })],
    ['losers', t('nftPro.losers', { defaultValue: 'Losers' })],
    ['floor', t('nftPro.highestFloor', { defaultValue: 'Highest floor' })],
    ['saved', t('nftPro.watchlist', { defaultValue: 'Watchlist' })],
  ];
  const periods: ProPeriod[] = board === 'volume' ? ['24h', '7d', '30d'] : ['1h', '24h', '7d', '30d'];
  const ethVolume = rows.filter((r) => /^W?ETH$/i.test(r.volumeUnit || '')).reduce((s, r) => s + (r.volume || 0), 0);
  const sales = rows.reduce((s, r) => s + (r.sales || 0), 0);
  const label = period === '24h' ? '1D' : period.toUpperCase();

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section data-page-bento className="nft-pro-pane min-w-0 rounded-2xl bg-zinc-900">
        <div className="flex flex-wrap items-center gap-2 px-3 pt-3">
          <div className="flex min-w-0 gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {boards.map(([id, name]) => (
              <button key={id} type="button" data-kit-chip data-size="sm" data-active={board === id ? 'true' : undefined} onClick={() => setBoard(id)}>
                {id === 'saved' ? <Star className="h-3.5 w-3.5" /> : null}
                {name}
              </button>
            ))}
          </div>
          <div className="ml-auto flex gap-1">
            {periods.map((p) => (
              <button key={p} type="button" data-kit-chip data-size="sm" data-active={period === p ? 'true' : undefined} onClick={() => setPeriod(p)} className="!min-w-[2.75rem] justify-center">
                {p === '24h' ? '1D' : p.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
        <div className="nft-pro-muted flex min-h-[60px] flex-wrap content-start gap-x-6 gap-y-1 px-3 pb-2 pt-3 text-[12px] font-semibold md:min-h-0">
          {ethVolume > 0 ? <span>{t('nftPro.statVolume', { defaultValue: '{{w}} volume', w: label })} <b className="nft-pro-ink tabular-nums">{priceText(ethVolume)} ETH</b></span> : null}
          {sales > 0 ? <span>{t('nftPro.statSales', { defaultValue: 'Sales' })} <b className="nft-pro-ink tabular-nums">{formatCount(sales)}</b></span> : null}
          <span>{t('nftPro.statRiftnListed', { defaultValue: 'Riftn Posts for sale' })} <b className="nft-pro-ink tabular-nums">{formatCount(riftn.listed)}</b></span>
        </div>

        {/* Computers: the full table. */}
        <div className="hidden overflow-x-auto md:block">
          <table className="nft-pro-table w-full">
            <thead>
              <tr>
                <th className="w-10">#</th>
                <th className="text-left">{t('nftPro.colCollection', { defaultValue: 'Collection' })}</th>
                <th>{t('nftPro.colFloor', { defaultValue: 'Floor' })}</th>
                <th>{label}</th>
                <th>{t('nftPro.colTopOffer', { defaultValue: 'Top offer' })}</th>
                <th>{t('nftPro.colVolume', { defaultValue: '{{w}} volume', w: label })}</th>
                <th>{t('nftPro.colSales', { defaultValue: 'Sales' })}</th>
                <th className="hidden xl:table-cell">{t('nftPro.colOwners', { defaultValue: 'Owners' })}</th>
                <th className="hidden xl:table-cell">{t('nftPro.colLine', { defaultValue: 'Floor line' })}</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {showRiftn ? (
                <tr data-riftn-row onClick={() => onOpen(RIFTN)} className="cursor-pointer">
                  <td className="nft-pro-muted2 tabular-nums">·</td>
                  <td className="text-left"><CollectionCell name={t('nftMarket.dehubPostsName', { defaultValue: 'Riftn Posts' })} image={riftn.image} verified sub={t('nftPro.riftnSub', { defaultValue: '{{minted}} minted · {{listed}} for sale', minted: formatCount(riftn.minted), listed: formatCount(riftn.listed) })} riftn /></td>
                  <td className="tabular-nums">{priceText(riftn.floor)} <span className="nft-pro-muted2">{riftn.unit}</span></td>
                  <td className="nft-pro-muted2">—</td>
                  <td className="nft-pro-muted2">—</td>
                  <td className="nft-pro-muted2">—</td>
                  <td className="tabular-nums">{formatCount(riftn.sales)}</td>
                  <td className="hidden xl:table-cell nft-pro-muted2">—</td>
                  <td className="hidden xl:table-cell nft-pro-muted2">—</td>
                  <td />
                </tr>
              ) : null}
              {rows.map((r, i) => (
                <tr key={(r.slug || r.name) + (r.tokenId || '')} onClick={() => r.slug && onOpen(r.slug)} className="cursor-pointer">
                  <td className="nft-pro-muted2 tabular-nums">{i + 1}</td>
                  <td className="text-left"><CollectionCell name={r.name} image={r.image} verified={r.verified} sub={r.tokenId ? `#${r.tokenId}` : CHAIN_NAME[r.chain || ''] || r.chain || ''} /></td>
                  <td className="tabular-nums">{priceText(r.floor)} <span className="nft-pro-muted2">{unitText(r.unit)}</span></td>
                  <td className={`tabular-nums ${r.change == null ? 'nft-pro-muted2' : r.change >= 0 ? 'nft-pro-up' : 'nft-pro-down'}`}>{changeText(r.change)}</td>
                  <td className="tabular-nums">{r.offer != null ? <>{priceText(r.offer)} <span className="nft-pro-muted2">{unitText(r.offerUnit)}</span></> : <span className="nft-pro-muted2">—</span>}</td>
                  <td className="tabular-nums">{r.volume != null ? <>{priceText(r.volume)} <span className="nft-pro-muted2">{unitText(r.volumeUnit)}</span></> : <span className="nft-pro-muted2">—</span>}</td>
                  <td className="tabular-nums">{r.sales != null ? formatCount(r.sales) : '—'}</td>
                  <td className="hidden tabular-nums xl:table-cell">{r.owners != null ? formatCount(r.owners) : '—'}</td>
                  <td className="hidden xl:table-cell"><Spark points={r.spark} up={(r.change ?? 0) >= 0} /></td>
                  <td>
                    {r.slug ? (
                      <button type="button" aria-label={t('nftPro.watch', { defaultValue: 'Watch' })} aria-pressed={watching(r)}
                        onClick={(e) => { e.stopPropagation(); toggleWatch(r); }} className="nft-pro-star">
                        <Star className="h-4 w-4" fill={watching(r) ? 'currentColor' : 'none'} />
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Phones: one line per collection, floor and change on the right. */}
        <div className="md:hidden">
          {showRiftn ? (
            <PhoneRow onClick={() => onOpen(RIFTN)} rank="·" name={t('nftMarket.dehubPostsName', { defaultValue: 'Riftn Posts' })} image={riftn.image} verified riftn
              sub={t('nftPro.riftnSub', { defaultValue: '{{minted}} minted · {{listed}} for sale', minted: formatCount(riftn.minted), listed: formatCount(riftn.listed) })}
              price={`${priceText(riftn.floor)} ${riftn.unit}`} change={null} />
          ) : null}
          {rows.map((r, i) => (
            <PhoneRow key={(r.slug || r.name) + (r.tokenId || '')} onClick={() => r.slug && onOpen(r.slug)} rank={String(i + 1)} name={r.name} image={r.image} verified={r.verified}
              sub={[r.volume != null ? `${t('nftPro.volShort', { defaultValue: 'Vol' })} ${priceText(r.volume)} ${unitText(r.volumeUnit)}` : '', r.owners != null ? t('nftPro.ownersShort', { defaultValue: '{{n}} owners', n: formatCount(r.owners) }) : ''].filter(Boolean).join(' · ')}
              price={`${priceText(r.floor)} ${unitText(r.unit)}`} change={r.change ?? null} />
          ))}
        </div>

        {loading && !rows.length ? <RowSkeleton /> : null}
        {!loading && !rows.length ? (
          <p className="nft-pro-muted px-3 py-10 text-center text-[13px]">
            {error ? t('nftPro.loadError', { defaultValue: 'Market data is busy. Try again in a moment.' })
              : board === 'saved' ? t('nftPro.watchEmpty', { defaultValue: 'Tap a star to keep a collection here.' })
              : t('nftPro.noResults', { defaultValue: 'Nothing matches this yet.' })}
          </p>
        ) : null}
      </section>

      <aside data-page-bento className="nft-pro-pane hidden min-w-0 rounded-2xl bg-zinc-900 lg:block">
        <LiveTape compact />
      </aside>
    </div>
  );
}

function CollectionCell({ name, image, verified, sub, riftn }: { name: string; image: string | null; verified?: boolean; sub: string; riftn?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <NftArt src={image} alt="" className="h-9 w-9 shrink-0 overflow-hidden rounded-[20%]" />
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-1.5 text-[13.5px] font-bold">
          <span className="min-w-0 max-w-[16rem] truncate">{name}</span>
          {verified ? <BadgeCheck className="nft-pro-ink h-3.5 w-3.5 shrink-0" /> : null}
          {riftn ? <span className="nft-pro-tag">Riftn</span> : null}
        </div>
        <div className="nft-pro-muted2 mt-0.5 truncate text-[11.5px] font-semibold">{sub}</div>
      </div>
    </div>
  );
}

function PhoneRow({ rank, name, image, verified, sub, price, change, onClick, riftn }: { rank: string; name: string; image: string | null; verified?: boolean; sub: string; price: string; change: number | null; onClick: () => void; riftn?: boolean }) {
  return (
    <button type="button" onClick={onClick} className="nft-pro-row flex h-[58px] w-full items-center gap-3 px-3 text-left">
      <span className="nft-pro-muted2 w-4 shrink-0 text-[12px] font-semibold tabular-nums">{rank}</span>
      <NftArt src={image} alt="" className="h-9 w-9 shrink-0 overflow-hidden rounded-[20%]" />
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1.5 text-[13.5px] font-bold">
          <span className="min-w-0 truncate">{name}</span>
          {verified ? <BadgeCheck className="nft-pro-ink h-3.5 w-3.5 shrink-0" /> : null}
          {riftn ? <span className="nft-pro-tag">Riftn</span> : null}
        </span>
        <span className="nft-pro-muted2 mt-0.5 block truncate text-[11.5px] font-semibold tabular-nums">{sub}</span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block text-[13.5px] font-extrabold tabular-nums">{price}</span>
        <span className={`mt-0.5 block text-[11.5px] font-bold tabular-nums ${change == null ? 'nft-pro-muted2' : change >= 0 ? 'nft-pro-up' : 'nft-pro-down'}`}>{changeText(change)}</span>
      </span>
    </button>
  );
}

function RowSkeleton() {
  return (
    <div aria-hidden>
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="nft-pro-row flex h-[58px] items-center gap-3 px-3">
          <span className="nft-pro-skel h-9 w-9 rounded-[20%]" />
          <span className="nft-pro-skel h-3 w-40 rounded" />
          <span className="nft-pro-skel ml-auto h-3 w-16 rounded" />
        </div>
      ))}
    </div>
  );
}
