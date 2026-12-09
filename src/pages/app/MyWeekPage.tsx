/**
 * Your week
 * =========
 * `/app/week` (Money > Earnings in the menu): views, likes and tips your posts
 * got over the last 7 days, against the week before, with a bar per day.
 * Same page as the app's MyWeekScreen, from /api/post-stats/week.
 *
 * Personal, so it is noindex; the share card is the Stats one.
 */
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { SEOHead } from '@/components/SEOHead';
import { KitButton, PageBody, PageEmpty, PageIsland, PageSection, PageTabs } from '@/components/app/page-kit/PageKit';
import { useAuth } from '@/contexts/AuthContext';
import { formatCount } from '@/lib/format-count';
import { getMyWeek, type WeekDay } from '@/lib/api/dehub/post-stats';

type Metric = 'views' | 'likes' | 'tips';
const METRICS: Metric[] = ['views', 'likes', 'tips'];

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

function weekday(date: string, locale: string): string {
  try {
    return new Date(`${date}T12:00:00Z`).toLocaleDateString(locale, { weekday: 'short', timeZone: 'UTC' });
  } catch {
    return date.slice(5);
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

function Change({ now, before }: { now: number; before: number }) {
  const { t } = useTranslation();
  if (before <= 0) {
    return now > 0
      ? <p className="mt-0.5 text-[12px] font-semibold leading-snug text-zinc-400">{t('myWeek.new', { defaultValue: 'New this week' })}</p>
      : <p className="mt-0.5 h-[18px]" />;
  }
  const pct = Math.round(((now - before) / before) * 100);
  if (pct === 0) return <p className="mt-0.5 text-[12px] font-semibold leading-snug text-zinc-400">{t('myWeek.same', { defaultValue: 'Same as last week' })}</p>;
  const up = pct > 0;
  return (
    <p className={`mt-0.5 text-[12px] font-semibold leading-snug ${up ? 'text-emerald-400' : 'text-red-400'}`}>
      {up ? '▲' : '▼'}{' '}
      {up
        ? t('myWeek.up', { pct: pct > 999 ? '999+' : pct, defaultValue: '{{pct}}% vs last week' })
        : t('myWeek.down', { pct: Math.abs(pct), defaultValue: '{{pct}}% vs last week' })}
    </p>
  );
}

function Total({ label, value, sub, now, before }: { label: string; value: string; sub?: string; now: number; before: number }) {
  return (
    <div className="min-w-0 flex-1" data-rtl-end="">
      <p className="truncate text-[12px] font-semibold text-zinc-400">{label}</p>
      <p className="truncate text-[24px] font-bold leading-[30px] tabular-nums text-white">{value}</p>
      {sub ? <p className="truncate text-[12px] tabular-nums text-zinc-300">{sub}</p> : null}
      <Change now={now} before={before} />
    </div>
  );
}

function Chart({ days, metric, locale }: { days: WeekDay[]; metric: Metric; locale: string }) {
  const { t } = useTranslation();
  const max = Math.max(1, ...days.map((d) => d[metric]));
  const label = metricLabel(t, metric);
  return (
    <div className="flex items-end gap-1.5" role="list">
      {days.map((d, i) => {
        const today = i === days.length - 1;
        const value = d[metric];
        const pct = value > 0 ? Math.max(3, (value / max) * 100) : 1.5;
        const dayName = today ? t('myWeek.today', { defaultValue: 'Today' }) : weekday(d.date, locale);
        return (
          <div
            key={d.date}
            role="listitem"
            aria-label={t('myWeek.dayA11y', { day: dayName, count: formatCount(value), metric: label, defaultValue: '{{day}}: {{count}} {{metric}}' })}
            className="flex min-w-0 flex-1 flex-col items-center gap-1.5"
          >
            <span className="h-[14px] text-[11px] font-semibold tabular-nums text-zinc-300">{value > 0 ? formatCount(value) : ''}</span>
            <div className="flex h-[140px] w-full items-end justify-center">
              <div
                className={`w-[70%] max-w-[28px] rounded-md transition-[height] duration-300 ${today ? 'bg-white' : 'bg-[rgba(128,128,140,0.45)]'}`}
                style={{ height: `${pct}%` }}
              />
            </div>
            <span className={`truncate text-[11.5px] ${today ? 'font-bold text-white' : 'text-zinc-400'}`}>{dayName}</span>
          </div>
        );
      })}
    </div>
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
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['my-week', walletAddress?.toLowerCase() ?? null, tz],
    queryFn: () => getMyWeek(tz),
    enabled: signedIn,
    staleTime: 60_000,
  });

  const title = t('myWeek.title', { defaultValue: 'Earnings' });
  const totals = data?.totals;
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
          subtitle={t('myWeek.subtitle', { defaultValue: 'Your week' })}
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
              <div data-page-loading className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-zinc-500" /></div>
            ) : isError || !data ? (
              <PageSection>
                <PageEmpty
                  icon="stats"
                  title={t('myWeek.loadFailed', { defaultValue: "Couldn't load your week" })}
                  action={<KitButton variant="quiet" onClick={() => void refetch()}>{t('common.retry', { defaultValue: 'Retry' })}</KitButton>}
                />
              </PageSection>
            ) : (
              <>
                <PageSection>
                  <div className="flex gap-3">
                    <Total label={t('myWeek.views', { defaultValue: 'Views' })} value={formatCount(data.totals.views)} now={data.totals.views} before={data.lastWeek.views} />
                    <Total label={t('myWeek.likes', { defaultValue: 'Likes' })} value={formatCount(data.totals.likes)} now={data.totals.likes} before={data.lastWeek.likes} />
                    <Total
                      label={t('myWeek.tips', { defaultValue: 'Tips' })}
                      value={formatCount(data.totals.tips)}
                      sub={data.totals.tipAmount > 0 ? t('myWeek.tipAmount', { amount: exactAmount(data.totals.tipAmount, locale), defaultValue: '{{amount}} tokens' }) : undefined}
                      now={data.totals.tips}
                      before={data.lastWeek.tips}
                    />
                  </div>
                </PageSection>
                <PageSection title={t('myWeek.chartTitle', { defaultValue: 'Last 7 days' })}>
                  <PageTabs
                    value={metric}
                    onChange={setMetric}
                    tabs={METRICS.map((m) => ({ id: m, label: metricLabel(t, m) }))}
                    className="mb-3"
                  />
                  <Chart days={data.days} metric={metric} locale={locale} />
                </PageSection>
                {quiet ? (
                  <PageEmpty
                    title={t('myWeek.emptyTitle', { defaultValue: 'Quiet week so far' })}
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
