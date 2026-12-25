/**
 * Earnings
 * ========
 * `/app/earnings` (Money > Earnings in the menu): the money you earned, from
 * every source, over any range. Gross, Riftn's fee, what went to your posts'
 * fraction holders, and net, per source, per day or month, per post and per
 * payment, with a CSV of every row. Same screen as the app's EarningsScreen,
 * from /api/earnings.
 *
 * Overview opens with the graph (best posts pinned on it), what stood out, a
 * month calendar and the top posts; the statement figures follow.
 *
 * Views and likes stay on Your week (/app/week), linked from here.
 * Personal, so it is noindex; the share card is the Stats one.
 */
import { Fragment, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { LoadsAhead } from '@/components/app/LoadsAhead';
import { EarningsComparison } from '@/components/app/command-centre/EarningsComparison';
import { EngagementChart } from '@/components/app/command-centre/EngagementChart';
import { StatsBar } from '@/components/app/command-centre/StatsBar';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Info, Loader2 } from 'lucide-react';
import { SEOHead } from '@/components/SEOHead';
import { KitButton, PageBody, PageEmpty, PageIsland, PageRowsLoading, PageSection, PageTabs } from '@/components/app/page-kit/PageKit';
import { FractionThumb } from '@/components/app/fractions/FractionThumb';
import { TokenAmount } from '@/components/app/DhbAmount';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { useAuth } from '@/contexts/AuthContext';
import { formatCount } from '@/lib/format-count';
import { tokensWord } from '@/lib/token-label';
import { earningPostLink } from '@/lib/earning-post-link';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { ChartChange, CompareToggle, DateRangeInputs, TrendChart } from '@/components/app/charts/TrendChart';
import {
  EARNING_SOURCES,
  downloadEarningsCsv,
  getEarnings,
  getEarningsTransactions,
  filterSources,
  type EarningFilter,
  type EarningSource,
  type EarningsRangeQuery,
  type EarningsSummary,
  type EarningsAffiliate,
  type EarningsTx,
} from '@/lib/api/dehub/earnings';
import { getMyAudience } from '@/lib/api/dehub/post-stats';
import { AudienceWeeks } from '@/components/app/post-stats/AudienceWeeks';
import { personName, personHandle, shortWallet } from '@/lib/person-name';
import { DayRow, EarningsCalendar, StoodOut, TopPosts, UsualKey, chartPins, useSwings } from '@/components/app/earnings/EarningsHighlights';
import { SupportersTab, TippersOverview } from '@/components/app/earnings/Supporters';
import { InsightsTab } from '@/components/app/earnings/InsightsTab';
import { monthRange } from '@/lib/earnings-insights';

type Preset = 'today' | 'yesterday' | '7' | '30' | '90' | 'month' | 'year' | 'all' | 'custom';
const PRESETS: Preset[] = ['today', 'yesterday', '7', '30', '90', 'month', 'year', 'all', 'custom'];
type Tab = 'overview' | 'supporters' | 'insights' | 'sources' | 'posts' | 'transactions' | 'audience' | 'compare';
const TABS: readonly Tab[] = ['overview', 'supporters', 'insights', 'sources', 'posts', 'transactions', 'audience', 'compare'];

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

/** The main sources, in the order they stack in the day chart and list. */
const CHART_SOURCES: EarningSource[] = ['tips', 'fractionSales', 'fractionShares', 'affiliate', 'ppv'];

/**
 * Earned per day or month as bars, each bar stacked by source (tips, fraction
 * sales, fraction holdings, affiliate, pay-per-view, then everything else), with
 * the legend beside it. The period before, when asked for, is a dashed line.
 */
