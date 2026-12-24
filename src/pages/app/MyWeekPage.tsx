/**
 * Views, likes and tips
 * =====================
 * `/app/week` (linked from Earnings): what your posts got over 7, 30 or 90
 * days against the same days before, with the best posts pinned on the graph,
 * what stood out, a month calendar and the top posts. Same page as the app's
 * MyWeekScreen (Earnings on iPhone), from /api/post-stats/activity.
 *
 * Personal, so it is noindex; the share card is the Stats one.
 */
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { SEOHead } from '@/components/SEOHead';
import { KitButton, PageBody, PageEmpty, PageIsland, PageRowsLoading, PageSection, PageTabs } from '@/components/app/page-kit/PageKit';
import { useAuth } from '@/contexts/AuthContext';
import { TrendChart } from '@/components/app/charts/TrendChart';
import { DayRow, EarningsCalendar, StoodOut, TopPosts, UsualKey, chartPins, useSwings, type HighlightDay } from '@/components/app/earnings/EarningsHighlights';
import { formatCount } from '@/lib/format-count';
import { changeOf } from '@/lib/chart-compare';
import { monthRange } from '@/lib/earnings-insights';
import { getMyActivity, type ActivityPost, type MyActivity } from '@/lib/api/dehub/post-stats';
import { cn } from '@/lib/utils';

type Metric = 'views' | 'likes' | 'tips';
const METRICS: Metric[] = ['views', 'likes', 'tips'];
type Span = '7' | '30' | '90';

/** Written out, not built from a template, so the language packs carry them. */
function metricLabel(t: (key: string, opts: { defaultValue: string }) => string, metric: Metric): string {
  if (metric === 'likes') return t('myWeek.likes', { defaultValue: 'Likes' });
  if (metric === 'tips') return t('myWeek.tips', { defaultValue: 'Tips' });
  return t('myWeek.views', { defaultValue: 'Views' });
}

function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** Money keeps exact numbers. */
function exactAmount(n: number, locale: string): string {
  try {
    return (Math.round(n * 100) / 100).toLocaleString(locale, { maximumFractionDigits: 2 });
  } catch {
    return String(Math.round(n * 100) / 100);
  }
}

const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function lastDays(n: number): { from: string; to: string } {
  const from = new Date();
  from.setDate(from.getDate() - (n - 1));
  return { from: localDay(from), to: localDay(new Date()) };
}

function shortDay(day: string, locale: string, long = false): string {
  try {
    return new Date(`${day}T12:00:00Z`).toLocaleDateString(locale, { ...(long ? { weekday: 'short' } : {}), day: 'numeric', month: 'short', timeZone: 'UTC' });
  } catch {
    return day;
  }
}

/** One number that is also the tab for it. */
function Total({ label, value, sub, now, before, active, onPick }: {
  label: string; value: string; sub?: string; now: number; before: number; active: boolean; onPick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      data-clean-words=""
      onClick={onPick}
      className={cn('flex min-w-0 flex-1 flex-col justify-start border-b-2 pb-2 text-start transition-opacity', active ? 'border-current text-white' : 'border-transparent text-white opacity-70')}
      data-rtl-end=""
    >
      <span className="block truncate text-[12px] font-semibold">{label}</span>
      <span className="block truncate text-[24px] font-bold leading-[30px] tabular-nums">{value}</span>
      <ShortChange now={now} before={before} />
      {sub ? <span className="block truncate text-[12px] tabular-nums">{sub}</span> : null}
    </button>
  );
}

/** "▲ 12%", or New when there was nothing before. */
function ShortChange({ now, before }: { now: number; before: number }) {
  const { t } = useTranslation();
  const c = changeOf(now, before);
  const line = 'block h-[18px] truncate text-[12px] font-semibold leading-[18px] tabular-nums';
  if (!c || (c.pct == null && now <= 0)) return <span className={line} />;
  if (c.pct == null) return <span className={line}>{t('earnings.newThisPeriod')}</span>;
  const pct = Math.round(c.pct);
  if (!pct) return <span className={line}>{t('earnings.same')}</span>;
  return <span className={cn(line, pct > 0 ? 'text-emerald-400' : 'text-red-400')}>{pct > 0 ? '▲' : '▼'} {Math.abs(pct) > 999 ? '999+' : Math.abs(pct)}%</span>;
}

