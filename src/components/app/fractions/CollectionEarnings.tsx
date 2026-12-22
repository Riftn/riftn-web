/**
 * My collection > Earnings.
 *
 * Fractions: what came in from fractions you hold, what your fraction sales
 * made and what your posts paid their holders, since the first payment, then
 * every one of those payments with its fee. NFTs: what your NFTs sold for, in
 * the coin each was sold in.
 */
import { useEffect, useMemo, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { DhbAmount, DhbCoin } from '@/components/app/DhbAmount';
import { KitButton, PageEmpty } from '@/components/app/page-kit/PageKit';
import { NftArt, formatPrice } from '@/components/app/nft-market/NftCard';
import { useAuth } from '@/contexts/AuthContext';
import { getEarnings, getEarningsTransactions } from '@/lib/api/dehub/earnings';
import { getFractionEarnings, type FractionEarningsRole } from '@/lib/api/dehub/fraction-earnings';
import { mergeLedger, paidRows, receivedRows, soldRows, type LedgerRow } from '@/lib/fraction-ledger';
import { CHAIN_LABEL, fetchOrders, listingPostTokenId, type MarketOrder } from '@/lib/market/market';
import { orderNet, soldOrders } from '@/lib/market/nft-sales';
import type { NftTarget } from './FractionsOverview';
import { FractionThumb } from './FractionThumb';

/** Money keeps its exact amount: grouped, never shortened. */
const money = (n: number, locale: string) => n.toLocaleString(locale, { maximumFractionDigits: 6 });

/** Today and yesterday by name, then the date. */
function dayOf(iso: string, locale: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((start(new Date()) - start(at)) / 86_400_000);
  if (days === 0 || days === 1) return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(-days, 'day');
  return at.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: days > 300 ? 'numeric' : undefined });
}

const Spinner = () => <div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-zinc-500" /></div>;

function Line({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-t border-white/10 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-medium text-white">{title}</p>
        <p className="text-[12px] leading-snug text-zinc-400">{hint}</p>
      </div>
      <div className="shrink-0 text-right text-[14px] font-semibold tabular-nums text-white">{children}</div>
    </div>
  );
}

function shareOf(t: TFunction, source: string | null, pct: string): string {
  if (source === 'tip') return t('fractions.earnOfTip', { pct, defaultValue: '{{pct}}% of a tip' });
  if (source === 'ppv') return t('fractions.earnOfPpv', { pct, defaultValue: '{{pct}}% of a paid unlock' });
  if (source === 'ad') return t('fractions.earnOfAd', { pct, defaultValue: '{{pct}}% of an ad payment' });
  return t('fractions.earnOfPayment', { pct, defaultValue: '{{pct}}% of a payment' });
}

function LedgerLine({ row, locale }: { row: LedgerRow; locale: string }) {
  const { t } = useTranslation();
  const title = row.title ?? (row.tokenId ? t('fractions.postNumber', { id: row.tokenId }) : t('fractions.title', { defaultValue: 'Fractions' }));
  const what = row.kind === 'received'
    ? [t('fractions.earnReceived', { defaultValue: 'Received' }), row.percent === null ? null : shareOf(t, row.source, money(row.percent, locale))]
    : row.kind === 'sold'
      ? [row.pieces ? t('fractions.earnSold', { count: row.pieces, defaultValue: 'Sold {{count}} fractions' }) : t('fractions.earnSales', { defaultValue: 'Sales' })]
      : [t('fractions.earnPaidPeople', { count: row.people, defaultValue: 'Paid {{count}} holders' })];
  const note = !row.settled
    ? t('fractions.earnNotPaid', { defaultValue: 'Not paid yet' })
    : row.kind === 'paid'
      ? row.from === null ? '' : t('fractions.earnFrom', { amount: money(row.from, locale), defaultValue: 'From {{amount}} earned' })
      : row.fee
        ? t('fractions.earnFee', { amount: money(row.fee, locale), defaultValue: 'Fee {{amount}}' })
        : t('fractions.earnNoFee', { defaultValue: 'No fee' });
  const body = (
    <>
      <span className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-white/5">
        {row.tokenId ? <FractionThumb tokenId={row.tokenId} title={row.title} postType={row.postType} width={80} className="h-full w-full" /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] font-medium text-white">{title}</span>
        <span className="block truncate text-[12px] text-zinc-400">{[...what, dayOf(row.at, locale)].filter(Boolean).join(' · ')}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end">
        <span className="text-[14px] font-semibold tabular-nums text-white">
          <DhbAmount amount={`${row.kind === 'paid' ? '−' : '+'}${money(row.amount, locale)}`} />
        </span>
        <span className="text-[11.5px] tabular-nums text-zinc-400">{note}</span>
      </span>
    </>
  );
  const box = 'flex min-h-[60px] items-center gap-3 py-2.5';
  return (
    <li data-ledger-row={row.kind} className="border-t border-white/10">
      {row.tokenId && !row.deleted ? <Link to={`/app/post/${row.tokenId}`} className={box}>{body}</Link> : <div className={box}>{body}</div>}
    </li>
  );
}