function Chart({ data, previous, locale }: { data: EarningsSummary; previous: EarningsSummary | null; locale: string }) {
  const { t } = useTranslation();
  const max = Math.max(0, ...data.buckets.map((b) => b.gross), ...(previous?.buckets.map((b) => b.gross) ?? []));
  if (max <= 0) {
    return <p className="py-6 text-center text-[13px] text-zinc-400">{t('earnings.chartEmpty', 'Nothing earned in this range yet.')}</p>;
  }
  const month = data.granularity === 'month';
  // Lined up bucket by bucket; the two ranges are the same length.
  const prev = previous && previous.granularity === data.granularity ? previous.buckets.slice(-data.buckets.length) : null;
  const split = (b: EarningsSummary['buckets'][number]) => {
    const main = CHART_SOURCES.map((src) => b.sources?.[src] ?? 0);
    return [...main, Math.max(0, b.gross - main.reduce((a, v) => a + v, 0))];
  };
  return (
    <TrendChart
      kind="bars"
      height={140}
      label={month ? t('earnings.byMonthSources', 'Earned per month, by source') : t('earnings.byDaySources', 'Earned per day, by source')}
      format={(n) => money(n, locale)}
      parts={[...CHART_SOURCES.map((src) => sourceLabel(t, src)), t('earnings.otherSources', 'Other')]}
      points={data.buckets.map((b) => ({ tick: bucketLabel(b.key, month, locale), title: bucketLabel(b.key, month, locale, true), values: split(b) }))}
      previous={prev ? prev.map((b) => b.gross) : null}
      previousTitles={prev ? prev.map((b) => bucketLabel(b.key, month, locale, true)) : undefined}
    />
  );
}

/** Solid fill faded with opacity, so light themes (which repaint bg-white as ink) keep the steps. */
const SHADES = ['bg-white', 'bg-white opacity-70', 'bg-white opacity-50', 'bg-white opacity-35', 'bg-white opacity-20'];

function SourceMix({ data, onPick }: { data: EarningsSummary; onPick: (s: EarningSource) => void }) {
  const { t, i18n } = useTranslation();
  const gross = data.totals.gross;
  // The main sources show on every range, at 0 when nothing came in. Affiliate is
  // always there too, so it can be picked on its own before the first referral pays.
  const always: EarningSource[] = ['tips', 'fractionSales', 'fractionShares', 'ppv', 'affiliate'];
  const zero = { gross: 0, fees: 0, holders: 0, net: 0, pending: 0, count: 0, payers: 0 };
  const listed = [
    ...data.sources,
    ...always.filter(src => !data.sources.some(s => s.source === src)).map(source => ({ ...zero, source })),
  ];
  const shown = listed
    .filter(s => s.gross > 0 || always.includes(s.source))
    .sort((a, b) => b.gross - a.gross || always.indexOf(a.source) - always.indexOf(b.source));
  const fraction = (value: number) => gross > 0 ? value / gross : 0;
  return (
    <div>
      <div className="mb-3 flex h-2 gap-0.5 overflow-hidden rounded-full bg-white/10">
        {shown.map((s, i) => <div key={s.source} className={cn('h-full', SHADES[Math.min(i, SHADES.length - 1)])} style={{ width: `${(fraction(s.gross)) * 100}%` }} />)}
      </div>
      <ul className="flex flex-col">
        {shown.map((s, i) => (
          <li key={s.source}>
            <button type="button" onClick={() => onPick(s.source)} className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left text-[14px]">
              <span className="flex min-w-0 items-center gap-2 text-white">
                <i className={cn('block h-2 w-2 shrink-0 rounded-full', SHADES[Math.min(i, SHADES.length - 1)])} />
                <span className="truncate">{sourceLabel(t, s.source)}</span>
                <span className="shrink-0 text-[12px] text-zinc-400">{Math.round((fraction(s.gross)) * 100)}%</span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums text-white">{money(s.gross, i18n.language)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Money short enough for a calendar cell; the open day has the exact figure. */
const cellMoney = (n: number, locale: string) => (n >= 1000 ? formatCount(n) : n.toLocaleString(locale, { maximumFractionDigits: n < 1 ? 2 : n < 10 ? 1 : 0 }));

const bucketPost = (b: EarningsSummary['buckets'][number]) => (b.top?.post && !b.top.post.deleted ? b.top.post : null);

/** Net earned as a line, with the posts behind the best days standing on it. */
function HeroChart({ data, previous, locale }: { data: EarningsSummary; previous: EarningsSummary | null; locale: string }) {
  const { t } = useTranslation();
  const month = data.granularity === 'month';
  const { marks, usual } = useSwings(month ? [] : data.buckets.map((b) => ({ date: b.key, value: b.net, post: bucketPost(b) })));
  if (data.buckets.length < 3 || !data.buckets.some((b) => b.net > 0)) return null;
  const prev = previous && previous.granularity === data.granularity ? previous.buckets.slice(-data.buckets.length) : null;
  return (
    <div className="mt-2">
      <TrendChart
        height={190}
        label={t('earnings.netEarned', 'Net earned')}
        format={(n) => money(n, locale)}
        parts={[t('earnings.netEarned', 'Net earned')]}
        points={data.buckets.map((b) => ({ tick: bucketLabel(b.key, month, locale), title: bucketLabel(b.key, month, locale, true), values: [b.net] }))}
        previous={prev ? prev.map((b) => b.net) : null}
        previousTitles={prev ? prev.map((b) => bucketLabel(b.key, month, locale, true)) : undefined}
        pins={chartPins(data.buckets.map((b) => ({ value: b.net, post: bucketPost(b) })))}
        marks={marks}
        usual={usual}
      />
      {usual ? <UsualKey /> : null}
    </div>
  );
}

/** What one day's money came from: a line per source, with the post behind most of it. */
function EarningsDay({ day, tz, locale }: { day: string; tz: string; locale: string }) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const range = { from: day, to: day };
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['earnings', walletAddress?.toLowerCase() ?? null, range, tz],
    queryFn: () => getEarnings(range, tz),
    staleTime: 60_000,
  });
  if (isLoading) return <PageRowsLoading />;
  if (isError || !data) return <KitButton variant="quiet" onClick={() => void refetch()}>{t('common.retry', 'Retry')}</KitButton>;
  return (
    <ul>
      {data.sources.filter((s) => s.gross > 0).sort((a, b) => b.net - a.net).map((s) => {
        const top = data.topContent
          .filter((c) => (c.sources[s.source] ?? 0) > 0 && c.post && !c.post.deleted)
          .sort((a, b) => (b.sources[s.source] ?? 0) - (a.sources[s.source] ?? 0))[0]?.post ?? null;
        return (
          <DayRow
            key={s.source}
            post={top}
            title={sourceLabel(t, s.source)}
            sub={[t('earnings.payments', { defaultValue: '{{n}} payments', n: formatCount(s.count) }), top?.name?.trim()].filter(Boolean).join(' · ')}
            value={money(s.net, locale)}
            to={top ? `/app/post/${top.tokenId}` : undefined}
          />
        );
      })}
    </ul>
  );
}

/** The month calendar keeps its own month, whatever range the page shows. */
function Calendar({ tz, since, locale }: { tz: string; since: string | null; locale: string }) {
  const { walletAddress } = useAuth();
  const today = localDay(new Date());
  const [month, setMonth] = useState(today.slice(0, 7));
  const range = monthRange(month, today);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['earnings', walletAddress?.toLowerCase() ?? null, range, tz],
    queryFn: () => getEarnings(range, tz),
    staleTime: 60_000,
  });
  return (
    <EarningsCalendar
      month={month}
      onMonth={setMonth}
      today={today}
      firstMonth={since?.slice(0, 7)}
      days={data?.buckets.map((b) => ({ date: b.key, value: b.net, post: bucketPost(b) }))}
      loading={isLoading}
      failed={isError}
      onRetry={() => void refetch()}
      format={(n) => money(n, locale)}
      formatCell={(n) => cellMoney(n, locale)}
      renderDay={(d) => <EarningsDay day={d.date} tz={tz} locale={locale} />}
    />
  );
}

