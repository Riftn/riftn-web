/**
 * The lively half of the two Earnings pages (money on /app/earnings, views,
 * likes and tips on /app/week): the lines on what stood out, the month
 * calendar with a day you can open, and the posts that did best. The app has
 * the same pieces in components/Earnings/EarningsHighlights.tsx.
 */
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeft } from 'lucide-react';
import ChevronRight from '@/components/ui/cut-icons/next';
import Clock from '@/components/ui/cut-icons/clock';
import Events from '@/components/ui/cut-icons/events';
import { FractionThumb } from '@/components/app/fractions/FractionThumb';
import { PageRowsLoading, PageSection } from '@/components/app/page-kit/PageKit';
import type { ChartMark, ChartPin } from '@/components/app/charts/TrendChart';
import {
  activeDays, bestDay, busiestHour, hasPicture, monthDays, peakIndexes, shiftMonth, swingMarks, timesText, weekdayInsight, weekdayOf, type DayValue,
} from '@/lib/earnings-insights';
import { cn } from '@/lib/utils';

export interface HighlightPost { tokenId: number; name?: string | null; postType?: string | null }
export interface HighlightDay extends DayValue { post?: HighlightPost | null }

export const dayText = (day: string, locale: string, opts: Intl.DateTimeFormatOptions) => {
  try {
    return new Date(`${day}T12:00:00Z`).toLocaleDateString(locale, { ...opts, timeZone: 'UTC' });
  } catch {
    return day;
  }
};
/** 2024-01-01 was a Monday. */
export const weekdayName = (w: number, locale: string, weekday: 'narrow' | 'short' | 'long') => dayText(`2024-01-0${w + 1}`, locale, { weekday });
export const hourText = (hour: number, locale: string) => {
  try {
    return new Date(Date.UTC(2024, 0, 1, hour)).toLocaleTimeString(locale, { hour: 'numeric', timeZone: 'UTC' }).replace(/\s/g, '\u00a0');
  } catch {
    return `${hour}:00`;
  }
};

export function PostPicture({ post, className }: { post: HighlightPost; className?: string }) {
  return <FractionThumb tokenId={String(post.tokenId)} title={post.name} postType={post.postType} width={160} className={cn('h-full w-full', className)} />;
}

/** Pictures for the highest points of the chart, far enough apart not to touch. */
export function chartPins(points: Array<{ value: number; post?: HighlightPost | null }>): ChartPin[] {
  return peakIndexes(points.map((p) => p.value), (i) => !!points[i].post)
    .map((index) => ({ index, node: <PostPicture post={points[index].post!} /> }));
}

/** Spikes and dips on a per-day graph, each with its reason, and the shaded usual range. */
export function useSwings(days: HighlightDay[]): { marks: ChartMark[]; usual: readonly [number, number] | null } {
  const { t } = useTranslation();
  const { marks, usual } = swingMarks(days.map((d) => d.value));
  return {
    usual,
    marks: marks.map(({ index, up, pct }) => {
      const post = days[index].post?.name?.trim();
      const note = up
        ? t('earningsInsights.spike', { defaultValue: '{{times}} your usual day', times: timesText(pct) })
        : t('earningsInsights.dip', { defaultValue: '{{pct}}% below your usual day', pct: Math.abs(pct) });
      return { index, up, note: up && post ? `${note}. ${t('earningsView.bestDayPost', { defaultValue: 'Mostly from "{{post}}"', post })}` : note };
    }),
  };
}

/** The key under a graph with a shaded usual range. */
export function UsualKey() {
  const { t } = useTranslation();
  return (
    <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-zinc-400">
      <span aria-hidden className="h-2.5 w-4 rounded-[2px] bg-white opacity-15" />
      {t('earningsInsights.usualRange', 'Your usual range')}
    </p>
  );
}

function Bars({ values, hot }: { values: number[]; hot: number[] }) {
  const max = Math.max(...values, 1e-9);
  return (
    <span aria-hidden className="flex h-9 w-[84px] shrink-0 items-end gap-[3px]">
      {values.map((v, i) => (
        <span key={i} className={cn('flex-1 rounded-[2px] bg-white', !hot.includes(i) && 'opacity-30')} style={{ height: `${Math.max(8, (v / max) * 100)}%` }} />
      ))}
    </span>
  );
}

function Fact({ lead, title, body, end }: { lead: ReactNode; title: string; body: string; end: ReactNode }) {
  return (
    <li className="flex items-center gap-3 border-t border-white/10 py-2.5 first:border-t-0 first:pt-0 last:pb-0">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-white/5 text-white">{lead}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold leading-snug text-white">{title}</span>
        <span className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-zinc-400">{body}</span>
      </span>
      {end}
    </li>
  );
}