/** Same key as the Fraction earnings page, so both share one list. */
function useShares(me: string, role: FractionEarningsRole) {
  return useInfiniteQuery({
    queryKey: ['fraction-earnings', me, role],
    queryFn: ({ pageParam }) => getFractionEarnings(role, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextBefore,
    enabled: !!me,
    staleTime: 30_000,
  });
}

export function FractionEarnings() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const me = String(useAuth().walletAddress ?? '').toLowerCase();
  const locale = i18n.language || 'en';
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  const summary = useQuery({
    queryKey: ['earnings', 'all-time', me, timeZone],
    queryFn: () => getEarnings({ all: true }, timeZone),
    enabled: !!me,
    staleTime: 60_000,
  });
  const received = useShares(me, 'holder');
  const paid = useShares(me, 'creator');
  const sold = useInfiniteQuery({
    queryKey: ['earnings', 'fraction-sales', me, timeZone],
    queryFn: ({ pageParam }) => getEarningsTransactions({ all: true }, timeZone, { source: 'fractionSales', offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextOffset ?? undefined,
    enabled: !!me,
    staleTime: 60_000,
  });

  const lists = [received, sold, paid];
  const ledger = useMemo(() => mergeLedger([
    { rows: receivedRows(received.data?.pages.flatMap((p) => p.items) ?? []), more: !!received.hasNextPage },
    { rows: soldRows(sold.data?.pages.flatMap((p) => p.items) ?? []), more: !!sold.hasNextPage },
    { rows: paidRows(paid.data?.pages.flatMap((p) => p.items) ?? []), more: !!paid.hasNextPage },
  ]), [received.data, received.hasNextPage, sold.data, sold.hasNextPage, paid.data, paid.hasNextPage]);

  const all = [summary, ...lists];
  if (all.some((q) => q.isLoading)) return <Spinner />;
  // One missing part would make the total wrong, so it is all or nothing.
  if (all.some((q) => !q.data)) {
    return (
      <PageEmpty
        icon="fractions"
        title={t('fractionEarnings.loadFailed', { defaultValue: "Couldn't load your fraction earnings" })}
        action={<KitButton variant="quiet" onClick={() => all.forEach((q) => { if (!q.data) void q.refetch(); })}>{t('common.retry', { defaultValue: 'Retry' })}</KitButton>}
      />
    );
  }

  const got = received.data!.pages[0].totals;
  const out = paid.data!.pages[0].totals;
  const sales = summary.data!.sources.find((s) => s.source === 'fractionSales');
  const since = summary.data!.lifetime.since;
  const kept = Math.round((Number(got.paid) + (sales?.net ?? 0) - Number(out.paid)) * 1e6) / 1e6;
  const withOwed = (hint: string, owed: string) => Number(owed) > 0
    ? `${hint} · ${t('fractions.earnOwed', { amount: money(Number(owed), locale), defaultValue: '{{amount}} not paid yet' })}`
    : hint;
  const loadingMore = lists.some((q) => q.isFetchingNextPage);

  return (
    <div data-fraction-earnings className="space-y-6 lg:grid lg:grid-cols-2 lg:gap-8 lg:space-y-0">
      <section>
        <p className="text-[12px] text-zinc-400">
          {since
            ? t('fractions.earnKeptSince', { date: new Date(since).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }), defaultValue: 'Kept since {{date}}' })
            : t('fractions.earnKept', { defaultValue: 'Kept so far' })}
        </p>
        <p className="mb-3 mt-0.5 flex items-center gap-1.5 text-[28px] font-bold leading-tight tabular-nums text-white">
          {kept < 0 ? `−${money(-kept, locale)}` : money(kept, locale)} <DhbCoin className="h-7 w-7" />
        </p>
        <Line
          title={t('fractions.earnReceived', { defaultValue: 'Received' })}
          hint={withOwed(t('fractions.earnReceivedHint', { count: got.posts, defaultValue: 'From {{count}} posts you own fractions of' }), got.owed)}
        >
          <DhbAmount amount={`+${money(Number(got.paid), locale)}`} />
        </Line>
        <Line
          title={t('fractions.earnSales', { defaultValue: 'Sales' })}
          hint={[
            t('fractions.earnSalesHint', { count: sales?.count ?? 0, defaultValue: '{{count}} sales of your fractions' }),
            sales?.fees ? t('fractions.earnFee', { amount: money(sales.fees, locale), defaultValue: 'Fee {{amount}}' }) : null,
          ].filter(Boolean).join(' · ')}
        >
          <DhbAmount amount={`+${money(sales?.net ?? 0, locale)}`} />
        </Line>
        <Line
          title={t('fractions.earnPaidOut', { defaultValue: 'Paid out' })}
          hint={withOwed(t('fractions.earnPaidOutHint', { defaultValue: 'To people holding fractions of your posts' }), out.owed)}
        >
          <DhbAmount amount={`−${money(Number(out.paid), locale)}`} />
        </Line>
        <KitButton variant="quiet" className="mt-2 w-full" onClick={() => navigate('/app/earnings')}>
          {t('fractions.earnOpenPage', { defaultValue: 'Open Earnings page' })}
        </KitButton>
      </section>
      <section>
        <h2 className="mb-2 text-[15px] font-semibold text-white">{t('fractions.earnEvery', { defaultValue: 'Every transaction' })}</h2>
        {ledger.rows.length ? (
          <ul>{ledger.rows.map((row) => <LedgerLine key={row.id} row={row} locale={locale} />)}</ul>
        ) : ledger.next.length ? null : (
          <p className="border-t border-white/10 py-6 text-[13px] text-zinc-400">{t('fractions.earnNone', { defaultValue: 'Nothing yet. Shares of tips and unlocks, and your sales, show up here.' })}</p>
        )}
        {ledger.next.length ? (
          <div className="flex justify-center pt-3">
            <KitButton variant="quiet" disabled={loadingMore} onClick={() => ledger.next.forEach((i) => void lists[i].fetchNextPage())}>
              {loadingMore ? <Loader2 className="h-4 w-4 animate-spin" /> : t('fractions.feed.loadMore', { defaultValue: 'Load more' })}
            </KitButton>
          </div>
        ) : null}
      </section>
    </div>
  );
}