function Overview({ data, previous, compare, onCompare, onSource, tz }: {
  data: EarningsSummary;
  tz: string;
  /** The period before, fetched only while comparing. */
  previous: EarningsSummary | null;
  compare: boolean;
  onCompare: (on: boolean) => void;
  onSource: (s: EarningSource) => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language || 'en';
  const perDay = data.range.days > 0 ? data.totals.net / data.range.days : 0;
  return (
    <>
      <PageSection>
        <p className="text-[12px] font-semibold text-zinc-400">{t('earnings.netEarned', 'Net earned')}</p>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <TokenAmount amount={money(data.totals.net, locale)} coinClassName="h-6 w-6" className="text-[30px] font-bold leading-9 tabular-nums text-white" />
          <ChartChange now={data.totals.net} before={data.previous?.net} format={(n) => money(n, locale)} />
        </div>
        <HeroChart data={data} previous={compare ? previous : null} locale={locale} />
      </PageSection>
      <TippersOverview onAll={() => onSource('tips')} />
      {data.granularity === 'day' ? (
        <StoodOut
          days={data.buckets.map((b) => ({ date: b.key, value: b.net, post: bucketPost(b) }))}
          hours={data.payHours}
          hoursOf="pay"
          format={(n) => money(n, locale)}
        />
      ) : null}
      <Calendar tz={tz} since={data.lifetime.since} locale={locale} />
      <TopPosts
        title={t('earningsView.topEarned', 'Posts that earned the most')}
        posts={data.topContent.filter((c) => !c.post?.deleted).map((c) => ({
          tokenId: c.tokenId, name: c.post?.name, postType: c.post?.postType, value: c.net,
          to: c.post?.mine ? `/app/post/${c.tokenId}/info?tab=earnings` : `/app/post/${c.tokenId}`,
        }))}
        format={(n) => money(n, locale)}
      />
      <PageSection title={t('earningsView.breakdown', 'Breakdown')}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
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
      <PageSection title={t('earnings.whereFrom', 'Where it came from')}>
        <SourceMix data={data} onPick={onSource} />
      </PageSection>
      <PageSection
        title={data.granularity === 'month' ? t('earnings.byMonthSources', 'Earned per month, by source') : t('earnings.byDaySources', 'Earned per day, by source')}
        action={data.previousRange ? <CompareToggle on={compare} onChange={onCompare} /> : undefined}
      >
        <Chart data={data} previous={compare ? previous : null} locale={locale} />
      </PageSection>
    </>
  );
}

function Sources({ data, onSource }: { data: EarningsSummary; onSource: (s: EarningSource) => void }) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language || 'en';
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
  const locale = i18n.language || 'en';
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

/** "@nick got a tip": the move behind an affiliate payment, in one line. */
function affiliateMove(t: TFunction, aff: EarningsAffiliate): string {
  const name = personHandle(aff.payer, personName(aff.payer) || shortWallet(aff.payer.address));
  switch (aff.kind) {
    case 'tip': return t('earnings.affTip', { defaultValue: '{{name}} got a tip', name });
    case 'ppv': return t('earnings.affPpv', { defaultValue: '{{name}} got a pay-per-view unlock', name });
    case 'arcade': return t('earnings.affArcade', { defaultValue: '{{name}} got an arcade payment', name });
    case 'book': return t('earnings.affBook', { defaultValue: '{{name}} sold a book chapter', name });
    case 'agent': return t('earnings.affAgent', { defaultValue: '{{name}} paid an agent fee', name });
    default: return t('earnings.affOther', { defaultValue: 'A payment by {{name}}', name });
  }
}

function TxRow({ tx }: { tx: EarningsTx }) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language || 'en';
  const [open, setOpen] = useState(false);
  const aff = tx.affiliate ?? null;
  const link = earningPostLink(tx);
  const who = tx.from ? personHandle(tx.from, personName(tx.from)) : null;
  const what = aff
    ? [affiliateMove(t, aff), aff.post?.name].filter(Boolean).join(' · ')
    : [tx.post?.name || tx.note, who].filter(Boolean).join(' · ');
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
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 px-4 pb-3 text-[12.5px] [&>dt]:whitespace-nowrap">
          <dt className="text-zinc-400">{t('earnings.gross', 'Gross')}</dt><dd className="text-right tabular-nums text-white">{money(tx.gross, locale)}</dd>
          {/* An affiliate payment has no fee or holder cut of its own; the fee
              it was cut from is shown below instead of two zero rows. */}
          {aff ? null : (
            <>
              <dt className="text-zinc-400">{t('earnings.fees', 'Riftn fees')}</dt><dd className="text-right tabular-nums text-white">{tx.fee ? '−' : ''}{money(tx.fee, locale)}</dd>
              <dt className="text-zinc-400">{t('earnings.holders', 'To fraction holders')}</dt><dd className="text-right tabular-nums text-white">{tx.holders ? '−' : ''}{money(tx.holders, locale)}</dd>
            </>
          )}
          <dt className="text-zinc-400">{t('earnings.net', 'Net')}</dt><dd className="text-right font-semibold tabular-nums text-white">{money(tx.net, locale)}</dd>
          {aff ? (
            <>
              <dt className="text-zinc-400">{t('earnings.affFrom', 'From')}</dt>
              <dd className="truncate text-right text-white">{affiliateMove(t, aff)}</dd>
              {aff.post ? (
                <>
                  <dt className="text-zinc-400">{t('earnings.affPost', 'Post')}</dt>
                  <dd className="truncate text-right text-white">{aff.post.name || `#${aff.post.tokenId}`}</dd>
                </>
              ) : null}
              <dt className="text-zinc-400">{t('earnings.affFee', "Riftn's fee")}</dt>
              <dd className="text-right tabular-nums text-white">{money(aff.fee, locale)}</dd>
              <dt className="text-zinc-400">{t('earnings.affShare', 'Your share')}</dt>
              <dd className="text-right tabular-nums text-white">
                {aff.tier === 1
                  ? t('earnings.affShareL1', { defaultValue: '{{pct}}% (you invited them)', pct: aff.ratePct })
                  : t('earnings.affShareL2', { defaultValue: '{{pct}}% (invited by someone you invited)', pct: aff.ratePct })}
              </dd>
            </>
          ) : null}
          <dt className="text-zinc-400">{t('earnings.paidTo', 'Paid to')}</dt>
          <dd className="text-right text-white">{tx.paidTo === 'wallet' ? t('earnings.paidWallet', 'Your wallet') : t('earnings.paidBalance', 'Your tokens balance')}</dd>
          <dt className="text-zinc-400">{t('earnings.reference', 'Reference')}</dt><dd className="truncate text-right font-mono text-[11px] text-zinc-300" title={tx.id}>{tx.id}</dd>
          {link ? (
            <>
              <dt className="sr-only">{t('earnings.affPost', 'Post')}</dt>
              <dd className="col-span-2">
                <Link to={link.to} data-earning-view-post className="inline-flex min-h-[32px] items-center font-semibold text-white underline underline-offset-2">
                  {link.kind === 'post' ? t('earnings.viewPost', 'View post') : t('earnings.viewSale', 'View fraction sale')}
                </Link>
              </dd>
            </>
          ) : null}
        </dl>
      ) : null}
    </li>
  );
}