/** Best day, best weekday and busiest hour. Each line needs enough data to be true; with none, nothing shows. */
export function StoodOut({ days, hours, hoursOf, format }: {
  days: HighlightDay[];
  hours?: number[] | null;
  /** What happens in `hours`: people paying or people watching. */
  hoursOf: 'pay' | 'watch';
  format: (n: number) => string;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language || 'en';
  const { active } = activeDays(days);
  const best = active >= 2 ? bestDay(days) as HighlightDay | null : null;
  const week = weekdayInsight(days);
  const hour = busiestHour(hours, hoursOf === 'pay' ? 5 : 20);
  if (!best && !week && !hour) return null;
  const total = days.reduce((a, d) => a + d.value, 0);
  const postName = best?.post?.name?.trim();
  return (
    <PageSection title={t('earningsView.stoodOut', 'What stood out')}>
      <ul data-stood-out>
        {best ? (
          <Fact
            lead={best.post ? <PostPicture post={best.post} /> : <Events className="h-5 w-5" />}
            title={t('earningsView.bestDay', { defaultValue: '{{day}} was your best day', day: dayText(best.date, locale, { weekday: 'long', day: 'numeric', month: 'short' }) })}
            body={postName
              ? t('earningsView.bestDayPost', { defaultValue: 'Mostly from "{{post}}"', post: postName })
              : t('earningsView.bestDayShare', { defaultValue: '{{pct}}% of this period', pct: Math.round((best.value / total) * 100) })}
            end={<span className="shrink-0 text-[15px] font-bold tabular-nums text-white">{format(best.value)}</span>}
          />
        ) : null}
        {week ? (
          <Fact
            lead={<Events className="h-5 w-5" />}
            title={week.best === 'weekend'
              ? t('earningsView.weekend', 'Weekends are your best days')
              : t('earningsView.weekday', { defaultValue: '{{day}} is your best day of the week', day: weekdayName(week.best, locale, 'long') })}
            body={t('earningsView.above', { defaultValue: '{{pct}}% above your usual day', pct: week.above })}
            end={<Bars values={week.averages} hot={week.best === 'weekend' ? [5, 6] : [week.best]} />}
          />
        ) : null}
        {hour ? (
          <Fact
            lead={<Clock className="h-5 w-5" />}
            title={hoursOf === 'pay'
              ? t('earningsView.payHour', { defaultValue: 'Most people pay around {{time}}', time: hourText(hour.hour, locale) })
              : t('earningsView.watchHour', { defaultValue: 'Most people watch around {{time}}', time: hourText(hour.hour, locale) })}
            body={t('earningsView.hourTip', 'Post a little before to catch them')}
            end={<Bars values={hour.blocks} hot={[hour.hot]} />}
          />
        ) : null}
      </ul>
    </PageSection>
  );
}

/** Pictures per month: only the best days, so they read as the best days. */
const PICTURE_DAYS = 6;

/**
 * One month, a cell per day, shaded by how good the day was; the best days show
 * their post. The best day is open to start with, a tap opens another.
 */
export function EarningsCalendar({ month, onMonth, today, firstMonth = '2023-01', days, loading, failed, onRetry, format, formatCell, renderDay }: {
  month: string;
  onMonth: (month: string) => void;
  today: string;
  firstMonth?: string;
  /** The month's days so far. */
  days: HighlightDay[] | undefined;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  format: (n: number) => string;
  /** Short enough for a 40px cell. */
  formatCell: (n: number) => string;
  /** What brought the open day in. */
  renderDay: (day: HighlightDay) => ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language || 'en';
  const [picked, setPicked] = useState<string | null>(null);
  const by = new Map((days ?? []).map((d) => [d.date, d]));
  const best = bestDay(days ?? []);
  const open = by.get(picked ?? '') ?? (best ? by.get(best.date) : undefined);
  const max = best?.value ?? 0;
  const pictured = new Set((days ?? [])
    .filter((d) => d.value > 0 && d.post && hasPicture(d.post.postType))
    .sort((a, b) => b.value - a.value).slice(0, PICTURE_DAYS).map((d) => d.date));
  const all = monthDays(month);
  const { active, streak } = activeDays(days ?? []);
  const nav = 'flex h-11 w-9 items-center justify-center text-white disabled:opacity-30';
  return (
    <PageSection
      title={dayText(`${month}-15`, locale, { month: 'long', year: 'numeric' })}
      action={(
        <span className="-my-3 flex items-center">
          <button type="button" className={nav} disabled={month <= firstMonth} onClick={() => { setPicked(null); onMonth(shiftMonth(month, -1)); }} aria-label={t('earningsView.prevMonth', 'Previous month')}>
            <ChevronLeft className="h-5 w-5 rtl:rotate-180" />
          </button>
          <button type="button" className={nav} disabled={month >= today.slice(0, 7)} onClick={() => { setPicked(null); onMonth(shiftMonth(month, 1)); }} aria-label={t('earningsView.nextMonth', 'Next month')}>
            <ChevronRight className="h-5 w-5 rtl:rotate-180" />
          </button>
        </span>
      )}
    >
      <div data-earnings-calendar>
        <div className="grid grid-cols-7 gap-1.5 text-center">
          {Array.from({ length: 7 }, (_, w) => <span key={w} className="truncate text-[12px] text-zinc-400">{weekdayName(w, locale, locale.startsWith('ar') ? 'narrow' : 'short')}</span>)}
          {weekdayOf(all[0]) ? <span aria-hidden style={{ gridColumn: `span ${weekdayOf(all[0])}` }} /> : null}
          {all.map((date, i) => {
            const d = by.get(date);
            const value = d?.value ?? 0;
            const future = date > today;
            const photo = pictured.has(date);
            const label = `${dayText(date, locale, { weekday: 'long', day: 'numeric', month: 'long' })}: ${format(value)}`;
            return (
              <button
                key={date}
                type="button"
                disabled={future || !d}
                aria-label={label}
                aria-pressed={open?.date === date}
                onClick={() => setPicked(date)}
                className="relative h-[46px] min-w-0 overflow-hidden rounded-[8px] sm:h-[54px]"
              >
                {photo ? (
                  <>
                    <span aria-hidden className="absolute inset-0"><PostPicture post={d!.post!} /></span>
                    <span aria-hidden className="absolute inset-0" style={{ background: 'rgba(0,0,0,.5)' }} />
                  </>
                ) : (
                  <span aria-hidden className="absolute inset-0 bg-white" style={{ opacity: value > 0 ? 0.08 + 0.26 * (value / max) : 0.04 }} />
                )}
                <span data-on-media={photo ? '' : undefined}>
                  <span className={cn('absolute start-1.5 top-0.5 text-[11px] leading-4 text-white', future && 'opacity-40')}>{i + 1}</span>
                  {value > 0 ? <span className="absolute bottom-0.5 end-1.5 text-[12px] font-bold leading-4 tabular-nums text-white">{formatCell(value)}</span> : null}
                  {open?.date === date ? <span aria-hidden className="absolute inset-0 rounded-[8px] border-2 border-current text-white" /> : null}
                </span>
              </button>
            );
          })}
        </div>
        {loading ? <div className="mt-3"><PageRowsLoading /></div> : failed ? (
          <p className="mt-3 text-[13px] text-zinc-400">
            {t('earningsView.loadFailed', "Couldn't load this month")}{' '}
            <button type="button" onClick={onRetry} className="min-h-[44px] font-semibold text-white">{t('common.retry', 'Retry')}</button>
          </p>
        ) : max <= 0 ? (
          <p className="mt-3 text-[13px] text-zinc-400">{t('earningsView.emptyMonth', 'Nothing in this month yet.')}</p>
        ) : (
          <>
            <p className="mt-3 flex flex-wrap gap-x-3 text-[12px] text-zinc-400">
              <span>{t('earningsView.activeDays', { defaultValue: 'Active days: {{n}} of {{total}}', n: active, total: days!.length })}</span>
              <span>{t('earningsView.streak', { defaultValue: 'Longest streak: {{n}}', n: streak })}</span>
            </p>
            {open ? (
              <div className="mt-3 border-t border-white/10 pt-3" data-open-day={open.date}>
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <p className="min-w-0 text-[14px] font-semibold text-white">{dayText(open.date, locale, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
                  <span className="shrink-0 text-[15px] font-bold tabular-nums text-white">{format(open.value)}</span>
                </div>
                {open.value > 0 ? renderDay(open) : <p className="text-[13px] text-zinc-400">{t('earningsView.emptyDay', 'Nothing on this day.')}</p>}
              </div>
            ) : null}
          </>
        )}
      </div>
    </PageSection>
  );
}

/** One line of an open day: a post (or a money source) and what it brought in. */
export function DayRow({ post, title, sub, value, to }: { post?: HighlightPost | null; title: string; sub?: string; value: string; to?: string }) {
  const body = (
    <>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-white/5 text-white">
        {post ? <PostPicture post={post} /> : <Events className="h-4 w-4" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-semibold text-white">{title}</span>
        {sub ? <span className="block truncate text-[12px] text-zinc-400">{sub}</span> : null}
      </span>
      <span className="shrink-0 text-[15px] font-bold tabular-nums text-white">{value}</span>
    </>
  );
  const row = 'flex min-h-[44px] items-center gap-3 py-1';
  return <li>{to ? <Link to={to} className={row}>{body}</Link> : <div className={row}>{body}</div>}</li>;
}

/** The four best posts as pictures. */
export function TopPosts({ title, posts, format }: { title: string; posts: Array<HighlightPost & { value: number; to?: string }>; format: (n: number) => string }) {
  const { t } = useTranslation();
  const shown = posts.filter((p) => p.value > 0).slice(0, 4);
  if (!shown.length) return null;
  return (
    <PageSection title={title}>
      <div className="grid grid-cols-4 gap-2" data-top-posts>
        {shown.map((p) => {
          const body = (
            <>
              <span className="block aspect-square w-full overflow-hidden rounded-[8px] bg-white/5"><PostPicture post={p} /></span>
              <span className="mt-1.5 block truncate text-[12px] text-zinc-400">{p.name?.trim() || t('fractions.postNumber', { id: p.tokenId })}</span>
              <span className="block truncate text-[15px] font-bold tabular-nums text-white">{format(p.value)}</span>
            </>
          );
          return p.to ? <Link key={p.tokenId} to={p.to} className="min-w-0">{body}</Link> : <div key={p.tokenId} className="min-w-0">{body}</div>;
        })}
      </div>
    </PageSection>
  );
}