export function NftEarnings({ onOpenNft }: { onOpenNft: (n: NftTarget) => void }) {
  const { t, i18n } = useTranslation();
  const me = String(useAuth().walletAddress ?? '').toLowerCase();
  const locale = i18n.language || 'en';
  const sales = useInfiniteQuery({
    queryKey: ['nft-market', 'my-sales', me],
    // Your listings somebody bought, and other people's offers you accepted.
    queryFn: async ({ pageParam }) => {
      const page = { status: 'filled', limit: 60, offset: pageParam };
      const [listed, accepted] = await Promise.all([
        fetchOrders({ ...page, kind: 'listing', maker: me }),
        fetchOrders({ ...page, kind: 'offer', taker: me }),
      ]);
      // A server that does not know `taker` sends everyone's: stop there.
      const mine = accepted.items.filter((o) => o.taker?.toLowerCase() === me);
      return { items: [...listed.items, ...mine], more: listed.hasMore || (accepted.hasMore && mine.length === accepted.items.length) };
    },
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.more ? pages.length * 60 : undefined),
    enabled: !!me,
    staleTime: 60_000,
  });
  // The totals need every sale, so keep reading until the last page.
  const { data, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = sales;
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && !isFetchNextPageError) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage]);
  const { rows, totals } = useMemo(() => soldOrders(data?.pages.flatMap((p) => p.items) ?? []), [data]);

  if (sales.isLoading || (hasNextPage && !isFetchNextPageError)) return <Spinner />;
  if (!data || isFetchNextPageError) {
    return (
      <PageEmpty
        icon="nfts"
        title={t('common.failedToLoad')}
        action={<KitButton variant="quiet" onClick={() => void sales.refetch()}>{t('common.retry', { defaultValue: 'Retry' })}</KitButton>}
      />
    );
  }
  if (!rows.length) {
    return (
      <PageEmpty
        icon="nfts"
        title={t('fractions.nftEarnNone', { defaultValue: 'No NFT sales yet' })}
        body={t('fractions.mineNoNftForSaleHint', { defaultValue: 'Open an NFT you own to list it or start an auction.' })}
      />
    );
  }
  const price = (wei: bigint, o: Pick<MarketOrder, 'currencyDecimals' | 'currencySymbol'>) => (
    <DhbAmount amount={formatPrice(wei.toString(), o.currencyDecimals)} currency={o.currencySymbol} />
  );
  return (
    <div data-nft-earnings className="space-y-6 lg:grid lg:grid-cols-2 lg:gap-8 lg:space-y-0">
      <section>
        <p className="mb-1 text-[12px] text-zinc-400">{t('fractions.nftEarnSold', { count: rows.length, defaultValue: 'Kept from {{count}} NFT sales' })}</p>
        {totals.map((c) => (
          <Line
            key={c.key}
            title={CHAIN_LABEL[c.chainId] ?? c.currencySymbol}
            hint={t('fractions.nftEarnChainHint', { count: c.sales, defaultValue: '{{count}} sales, after fees' })}
          >
            {price(c.net, c)}
          </Line>
        ))}
      </section>
      <section>
        <h2 className="mb-2 text-[15px] font-semibold text-white">{t('fractions.earnEvery', { defaultValue: 'Every transaction' })}</h2>
        <ul>
          {rows.map((o) => {
            const cut = BigInt(o.price) - orderNet(o);
            return (
              <li key={o.orderHash} className="border-t border-white/10">
                <button
                  type="button"
                  onClick={() => onOpenNft({ chainId: o.chainId, contract: o.contract, tokenId: o.tokenId })}
                  className="flex min-h-[60px] w-full items-center gap-3 py-2.5 text-left"
                >
                  <NftArt src={o.nftImage} postTokenId={listingPostTokenId(o)} alt="" className="h-10 w-10 shrink-0 rounded-lg" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-medium text-white">{o.nftName?.trim() || `#${o.tokenId}`}</span>
                    <span className="block truncate text-[12px] text-zinc-400">
                      {[t('nftMarket.actSale', { defaultValue: 'Sale' }), CHAIN_LABEL[o.chainId], dayOf(o.filledAt ?? o.createdAt, locale)].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end">
                    <span className="text-[14px] font-semibold tabular-nums text-white">{price(orderNet(o), o)}</span>
                    <span className="text-[11.5px] tabular-nums text-zinc-400">
                      {cut > 0n
                        ? t('fractions.earnFee', { amount: formatPrice(cut.toString(), o.currencyDecimals), defaultValue: 'Fee {{amount}}' })
                        : t('fractions.earnNoFee', { defaultValue: 'No fee' })}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