/** The Transactions chips: the six the page is read by, then the rarer ones. */
const TX_FILTERS = ['tips', 'ppv', 'subscriptions', 'ads', 'fractions', 'affiliate', 'shop', 'bounties', 'storage', 'rewards'] as const satisfies readonly EarningFilter[];
const BREAKDOWN: EarningFilter[] = ['tips', 'ppv', 'subscriptions', 'ads', 'fractions', 'affiliate'];
/** Distinct hues so the pie reads without the legend; same order as BREAKDOWN, then Other. */
const PIE = ['#60a5fa', '#f472b6', '#a78bfa', '#fbbf24', '#34d399', '#fb923c', '#a1a1aa'];

function filterLabel(t: TFunction, f: EarningFilter): string {
  return f === 'fractions' ? t('earnings.srcFractions', 'Fractions') : sourceLabel(t, f);
}

/** What one category covers: the chip's hover text, and a line under the chips once it is picked. */
function filterHint(t: TFunction, f: EarningFilter): string {
  switch (f) {
    case 'tips': return t('earnings.hintTips', 'Tips people sent on your posts, lives and profile.');
    case 'ppv': return t('earnings.hintPpv', 'People who paid to unlock your pay-per-view posts.');
    case 'subscriptions': return t('earnings.hintSubscriptions', 'People who subscribe to you.');
    case 'ads': return t('earnings.hintAds', 'Your share of the ads shown on your posts.');
    case 'fractions': case 'fractionSales': case 'fractionShares': return t('earnings.hintFractions', 'Fractions you sold, and your share of what the ones you hold earn.');
    case 'affiliate': return t('earnings.hintAffiliate', 'What you earn from people you invited.');
    case 'shop': return t('earnings.hintShop', 'Orders from your shop.');
    case 'bounties': return t('earnings.hintBounties', 'Bounties you were paid for.');
    case 'storage': return t('earnings.hintStorage', 'Rewards for running a storage node.');
    default: return t('earnings.hintRewards', 'Other rewards Riftn paid you.');
  }
}