const byId = (data: MyActivity) => new Map(data.posts.map((p) => [p.tokenId, p]));
function highlightDays(data: MyActivity, metric: Metric): HighlightDay[] {
  const posts = byId(data);
  return data.days.map((d) => ({ date: d.date, value: d[metric], post: posts.get(d.top[metric] ?? 0) ?? null }));
}

/** "12 likes, 3 tips": what else the post got, next to the number being read. */
function otherCounts(t: TFunction, p: ActivityPost, metric: Metric): string {
  return METRICS.filter((m) => m !== metric && p[m] > 0).map((m) => `${metricLabel(t, m)}: ${formatCount(p[m])}`).join(' · ');
}

function useActivity(range: { from: string; to: string }, tz: string, enabled = true) {
  const { walletAddress } = useAuth();
  return useQuery({
    queryKey: ['my-activity', walletAddress?.toLowerCase() ?? null, range, tz],
    queryFn: () => getMyActivity(range, tz),
    enabled: enabled && !!walletAddress,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
}

function ActivityDay({ day, metric, tz }: { day: string; metric: Metric; tz: string }) {
  const { t } = useTranslation();
  const { data, isLoading, isError, refetch } = useActivity({ from: day, to: day }, tz);
  if (isLoading) return <PageRowsLoading />;
  if (isError || !data) return <KitButton variant="quiet" onClick={() => void refetch()}>{t('common.retry', { defaultValue: 'Retry' })}</KitButton>;
  return (
    <ul>
      {data.posts.filter((p) => p[metric] > 0).sort((a, b) => b[metric] - a[metric]).slice(0, 5).map((p) => (
        <DayRow
          key={p.tokenId}
          post={p}
          title={p.name || t('fractions.postNumber', { id: p.tokenId })}
          sub={otherCounts(t, p, metric)}
          value={formatCount(p[metric])}
          to={`/app/post/${p.tokenId}`}
        />
      ))}
    </ul>
  );
}

function Calendar({ metric, tz }: { metric: Metric; tz: string }) {
  const today = localDay(new Date());
  const [month, setMonth] = useState(today.slice(0, 7));
  const { data, isLoading, isError, refetch } = useActivity(monthRange(month, today), tz);
  return (
    <EarningsCalendar
      month={month}
      onMonth={setMonth}
      today={today}
      days={data ? highlightDays(data, metric) : undefined}
      loading={isLoading}
      failed={isError}
      onRetry={() => void refetch()}
      format={formatCount}
      formatCell={formatCount}
      renderDay={(d) => <ActivityDay day={d.date} metric={metric} tz={tz} />}
    />
  );
}

export default function MyWeekPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { walletAddress, connect } = useAuth();
  const signedIn = !!walletAddress;
  const [metric, setMetric] = useState<Metric>('views');
  const tz = useMemo(deviceTimeZone, []);
  const locale = i18n.language || 'en';
  const [span, setSpan] = useState<Span>('30');
  const range = useMemo(() => lastDays(Number(span)), [span]);
  const { data, isLoading, isError, refetch } = useActivity(range, tz, signedIn);

  const title = t('myWeek.title', { defaultValue: 'Earnings' });
  const totals = data?.totals;
  const days = data ? highlightDays(data, metric) : [];
  const { marks, usual } = useSwings(days);
  const quiet = !!totals && totals.views + totals.likes + totals.tips === 0;

  return (
    <div className="min-h-screen">
      <SEOHead
        title={t('myWeek.seoTitle', { defaultValue: 'Your week: views, likes and tips | Riftn' })}
        description={t('myWeek.seoDescription', { defaultValue: 'See the views, likes and tips your Riftn posts got this week, day by day, against last week.' })}
        image="https://riftn.com/og/stats.jpg"
        url="https://riftn.com/app/week"
        noindex
      />
      <div className="mx-auto max-w-3xl">
        <PageIsland
          back
          onBack={() => navigate(-1)}
          backFallback="/app"
          icon="stats"
          title={title}
          subtitle={t('earningsView.activity', { defaultValue: 'Views, likes and tips' })}
        />
        <PageBody>
          <div className="flex flex-col gap-3">
            {!signedIn ? (
              <PageSection>
                <PageEmpty
                  icon="stats"
                  title={t('myWeek.signIn', { defaultValue: 'Sign in to see your week' })}
                  action={<KitButton onClick={() => void connect()}>{t('myWeek.signInAction', { defaultValue: 'Sign in' })}</KitButton>}
                />
              </PageSection>
            ) : isLoading ? (
              <PageSection><PageRowsLoading /></PageSection>
            ) : isError || !data ? (
              <PageSection>
                <PageEmpty
                  icon="stats"
                  title={t('earningsView.numbersFailed', { defaultValue: "Couldn't load your numbers" })}
                  action={<KitButton variant="quiet" onClick={() => void refetch()}>{t('common.retry', { defaultValue: 'Retry' })}</KitButton>}
                />
              </PageSection>
            ) : (
              <>
                <PageTabs
                  size="sm"
                  value={span}
                  onChange={setSpan}
                  tabs={[
                    { id: '7', label: t('earnings.last7', '7 days') },
                    { id: '30', label: t('earnings.last30', '30 days') },
                    { id: '90', label: t('earnings.last90', '90 days') },
                  ] satisfies Array<{ id: Span; label: string }>}
                />
                <PageSection>
                  <div className="flex gap-3" role="tablist">
                    {METRICS.map((m) => (
                      <Total
                        key={m}
                        label={metricLabel(t, m)}
                        value={formatCount(data.totals[m])}
                        sub={m === 'tips' && data.totals.tipAmount > 0 ? t('myWeek.tipAmount', { amount: exactAmount(data.totals.tipAmount, locale), defaultValue: '{{amount}} tokens' }) : undefined}
                        now={data.totals[m]}
                        before={data.previous[m]}
                        active={metric === m}
                        onPick={() => setMetric(m)}
                      />
                    ))}
                  </div>
                  {data.totals[metric] > 0 ? (
                    <TrendChart
                      className="mt-3"
                      height={190}
                      label={metricLabel(t, metric)}
                      parts={[metricLabel(t, metric)]}
                      points={days.map((d) => ({ tick: shortDay(d.date, locale), title: shortDay(d.date, locale, true), values: [d.value] }))}
                      previous={data.previous[metric] > 0 ? data.previousDays.map((d) => d[metric]) : null}
                      previousTitles={data.previousDays.map((d) => shortDay(d.date, locale, true))}
                      pins={chartPins(days)}
                      marks={marks}
                      usual={usual}
                    />
                  ) : null}
                  {usual ? <UsualKey /> : null}
                </PageSection>
                <StoodOut days={days} hours={metric === 'views' ? data.viewHours : null} hoursOf="watch" format={formatCount} />
                <Calendar metric={metric} tz={tz} />
                <TopPosts
                  title={t('earningsView.topPosts', { defaultValue: 'Your top posts' })}
                  posts={[...data.posts].sort((a, b) => b[metric] - a[metric]).map((p) => ({ ...p, value: p[metric], to: `/app/post/${p.tokenId}/info` }))}
                  format={formatCount}
                />
                {quiet ? (
                  <PageEmpty
                    title={t('earningsView.quiet', { defaultValue: 'Quiet so far' })}
                    body={t('myWeek.emptyBody', { defaultValue: 'Post something and your views, likes and tips show up here.' })}
                  />
                ) : null}
              </>
            )}
          </div>
        </PageBody>
      </div>
    </div>
  );
}
