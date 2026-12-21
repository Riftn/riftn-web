/**
 * Earnings
 * ========
 * `/app/earnings` (Money > Earnings in the menu): the money you earned, from
 * every source, over any range. Gross, Riftn's fee, what went to your posts'
 * fraction holders, and net, per source, per day or month, per post and per
 * payment, with a CSV of every row. Same screen as the app's EarningsScreen,
 * from /api/earnings.
 *
 * Views and likes stay on Your week (/app/week), linked from here.
 * Personal, so it is noindex; the share card is the Stats one.
 */
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { SEOHead } from '@/components/SEOHead';
import { KitButton, PageBody, PageEmpty, PageIsland, PageSection, PageTabs } from '@/components/app/page-kit/PageKit';
import { FractionThumb } from '@/components/app/fractions/FractionThumb';
import { TokenAmount } from '@/components/app/DhbAmount';
import { useAuth } from '@/contexts/AuthContext';
import { formatCount } from '@/lib/format-count';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { ChartChange, CompareToggle, DateRangeInputs, TrendChart } from '@/components/app/charts/TrendChart';
import {
  EARNING_SOURCES,
  downloadEarningsCsv,
  getEarnings,
  getEarningsTransactions,
  type EarningSource,
  type EarningsRangeQuery,
  type EarningsSummary,
  type EarningsTx,
} from '@/lib/api/dehub/earnings';
import { getMyAudience } from '@/lib/api/dehub/post-stats';
import { AudienceWeeks } from '@/components/app/post-stats/AudienceWeeks';
import { personName, personHandle } from '@/lib/person-name';

type Preset = 'today' | 'yesterday' | '7' | '30' | '90' | 'month' | 'year' | 'all' | 'custom';
const PRESETS: Preset[] = ['today', 'yesterday', '7', '30', '90', 'month', 'year', 'all', 'custom'];
type Tab = 'overview' | 'sources' | 'posts' | 'transactions' | 'audience';

function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** Local YYYY-MM-DD. */
const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return localDay(d);
};

function presetRange(preset: Preset, custom: { from: string; to: string }): EarningsRangeQuery {
  const today = localDay(new Date());
  switch (preset) {
    case 'today': return { from: today, to: today };
    case 'yesterday': return { from: daysAgo(1), to: daysAgo(1) };
    case '7': return { from: daysAgo(6), to: today };
    case '90': return { from: daysAgo(89), to: today };
    case 'month': return { from: `${today.slice(0, 8)}01`, to: today };
    case 'year': return { from: `${today.slice(0, 4)}-01-01`, to: today };
    case 'all': return { all: true };
    case 'custom': return custom.from && custom.to && custom.from <= custom.to ? { from: custom.from, to: custom.to } : { from: daysAgo(29), to: today };
    default: return { from: daysAgo(29), to: today };
  }
}

function presetLabel(t: TFunction, p: Preset): string {
  switch (p) {
    case 'today': return t('earnings.today', 'Today');
    case 'yesterday': return t('earnings.yesterday', 'Yesterday');
    case '7': return t('earnings.last7', '7 days');
    case '30': return t('earnings.last30', '30 days');
    case '90': return t('earnings.last90', '90 days');
    case 'month': return t('earnings.thisMonth', 'This month');
    case 'year': return t('earnings.thisYear', 'This year');
    case 'all': return t('earnings.allTime', 'All time');
    default: return t('earnings.custom', 'Custom');
  }
}

/** Written out, not built from a template, so the language packs carry them. */
function sourceLabel(t: TFunction, s: EarningSource): string {
  switch (s) {
    case 'tips': return t('earnings.srcTips', 'Tips');
    case 'ppv': return t('earnings.srcPpv', 'Pay-per-view');
    case 'subscriptions': return t('earnings.srcSubscriptions', 'Subscriptions');
    case 'ads': return t('earnings.srcAds', 'Ads');
    case 'fractionSales': return t('earnings.srcFractionSales', 'Fraction sales');
    case 'fractionShares': return t('earnings.srcFractionShares', 'Fractions you hold');
    case 'shop': return t('earnings.srcShop', 'Shop sales');
    case 'affiliate': return t('earnings.srcAffiliate', 'Affiliate');
    case 'bounties': return t('earnings.srcBounties', 'Bounties');
    case 'storage': return t('earnings.srcStorage', 'Storage node');
    default: return t('earnings.srcRewards', 'Rewards');
  }
}