/** Filled slice from `from` to `to` (0-1, clockwise from 12) on a 42x42 box. */
export function pieSlice(from: number, to: number): string {
  // A full circle has no arc between its two ends, so it stops a hair short.
  const end = Math.min(to, from + 0.9999);
  const at = (f: number) => {
    const a = 2 * Math.PI * f - Math.PI / 2;
    return `${(21 + 20 * Math.cos(a)).toFixed(3)} ${(21 + 20 * Math.sin(a)).toFixed(3)}`;
  };
  return `M21 21L${at(from)}A20 20 0 ${end - from > 0.5 ? 1 : 0} 1 ${at(end)}Z`;
}

const BREAKDOWN_GRID = 'grid w-full grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.1fr)] items-center gap-x-3 text-left';

/** What the Fractions line is made of: sold fractions, and shares paid on the ones you hold. */
function FractionsDetail({ sales, held }: { sales: { gross: number; count: number }; held: { gross: number; count: number } }) {
  const { t, i18n } = useTranslation();
  return (
    <div className={cn(BREAKDOWN_GRID, 'gap-y-1.5 text-[12.5px]')} data-fractions-detail>
      <span />
      <span className="truncate text-zinc-400">{t('earnings.colPayments', 'Payments')}</span>
      <span className="truncate text-zinc-400">{tokensWord()}</span>
      {([[t('earnings.srcFractionSales', 'Fraction sales'), sales], [t('earnings.srcFractionShares', 'Fractions you hold'), held]] as const).map(([label, row]) => (
        <Fragment key={label}>
          <span className="text-white">{label}</span>
          <span className="tabular-nums text-white">{formatCount(row.count)}</span>
          <span className="truncate tabular-nums text-white">{money(row.gross, i18n.language)}</span>
        </Fragment>
      ))}
    </div>
  );
}

