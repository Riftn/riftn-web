/**
 * New, returning and regular viewers plus followers, week by week. Shared by
 * Post Info (one post) and Earnings (every post). Weeks are rolling 7-day
 * windows ending today, so the last one is always a full week.
 */

import { useTranslation } from 'react-i18next';
import { formatPostDate } from '@/i18n/post-timestamp';
import type { AudienceWeeks as AudienceWeeksData } from '@/lib/api/dehub/post-stats';
import { ChartChange, TrendChart } from '@/components/app/charts/TrendChart';
import { StatTile, fmt } from './stats-parts';

const at = (list: number[] | undefined, i: number) => (i >= 0 ? list?.[i] ?? 0 : 0);

/** Calm stand-in while the server can't split viewers yet. */
function ComingShortly() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-1" data-audience-weeks="soon">
      <p className="text-[13px] font-semibold text-white">{t('audienceWeeks.soonTitle')}</p>
      <p className="text-[12px] leading-snug text-white/60">{t('audienceWeeks.soonBody')}</p>
    </div>
  );
}

export function AudienceWeeks({ data, failed, onRetry }: {
  /** Undefined or null: not available from the server yet. */
  data: AudienceWeeksData | null | undefined;
  failed?: boolean;
  onRetry?: () => void;
}) {
  const { t, i18n } = useTranslation();
  if (failed) {
    return (
      <div className="flex items-center justify-between gap-3 text-[13px] text-white/60">
        <span>{t('audienceWeeks.loadFailed')}</span>
        {onRetry ? (
          <button type="button" data-kit-chip data-size="sm" onClick={onRetry}>{t('common.retry')}</button>
        ) : null}
      </div>
    );
  }
  if (!data || !data.weeks?.length) return <ComingShortly />;

  const n = data.weeks.length;
  const last = n - 1;
  const total = (i: number) => at(data.newViewers, i) + at(data.returning, i) + at(data.regular, i);
  const nowTotal = total(last);
  const hasPrev = n > 1;
  const prev = (list: number[]) => (hasPrev ? at(list, last - 1) : null);
  const followersPct = nowTotal > 0 ? Math.round((at(data.followers, last) / nowTotal) * 100) : null;
  const day = (d: string, long = false) => formatPostDate(
    new Date(`${d}T12:00:00Z`),
    i18n.language,
    long ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' },
  );
  const endOf = (d: string) => {
    const x = new Date(`${d}T12:00:00Z`);
    x.setUTCDate(x.getUTCDate() + 6);
    return x.toISOString().slice(0, 10);
  };
  const anyone = data.weeks.some((_, i) => total(i) > 0);
  const parts = [t('audienceWeeks.regular'), t('audienceWeeks.returning'), t('audienceWeeks.new')];

  return (
    <div className="flex flex-col gap-3" data-audience-weeks>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatTile label={t('audienceWeeks.new')} value={fmt(at(data.newViewers, last))} sub={<ChartChange now={at(data.newViewers, last)} before={prev(data.newViewers)} format={fmt} />} />
        <StatTile label={t('audienceWeeks.returning')} value={fmt(at(data.returning, last))} sub={<ChartChange now={at(data.returning, last)} before={prev(data.returning)} format={fmt} />} />
        <StatTile label={t('audienceWeeks.regular')} value={fmt(at(data.regular, last))} sub={<ChartChange now={at(data.regular, last)} before={prev(data.regular)} format={fmt} />} />
        <StatTile
          label={t('audienceWeeks.followers')}
          value={fmt(at(data.followers, last))}
          sub={(
            <span className="flex flex-col gap-0.5">
              {followersPct != null ? <span>{t('audienceWeeks.followersShare', { pct: followersPct })}</span> : null}
              <ChartChange now={at(data.followers, last)} before={prev(data.followers)} format={fmt} />
            </span>
          )}
        />
      </div>
      {anyone && n > 1 ? (
        <div>
          <p className="mb-2 text-xs text-white/60">{t('audienceWeeks.perWeek')}</p>
          <TrendChart
            kind="bars"
            height={104}
            label={t('audienceWeeks.perWeek')}
            format={fmt}
            parts={parts}
            points={data.weeks.map((w, i) => ({
              tick: day(w),
              title: t('postStats.rangeTitleCustom', { from: day(w), to: day(endOf(w), true) }),
              values: [at(data.regular, i), at(data.returning, i), at(data.newViewers, i)],
            }))}
          />
        </div>
      ) : !anyone ? (
        <p className="text-[12px] text-white/50">{t('audienceWeeks.empty')}</p>
      ) : null}
      <p className="text-[11px] leading-snug text-white/50">{t('audienceWeeks.howCounted')}</p>
    </div>
  );
}

export default AudienceWeeks;