// App language keys can contain underscores, which Intl rejects.
function earningsLocale(language?: string): string {
  try {
    const tag = language?.trim().replace(/_/g, '-');
    return tag ? Intl.NumberFormat.supportedLocalesOf(tag)[0] || 'en' : 'en';
  } catch {
    return 'en';
  }
}

/** Money keeps exact numbers: grouped, at most 2 decimals on screen (the CSV has all 6). */
const shortDay = (day: string, locale: string) => {
  try {
    return new Date(`${day}T12:00:00Z`).toLocaleDateString(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  } catch {
    return day;
  }
};

const money = (n: number, locale: string) => {
  try {
    return (Number.isFinite(n) ? n : 0).toLocaleString(locale, { maximumFractionDigits: 2 });
  } catch {
    return String(Math.round(n * 100) / 100);
  }
};

function Tile({ label, value, sub, className }: { label: string; value: React.ReactNode; sub?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0 rounded-lg bg-white/5 p-3', className)} data-rtl-end="">
      <p className="truncate text-[12px] font-semibold text-zinc-400">{label}</p>
      <div className="mt-0.5 truncate text-[17px] font-bold leading-6 tabular-nums text-white">{value}</div>
      {sub ? <div className="mt-0.5 truncate text-[12px] leading-snug text-zinc-400">{sub}</div> : null}
    </div>
  );
}

function bucketLabel(key: string, month: boolean, locale: string, long = false): string {
  try {
    if (month) return new Date(`${key}-15T12:00:00Z`).toLocaleDateString(locale, { month: 'short', year: long ? 'numeric' : undefined, timeZone: 'UTC' });
    return new Date(`${key}T12:00:00Z`).toLocaleDateString(locale, long
      ? { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }
      : { day: 'numeric', month: 'short', timeZone: 'UTC' });
  } catch {
    return key;
  }
}

/** Net per day or month as bars; the period before, when asked for, as a dashed line. */
function Chart({ data, previous, locale }: { data: EarningsSummary; previous: EarningsSummary | null; locale: string }) {
  const { t } = useTranslation();
  const max = Math.max(0, ...data.buckets.map((b) => b.net), ...(previous?.buckets.map((b) => b.net) ?? []));
  if (max <= 0) {
    return <p className="py-6 text-center text-[13px] text-zinc-400">{t('earnings.chartEmpty', 'Nothing earned in this range yet.')}</p>;
  }
  const month = data.granularity === 'month';
  // Lined up bucket by bucket; the two ranges are the same length.
  const prev = previous && previous.granularity === data.granularity ? previous.buckets.slice(-data.buckets.length) : null;
  return (
    <TrendChart
      kind="bars"
      height={140}
      label={month ? t('earnings.byMonth', 'Net per month') : t('earnings.byDay', 'Net per day')}
      format={(n) => money(n, locale)}
      parts={[t('earnings.net')]}
      points={data.buckets.map((b) => ({ tick: bucketLabel(b.key, month, locale), title: bucketLabel(b.key, month, locale, true), values: [b.net] }))}
      previous={prev ? prev.map((b) => b.net) : null}
      previousTitles={prev ? prev.map((b) => bucketLabel(b.key, month, locale, true)) : undefined}
    />
  );
}

const SOURCE_COLORS: Record<EarningSource, string> = {
  tips: '#38bdf8', fractionSales: '#fbbf24', fractionShares: '#c084fc',
  affiliate: '#34d399', ppv: '#fb7185', subscriptions: '#818cf8',
  ads: '#f97316', shop: '#2dd4bf', bounties: '#e879f9', storage: '#a3e635', rewards: '#94a3b8',
};
const GROSS_SOURCES: EarningSource[] = ['tips', 'fractionSales', 'fractionShares', 'affiliate', 'ppv'];
const PAYMENT_SOURCES: EarningSource[] = ['tips', 'ppv', 'subscriptions', 'ads', 'fractionSales', 'affiliate', 'shop'];

// Draw from noon clockwise. A complete circle needs two arcs with distinct endpoints.
function pieSlice(start: number, share: number) {
  const point = (turn: number) => {
    const angle = turn * 2 * Math.PI;
    return `${50 + 50 * Math.sin(angle)} ${50 - 50 * Math.cos(angle)}`;
  };
  return `M50 50 L${point(start)} A50 50 0 0 1 ${point(start + share / 2)} A50 50 0 0 1 ${point(start + share)} Z`;
}

function SourceMix({ data, metric, onPick }: {
  data: EarningsSummary;
  metric: 'gross' | 'count';
  onPick: (source: EarningSource) => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = earningsLocale(i18n.language);
  const payments = metric === 'count';
  const total = data.totals[metric];
  const hasTotal = Number.isFinite(total) && total > 0 && (!payments || Number.isSafeInteger(total));
  const primary = payments ? PAYMENT_SOURCES : GROSS_SOURCES;
  const measured = (source: EarningSource) => {
    const value = data.sources.find(row => row.source === source)?.[metric];
    return value != null && Number.isFinite(value) && (!payments || (Number.isSafeInteger(value) && value >= 0))
      ? value : undefined;
  };
  const display = (amount: number | undefined) => {
    if (amount == null) return '—';
    return payments ? amount.toLocaleString(locale) : money(amount, locale);
  };
  // Preserve other active sources without attributing their share to the named categories.
  const extras = data.sources.filter(row => row[metric] > 0 && !primary.includes(row.source)
    && !(payments && row.source === 'fractionShares'));
  const holdings = measured('fractionShares');
  const paymentLabel = (amount: number | undefined) => amount == null
    ? t('earnings.unavailable', { defaultValue: 'Unavailable' })
    : t('earnings.payments', { n: display(amount), defaultValue: '{{n}} payments' });
  let start = 0;
  const rows = [...primary, ...extras.map(row => row.source)].map(source => {
    const fractions = payments && source === 'fractionSales';
    const raw = measured(source);
    // Both counts must be present to show a combined Fractions figure.
    const amount = fractions ? (raw != null && holdings != null ? raw + holdings : undefined) : raw;
    const share = amount != null && amount > 0 && hasTotal ? amount / total : 0;
    const featured = primary.includes(source);
    const path = featured && share > 0 && share <= 1 ? pieSlice(start, share) : null;
    start += share;
    const label = fractions ? t('fractions.title', { defaultValue: 'Fractions' }) : sourceLabel(t, source);
    const percent = amount == null || amount < 0 || !hasTotal || share > 1 ? ''
      : share > 0 && share < 0.001 ? '<0.1%' : `${Math.round(share * 1000) / 10}%`;
    const value = display(amount);
    const detail = payments || amount == null ? paymentLabel(amount)
      : t('earnings.grossShort', { amount: value, defaultValue: '{{amount}} gross' });
    return { source, fractions, label, value, percent, path, color: featured ? SOURCE_COLORS[source] : '#94a3b8',
      description: [label, detail, percent].filter(Boolean).join(', ') };
  });
  const consistent = start <= 1.000001;
  return (
    <div className="flex items-center gap-3 sm:gap-6">
      <svg aria-hidden="true" viewBox="0 0 100 100" className="w-[30%] max-w-[168px] shrink-0">
        <circle cx="50" cy="50" r="50" fill="#94a3b8" opacity="0.25" />
        {consistent && rows.map(row => row.path && <path key={row.source} d={row.path} fill={row.color} />)}
      </svg>
      <ul className="min-w-0 flex-1 divide-y divide-white/10">
        {rows.map(row => {
          const content = (
            <span className="flex w-full flex-wrap items-center justify-between gap-x-2 py-1 text-[13px]">
              <span className="flex min-w-0 items-center gap-2">
                <i aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: row.color }} />
                <span className="break-words">{row.label}</span>
              </span>
              <span className="ml-auto break-all text-right tabular-nums">
                <strong>{row.value}</strong>{' '}<span className="text-xs text-zinc-400">{row.percent}</span>
              </span>
            </span>
          );
          return (
            <li key={row.source} className="text-white">
              {row.fractions ? (
                <>
                  <span className="sr-only">{row.description}</span>
                  <div aria-hidden="true">{content}</div>
                  {(['fractionSales', 'fractionShares'] as const).map(source => (
                    <button key={source} type="button" aria-label={`${sourceLabel(t, source)}, ${paymentLabel(measured(source))}`}
                      className="flex min-h-[44px] w-full flex-wrap items-center justify-between gap-x-2 text-left text-xs" onClick={() => onPick(source)}>
                      {sourceLabel(t, source)} <span className="break-all tabular-nums">{display(measured(source))}</span>
                    </button>
                  ))}
                </>
              ) : (
                <button type="button" aria-label={row.description} onClick={() => onPick(row.source)} className="flex min-h-[44px] w-full items-center text-left">
                  {content}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Overview({ data, previous, compare, onCompare, onSource }: {
  data: EarningsSummary;
  /** The period before, fetched only while comparing. */
  previous: EarningsSummary | null;
  compare: boolean;
  onCompare: (on: boolean) => void;
  onSource: (s: EarningSource) => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = earningsLocale(i18n.language);
  const perDay = data.range.days > 0 ? data.totals.net / data.range.days : 0;
  return (
    <>
      <PageSection>
        <p className="text-[12px] font-semibold text-zinc-400">{t('earnings.netEarned', 'Net earned')}</p>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <TokenAmount amount={money(data.totals.net, locale)} coinClassName="h-6 w-6" className="text-[30px] font-bold leading-9 tabular-nums text-white" />
          <ChartChange now={data.totals.net} before={data.previous?.net} format={(n) => money(n, locale)} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Tile label={t('earnings.gross', 'Gross')} value={money(data.totals.gross, locale)} sub={t('earnings.payments', { defaultValue: '{{n}} payments', n: formatCount(data.totals.count) })} />
          <Tile label={t('earnings.fees', 'Riftn fees')} value={`${data.totals.fees ? '−' : ''}${money(data.totals.fees, locale)}`} sub={t('earnings.feesSub', 'by your badge tier')} />
          <Tile label={t('earnings.holders', 'To fraction holders')} value={`${data.totals.holders ? '−' : ''}${money(data.totals.holders, locale)}`} sub={t('earnings.holdersSub', 'their share of your posts')} />
          <Tile
            label={t('earnings.pending', 'Pending')}
            value={money(data.totals.pending, locale)}
            sub={t('earnings.pendingSub', 'not sent to you yet')}
          />
          <Tile label={t('earnings.perDay', 'Average per day')} value={money(perDay, locale)} sub={t('earnings.perMonth', { defaultValue: '{{amount}} per 30 days', amount: money(perDay * 30, locale) })} />
          <Tile label={t('earnings.supporters', 'People who paid')} value={formatCount(data.totals.payers)} />
          <Tile label={t('earnings.lifetime', 'Lifetime net')} value={money(data.lifetime.net, locale)} sub={t('earnings.lifetimeGross', { defaultValue: '{{amount}} gross', amount: money(data.lifetime.gross, locale) })} />
          <Tile
            label={t('earnings.available', 'Available balance')}
            value={<Link to="/app/wallet" className="text-white">{money(data.balance.available, locale)}</Link>}
            sub={t('earnings.availableSub', 'separate from earnings')}
          />
        </div>
      </PageSection>
      <PageSection title={t('earnings.grossBySource', { defaultValue: 'Gross earnings by source' })}>
        <SourceMix data={data} metric="gross" onPick={onSource} />
      </PageSection>
      <PageSection title={t('earnings.paymentsBySource', { defaultValue: 'Payments by source' })}>
        <SourceMix data={data} metric="count" onPick={onSource} />
      </PageSection>
      <PageSection
        title={data.granularity === 'month' ? t('earnings.byMonth', 'Net per month') : t('earnings.byDay', 'Net per day')}
        action={data.previousRange ? <CompareToggle on={compare} onChange={onCompare} /> : undefined}
      >
        <Chart data={data} previous={compare ? previous : null} locale={locale} />
      </PageSection>
    </>
  );
}

function Sources({ data, onSource }: { data: EarningsSummary; onSource: (s: EarningSource) => void }) {
  const { t, i18n } = useTranslation();
  const locale = earningsLocale(i18n.language);
  const rows = [...data.sources].sort((a, b) => b.gross - a.gross || EARNING_SOURCES.indexOf(a.source) - EARNING_SOURCES.indexOf(b.source));
  return (
    <PageSection flush title={t('earnings.allSources', 'Every income source')}>
      <ul className="flex flex-col">
        {rows.map((s) => (
          <li key={s.source} className="border-t border-white/10 first:border-t-0">
            <button type="button" onClick={() => onSource(s.source)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left">
              <span className="min-w-0">
                <span className={cn('block truncate text-[14px] font-semibold', s.gross > 0 ? 'text-white' : 'text-zinc-400')}>{sourceLabel(t, s.source)}</span>
                <span className="block truncate text-[12px] text-zinc-400">
                  {s.gross > 0
                    ? t('earnings.sourceLine', {
                      defaultValue: '{{n}} payments · gross {{gross}} · fees {{fees}} · holders {{holders}}',
                      n: formatCount(s.count), gross: money(s.gross, locale), fees: money(s.fees, locale), holders: money(s.holders, locale),
                    })
                    : t('earnings.sourceNone', 'Nothing in this range')}
                </span>
              </span>
              <span className={cn('shrink-0 text-[15px] font-bold tabular-nums', s.net > 0 ? 'text-white' : 'text-zinc-400')}>{money(s.net, locale)}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2 px-4 pb-4 pt-1">
        <Link to="/app/fraction-earnings" className="text-[13px] font-semibold text-white underline-offset-2 [@media(hover:hover)]:hover:underline">
          {t('earnings.fractionDetail', 'Fraction earnings, share by share')}
        </Link>
      </div>
    </PageSection>
  );
}

function Posts({ data }: { data: EarningsSummary }) {
  const { t, i18n } = useTranslation();
  const locale = earningsLocale(i18n.language);
  if (!data.topContent.length) {
    return <PageEmpty icon="stats" title={t('earnings.postsEmpty', 'No post earned in this range yet')} />;
  }
  return (
    <PageSection flush title={t('earnings.topPosts', 'Top earning posts')}>
      <ul className="flex flex-col">
        {data.topContent.map((c) => {
          const sources = (Object.keys(c.sources) as EarningSource[]).map((s) => sourceLabel(t, s)).join(' · ');
          const title = c.post?.name?.trim() || t('fractions.postNumber', { id: c.tokenId });
          const body = (
            <>
              <span className="relative block h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-white/5">
                <FractionThumb tokenId={String(c.tokenId)} title={c.post?.name} postType={c.post?.postType} width={96} className="h-full w-full" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold text-white">{title}</span>
                <span className="block truncate text-[12px] text-zinc-400">
                  {c.post && !c.post.mine ? `${t('earnings.youHold', 'You hold fractions')} · ` : ''}{sources}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-[15px] font-bold tabular-nums text-white">{money(c.net, locale)}</span>
                <span className="block text-[11.5px] tabular-nums text-zinc-400">{t('earnings.grossShort', { defaultValue: '{{amount}} gross', amount: money(c.gross, locale) })}</span>
              </span>
            </>
          );
          return (
            <li key={c.tokenId} className="border-t border-white/10 first:border-t-0">
              {c.post?.mine && !c.post.deleted ? (
                <Link to={`/app/post/${c.tokenId}/info?tab=earnings`} className="flex items-center gap-3 px-4 py-3">{body}</Link>
              ) : (
                <div className="flex items-center gap-3 px-4 py-3">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </PageSection>
  );
}

function TxRow({ tx }: { tx: EarningsTx }) {
  const { t, i18n } = useTranslation();
  const locale = earningsLocale(i18n.language);
  const [open, setOpen] = useState(false);
  const who = tx.from ? personHandle(tx.from, personName(tx.from)) : null;
  const what = [tx.post?.name || tx.note, who].filter(Boolean).join(' · ');
  let when = tx.at;
  try {
    when = new Date(tx.at).toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch { /* keep ISO */ }
  return (
    <li className="border-t border-white/10 first:border-t-0">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left">
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <span className="truncate text-[14px] font-semibold text-white">{sourceLabel(t, tx.source)}</span>
            {tx.status === 'pending' ? (
              <span className="shrink-0 rounded-md bg-white/10 px-1.5 py-0.5 text-[11px] font-semibold text-white">{t('earnings.statusPending', 'Pending')}</span>
            ) : null}
          </span>
          <span className="block truncate text-[12px] text-zinc-400">{what ? `${what} · ${when}` : when}</span>
        </span>
        <span className="shrink-0 text-[15px] font-bold tabular-nums text-white">+{money(tx.net, locale)}</span>
      </button>
      {open ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 px-4 pb-3 text-[12.5px]">
          <dt className="text-zinc-400">{t('earnings.gross', 'Gross')}</dt><dd className="text-right tabular-nums text-white">{money(tx.gross, locale)}</dd>
          <dt className="text-zinc-400">{t('earnings.fees', 'Riftn fees')}</dt><dd className="text-right tabular-nums text-white">{tx.fee ? '−' : ''}{money(tx.fee, locale)}</dd>
          <dt className="text-zinc-400">{t('earnings.holders', 'To fraction holders')}</dt><dd className="text-right tabular-nums text-white">{tx.holders ? '−' : ''}{money(tx.holders, locale)}</dd>
          <dt className="text-zinc-400">{t('earnings.net', 'Net')}</dt><dd className="text-right font-semibold tabular-nums text-white">{money(tx.net, locale)}</dd>
          <dt className="text-zinc-400">{t('earnings.paidTo', 'Paid to')}</dt>
          <dd className="text-right text-white">{tx.paidTo === 'wallet' ? t('earnings.paidWallet', 'Your wallet') : t('earnings.paidBalance', 'Your Tokens balance')}</dd>
          <dt className="text-zinc-400">{t('earnings.reference', 'Reference')}</dt><dd className="truncate text-right font-mono text-[11px] text-zinc-300" title={tx.id}>{tx.id}</dd>
        </dl>
      ) : null}
    </li>
  );
}

function Transactions({ range, tz, source, setSource }: { range: EarningsRangeQuery; tz: string; source: EarningSource | null; setSource: (s: EarningSource | null) => void }) {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const list = useInfiniteQuery({
    queryKey: ['earnings-tx', range, tz, source, query],
    queryFn: ({ pageParam }) => getEarningsTransactions(range, tz, { source, q: query, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextOffset ?? undefined,
    staleTime: 60_000,
  });
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const total = list.data?.pages[0]?.total ?? 0;
  return (
    <PageSection flush>
      <div className="flex flex-col gap-2 px-4 pt-4">
        <form onSubmit={(e) => { e.preventDefault(); setQuery(q); }} className="flex gap-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onBlur={() => setQuery(q)}
            placeholder={t('earnings.search', 'Search posts, names or references')}
            className="h-10 min-w-0 flex-1 rounded-[10px] border border-white/10 bg-white/5 px-3 text-[16px] text-white placeholder:text-zinc-500 focus:outline-none sm:text-[14px]"
          />
        </form>
        <div className="-mx-4 overflow-x-auto px-4 pb-1">
          <PageTabs
            size="sm"
            value={source ?? 'all'}
            onChange={(id) => setSource(id === 'all' ? null : (id as EarningSource))}
            tabs={[{ id: 'all', label: t('earnings.allSourcesShort', 'All') }, ...EARNING_SOURCES.map((s) => ({ id: s, label: sourceLabel(t, s) }))]}
          />
        </div>
        <p className="text-[12px] text-zinc-400">{t('earnings.txCount', { defaultValue: '{{n}} payments', n: formatCount(total) })}</p>
      </div>
      {list.isLoading ? (
        <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-zinc-500" /></div>
      ) : list.isError ? (
        <div className="px-4 pb-4"><KitButton variant="quiet" onClick={() => void list.refetch()}>{t('common.retry', 'Retry')}</KitButton></div>
      ) : items.length ? (
        <ul className="mt-2 flex flex-col">{items.map((tx) => <TxRow key={tx.id} tx={tx} />)}</ul>
      ) : (
        <p className="px-4 py-8 text-center text-[13px] text-zinc-400">{t('earnings.txEmpty', 'No payments match.')}</p>
      )}
      {list.hasNextPage ? (
        <div className="px-4 pb-4 pt-2">
          <KitButton variant="quiet" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
            {t('earnings.loadMore', 'Load more')}
          </KitButton>
        </div>
      ) : <div className="h-2" />}
    </PageSection>
  );
}

/** Who watched your posts, week by week. Has its own weeks, so no range picker. */
function Audience({ tz }: { tz: string }) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const q = useQuery({
    queryKey: ['my-audience', walletAddress?.toLowerCase() ?? null, tz],
    queryFn: () => getMyAudience(tz),
    enabled: !!walletAddress,
    staleTime: 5 * 60_000,
    retry: false,
  });
  return (
    <PageSection title={t('audienceWeeks.title')} action={q.data?.weeks?.length ? <span className="text-[12px] text-zinc-400">{t('audienceWeeks.last7')}</span> : undefined}>
      {q.isLoading ? (
        <div data-page-loading className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-zinc-500" /></div>
      ) : (
        <AudienceWeeks data={q.data} failed={q.isError} onRetry={() => void q.refetch()} />
      )}
    </PageSection>
  );
}

export default function EarningsPage() {
  const { t, i18n } = useTranslation();
  const locale = earningsLocale(i18n.language);
  const navigate = useNavigate();
  const { walletAddress, connect } = useAuth();
  const signedIn = !!walletAddress;
  const tz = useMemo(deviceTimeZone, []);
  const [tab, setTab] = useState<Tab>('overview');
  const [preset, setPreset] = useState<Preset>('30');
  const [custom, setCustom] = useState({ from: daysAgo(29), to: localDay(new Date()) });
  const [source, setSource] = useState<EarningSource | null>(null);
  const [exporting, setExporting] = useState(false);
  const [compare, setCompare] = useState(false);
  const range = useMemo(() => presetRange(preset, custom), [preset, custom]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['earnings', walletAddress?.toLowerCase() ?? null, range, tz],
    queryFn: () => getEarnings(range, tz),
    enabled: signedIn,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
  // The same-length range just before, for the dashed line. Same endpoint,
  // only while comparing.
  const previousRange = data?.previousRange ?? null;
  const previous = useQuery({
    queryKey: ['earnings', walletAddress?.toLowerCase() ?? null, previousRange, tz],
    queryFn: () => getEarnings(previousRange!, tz),
    enabled: signedIn && compare && !!previousRange,
    staleTime: 60_000,
  });

  const openSource = (s: EarningSource) => {
    setSource(s);
    setTab('transactions');
  };
  const exportCsv = async () => {
    setExporting(true);
    try {
      await downloadEarningsCsv(range, tz, tab === 'transactions' ? source : null);
    } catch {
      toast.error(t('earnings.exportFailed', "Couldn't download the CSV"));
    } finally {
      setExporting(false);
    }
  };

  const tabs = [
    { id: 'overview' as const, label: t('earnings.tabOverview', 'Overview') },
    { id: 'sources' as const, label: t('earnings.tabSources', 'Sources') },
    { id: 'posts' as const, label: t('earnings.tabPosts', 'Posts') },
    { id: 'transactions' as const, label: t('earnings.tabTransactions', 'Transactions') },
    { id: 'audience' as const, label: t('postStats.audience', 'Audience') },
  ];

  return (
    <div className="min-h-screen">
      <SEOHead
        title={t('earnings.seoTitle', 'Your earnings: every source, fees and net | Riftn')}
        description={t('earnings.seoDescription', 'See what you earned on Riftn from tips, pay-per-view, subscriptions, ads, fractions, Shop and more, after fees, with a CSV of every payment.')}
        image="https://riftn.com/og/stats.jpg"
        url="https://riftn.com/app/earnings"
        noindex
      />
      <div className="mx-auto max-w-3xl">
        <PageIsland
          back
          onBack={() => navigate(-1)}
          backFallback="/app"
          icon="stats"
          title={t('earnings.title', 'Earnings')}
          subtitle={t('earnings.subtitle', 'Money you earned')}
          tabs={signedIn ? <PageTabs value={tab} onChange={setTab} tabs={tabs} /> : undefined}
        />
        <PageBody>
          <div className="flex flex-col gap-3" data-earnings-page>
            {!signedIn ? (
              <PageSection>
                <PageEmpty
                  icon="stats"
                  title={t('earnings.signIn', 'Sign in to see your earnings')}
                  action={<KitButton onClick={() => void connect()}>{t('myWeek.signInAction', 'Sign in')}</KitButton>}
                />
              </PageSection>
            ) : tab === 'audience' ? (
              <Audience tz={tz} />
            ) : (
              <>
                <div className="flex flex-col gap-2">
                  <div className="-mx-1 overflow-x-auto px-1 pb-1">
                    <PageTabs size="sm" value={preset} onChange={setPreset} tabs={PRESETS.map((p) => ({ id: p, label: presetLabel(t, p) }))} />
                  </div>
                  {preset === 'custom' ? (
                    <DateRangeInputs value={custom} onChange={setCustom} max={localDay(new Date())} />
                  ) : null}
                  <div className="flex items-center justify-between gap-3">
                    <p className="min-w-0 truncate text-[12px] text-zinc-400">
                      {data?.previousRange
                        ? t('earnings.comparedWith', { defaultValue: 'Compared with {{from}} – {{to}}', from: shortDay(data.previousRange.from, locale), to: shortDay(data.previousRange.to, locale) })
                        : data?.range.all ? t('earnings.sinceStart', 'Everything since your first payment') : ''}
                    </p>
                    <KitButton variant="quiet" onClick={() => void exportCsv()} disabled={exporting || !data} className="shrink-0">
                      {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : t('earnings.downloadCsv', 'Download CSV')}
                    </KitButton>
                  </div>
                </div>
                {isLoading ? (
                  <div data-page-loading className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-zinc-500" /></div>
                ) : isError || !data ? (
                  <PageSection>
                    <PageEmpty
                      icon="stats"
                      title={t('earnings.loadFailed', "Couldn't load your earnings")}
                      action={<KitButton variant="quiet" onClick={() => void refetch()}>{t('common.retry', 'Retry')}</KitButton>}
                    />
                  </PageSection>
                ) : tab === 'overview' ? (
                  <Overview data={data} previous={previous.data ?? null} compare={compare} onCompare={setCompare} onSource={openSource} />
                ) : tab === 'sources' ? (
                  <Sources data={data} onSource={openSource} />
                ) : tab === 'posts' ? (
                  <Posts data={data} />
                ) : (
                  <Transactions range={range} tz={tz} source={source} setSource={setSource} />
                )}
                {data?.truncated ? (
                  <p className="text-center text-[12px] text-zinc-400">{t('earnings.truncated', 'Showing the latest 20K payments. Pick a shorter range for the rest.')}</p>
                ) : null}
                <p className="px-1 text-[12px] leading-snug text-zinc-400">
                  {t('earnings.howCounted', 'Counted from your payment history: transfers, refunds, deposits and staking are not earnings. Amounts are in Tokens; the CSV has every payment to 6 decimals.')}{' '}
                  <Link to="/app/week" className="font-semibold text-white">{t('earnings.viewsLink', 'Views and likes: Your week')}</Link>
                </p>
              </>
            )}
          </div>
        </PageBody>
      </div>
    </div>
  );
}