/** One line per category: how many payments and how much, in two left-aligned columns, beside a filled pie. */
function Breakdown({ summary, onPick }: { summary: EarningsSummary; onPick: (f: EarningFilter) => void }) {
  const { t, i18n } = useTranslation();
  const [detail, setDetail] = useState(false);
  const fractionsRow = useRef<HTMLLIElement>(null);
  const pressedWith = useRef('');
  const by = new Map(summary.sources.map((s) => [s.source, s]));
  const sum = (srcs: readonly EarningSource[]) => srcs.reduce((a, s) => ({ gross: a.gross + (by.get(s)?.gross ?? 0), count: a.count + (by.get(s)?.count ?? 0) }), { gross: 0, count: 0 });
  const rows = BREAKDOWN.map((f) => ({ id: f as EarningFilter | 'other', ...sum(filterSources(f)!) }));
  const named = new Set(BREAKDOWN.flatMap((f) => filterSources(f)!));
  const other = sum(summary.sources.map((s) => s.source).filter((s) => !named.has(s)));
  if (other.gross > 0 || other.count > 0) rows.push({ id: 'other', ...other });
  const total = rows.reduce((a, r) => a + Math.max(0, r.gross), 0);
  const payments = rows.reduce((a, r) => a + r.count, 0);
  let start = 0;
  const slices = rows.map((r) => {
    const from = start;
    if (total > 0) start += Math.max(0, r.gross) / total;
    return { from, to: start };
  });
  const hover = (on: boolean) => (e: React.PointerEvent) => { if (e.pointerType === 'mouse') setDetail(on); };
  return (
    <div className="flex flex-col gap-4 px-4 pt-4 sm:flex-row sm:items-center sm:gap-6" data-earnings-breakdown>
      <div className="min-w-0 flex-1">
        <div className={cn(BREAKDOWN_GRID, 'min-h-[28px] text-[12px] font-semibold text-zinc-400')}>
          <span />
          <span className="truncate">{t('earnings.colPayments', 'Payments')}</span>
          <span className="truncate">{tokensWord()}</span>
        </div>
        <ul className="flex flex-col">
          {rows.map((r, i) => {
            const fractions = r.id === 'fractions' && r.count > 0;
            const line = (
              <li key={r.id} ref={fractions ? fractionsRow : undefined} onPointerEnter={fractions ? hover(true) : undefined} onPointerLeave={fractions ? hover(false) : undefined}>
                <button
                  type="button"
                  disabled={r.id === 'other'}
                  // A mouse sees the split on hover and clicks through to the list. A
                  // finger or key has no hover, so there the row opens the split.
                  onPointerDown={(e) => { pressedWith.current = e.pointerType; }}
                  onClick={() => {
                    const mouse = pressedWith.current === 'mouse';
                    pressedWith.current = '';
                    if (fractions && !mouse) setDetail((v) => !v);
                    else if (r.id !== 'other') onPick(r.id);
                  }}
                  aria-expanded={fractions ? detail : undefined}
                  className={cn(BREAKDOWN_GRID, 'min-h-[36px] text-[13px]')}
                >
                  <span className="flex min-w-0 items-center gap-2 text-white">
                    <i className="block h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: PIE[i] }} />
                    <span className="truncate">{r.id === 'other' ? t('earnings.srcOther', 'Other') : filterLabel(t, r.id)}</span>
                    {fractions ? <Info className="h-3.5 w-3.5 shrink-0 text-zinc-400" aria-hidden /> : null}
                  </span>
                  <span className="tabular-nums text-white">{formatCount(r.count)}</span>
                  <span className="truncate tabular-nums text-white">{money(r.gross, i18n.language)}</span>
                </button>
              </li>
            );
            if (!fractions) return line;
            return (
              <Popover key={r.id} open={detail} onOpenChange={setDetail}>
                <PopoverAnchor asChild>{line}</PopoverAnchor>
                <PopoverContent
                  align="start"
                  side="top"
                  className="pointer-events-none w-[min(340px,calc(100vw-32px))] p-3"
                  onOpenAutoFocus={(e) => e.preventDefault()}
                  onPointerDownOutside={(e) => { if (fractionsRow.current?.contains(e.target as Node)) e.preventDefault(); }}
                >
                  <FractionsDetail sales={sum(['fractionSales'])} held={sum(['fractionShares'])} />
                </PopoverContent>
              </Popover>
            );
          })}
          <li className={cn(BREAKDOWN_GRID, 'min-h-[36px] border-t border-white/10 text-[13px] font-semibold text-white')}>
            <span className="truncate">{t('earnings.breakdownTotal', 'Total')}</span>
            <span className="tabular-nums">{formatCount(payments)}</span>
            <span className="truncate tabular-nums">{money(total, i18n.language)}</span>
          </li>
        </ul>
      </div>
      <svg viewBox="0 0 42 42" className="h-32 w-32 shrink-0 self-center sm:h-36 sm:w-36" role="img" aria-label={t('earnings.pieLabel', 'Share of earnings by category')}>
        <circle cx="21" cy="21" r="20" fill="rgba(255,255,255,0.1)" />
        {slices.map((s, i) => s.to > s.from ? <path key={rows[i].id} d={pieSlice(s.from, s.to)} fill={PIE[i]} /> : null)}
      </svg>
    </div>
  );
}

function Transactions({ range, tz, source, setSource, summary }: { range: EarningsRangeQuery; tz: string; source: EarningFilter | null; setSource: (s: EarningFilter | null) => void; summary: EarningsSummary }) {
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
      {!source && !query ? <Breakdown summary={summary} onPick={setSource} /> : null}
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
        {/* Every type stays in view: the row wraps instead of scrolling sideways. */}
        <div className="pb-1">
          <PageTabs
            size="sm"
            className="flex-wrap overflow-visible"
            value={source === 'fractionSales' || source === 'fractionShares' ? 'fractions' : source ?? 'all'}
            onChange={(id) => setSource(id === 'all' ? null : (id as EarningFilter))}
            tabs={[{ id: 'all', label: t('earnings.allSourcesShort', 'All') }, ...TX_FILTERS.map((f) => ({ id: f, label: filterLabel(t, f), hint: filterHint(t, f) }))]}
          />
        </div>
        {source ? <p className="text-[13px] text-zinc-300" data-earning-hint>{filterHint(t, source)}</p> : null}
        {source || query ? <p className="text-[12px] text-zinc-400">{t('earnings.txCount', { defaultValue: '{{n}} payments', n: formatCount(total) })}</p> : null}
      </div>
      {list.isLoading ? (
        <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-zinc-500" /></div>
      ) : list.isLoadingError ? (
        <div className="px-4 pb-4"><KitButton variant="quiet" onClick={() => void list.refetch()}>{t('common.retry', 'Retry')}</KitButton></div>
      ) : items.length ? (
        <ul className="mt-2 flex flex-col">{items.map((tx) => <TxRow key={tx.id} tx={tx} />)}</ul>
      ) : (
        <p className="px-4 py-8 text-center text-[13px] text-zinc-400">{t('earnings.txEmpty', 'No payments match.')}</p>
      )}
      {list.hasNextPage ? (
        <LoadsAhead className="px-4 pb-4 pt-2" onReach={list.fetchNextPage} busy={list.isFetchingNextPage || list.isFetchNextPageError}>
          <KitButton variant="quiet" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
            {t('earnings.loadMore', 'Load more')}
          </KitButton>
        </LoadsAhead>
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
        <PageRowsLoading rows={3} />
      ) : (
        <AudienceWeeks data={q.data} failed={q.isError} onRetry={() => void q.refetch()} />
      )}
    </PageSection>
  );
}

export default function EarningsPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { walletAddress, connect } = useAuth();
  const signedIn = !!walletAddress;
  const tz = useMemo(deviceTimeZone, []);
  const [params] = useSearchParams();
  const linkedTab = params.get('tab') as Tab | null;
  const [tab, setTab] = useState<Tab>(linkedTab && TABS.includes(linkedTab) ? linkedTab : 'overview');
  const [preset, setPreset] = useState<Preset>('30');
  const [custom, setCustom] = useState({ from: daysAgo(29), to: localDay(new Date()) });
  const [source, setSource] = useState<EarningFilter | null>(null);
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
    { id: 'supporters' as const, label: t('supporters.tab', 'Supporters') },
    { id: 'insights' as const, label: t('earningsInsights.tab', 'Insights') },
    { id: 'sources' as const, label: t('earnings.tabSources', 'Sources') },
    { id: 'posts' as const, label: t('earnings.tabPosts', 'Posts') },
    { id: 'transactions' as const, label: t('earnings.tabTransactions', 'Transactions') },
    { id: 'audience' as const, label: t('postStats.audience', 'Audience') },
    { id: 'compare' as const, label: t('earnings.tabCompare', 'Compare') },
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
            ) : tab === 'supporters' ? (
              <SupportersTab />
            ) : tab === 'insights' ? (
              <InsightsTab tz={tz} />
            ) : tab === 'audience' ? (
              <>
                <Audience tz={tz} />
                <EngagementChart />
                <StatsBar />
              </>
            ) : tab === 'compare' ? (
              <EarningsComparison />
            ) : (
              <>
                <div className="flex flex-col gap-2">
                  <div className="-mx-1 overflow-x-auto px-1 pb-1">
                    <PageTabs size="sm" value={preset} onChange={setPreset} tabs={PRESETS.map((p) => ({ id: p, label: presetLabel(t, p) }))} />
                  </div>
                  {preset === 'custom' ? (
                    <DateRangeInputs value={custom} onChange={setCustom} max={localDay(new Date())} />
                  ) : null}
                  {data?.previousRange || data?.range.all ? (
                    <p className="min-w-0 truncate text-[12px] text-zinc-400">
                      {data?.previousRange
                        ? t('earnings.comparedWith', { defaultValue: 'Compared with {{from}} – {{to}}', from: shortDay(data.previousRange.from, i18n.language), to: shortDay(data.previousRange.to, i18n.language) })
                        : t('earnings.sinceStart', 'Everything since your first payment')}
                    </p>
                  ) : null}
                </div>
                {isLoading ? (
                  <PageSection><PageRowsLoading /></PageSection>
                ) : isError || !data ? (
                  <PageSection>
                    <PageEmpty
                      icon="stats"
                      title={t('earnings.loadFailed', "Couldn't load your earnings")}
                      action={<KitButton variant="quiet" onClick={() => void refetch()}>{t('common.retry', 'Retry')}</KitButton>}
                    />
                  </PageSection>
                ) : tab === 'overview' ? (
                  <Overview data={data} previous={previous.data ?? null} compare={compare} onCompare={setCompare} onSource={openSource} tz={tz} />
                ) : tab === 'sources' ? (
                  <Sources data={data} onSource={openSource} />
                ) : tab === 'posts' ? (
                  <Posts data={data} />
                ) : (
                  <Transactions range={range} tz={tz} source={source} setSource={setSource} summary={data} />
                )}
                {data?.truncated ? (
                  <p className="text-center text-[12px] text-zinc-400">{t('earnings.truncated', 'Showing the latest 20K payments. Pick a shorter range for the rest.')}</p>
                ) : null}
                <p className="px-1 text-[12px] leading-snug text-zinc-400">
                  {t('earnings.howCounted', 'Counted from your payment history: transfers, refunds, deposits and staking are not earnings. Amounts are in Tokens; the CSV has every payment to 6 decimals.')}{' '}
                  <Link to="/app/week" className="font-semibold text-white">{t('earnings.viewsLink', 'Views and likes: Your week')}</Link>
                </p>
                {/* The spreadsheet export sits under the note that describes it,
                    not above the content where it pushed everything down. */}
                {data ? (
                  <div className="px-1">
                    <KitButton variant="quiet" onClick={() => void exportCsv()} disabled={exporting}>
                      {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : t('earnings.downloadCsv', 'Download CSV')}
                    </KitButton>
                  </div>
                ) : null}
              </>
            )}
          </div>
        </PageBody>
      </div>
    </div>
  );
}
