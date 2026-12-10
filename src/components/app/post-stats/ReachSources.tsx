/**
 * Post Info > Reach: the picked date range by post type. Impressions, views,
 * then plays + watch time (video, audio) or post opens + read time + read to
 * the end (text, photo), new viewers, and "Where views came from". Fed by the
 * reach beacon (src/lib/view-source.ts) and watch/read time
 * (src/lib/watch-time.ts, src/lib/read-time.ts).
 */

import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PostEngagedTotals, PostReachRange, PostStats } from '@/lib/api/dehub/post-stats';
import { formatPostDate } from '@/i18n/post-timestamp';
import { StatsSection, StatTile, fmt, fmtDuration } from './stats-parts';

export type ReachRangeId = '24h' | '7' | '30' | '90' | 'all' | 'custom';

/** A custom range: first and last UTC day, both included (YYYY-MM-DD). */
export interface CustomDays { from: string; to: string }

const SOURCE_DEFAULTS: Record<string, string> = {
  feed: 'Home feed',
  shorts: 'Shorts',
  profile: 'Profiles',
  search: 'Search',
  link: 'Links from outside',
  notification: 'Notifications',
  chat: 'Messages',
  community: 'Communities',
  other: 'Other',
};

/** How many named places to list before the rest fold into "Other". */
const TOP = 4;

export interface SourceRow { key: string; n: number; pct: number }

/** Biggest places first, the rest folded into Other; percents add up to 100. */
export function sourceRows(bySource: Record<string, number>): SourceRow[] {
  const total = Object.values(bySource).reduce((s, n) => s + Math.max(0, n || 0), 0);
  if (total <= 0) return [];
  const named = Object.entries(bySource)
    .filter(([k, n]) => k !== 'other' && n > 0)
    .sort((a, b) => b[1] - a[1]);
  const top = named.slice(0, TOP);
  const rest = total - top.reduce((s, [, n]) => s + n, 0);
  const rows = top.map(([key, n]) => ({ key, n }));
  if (rest > 0) rows.push({ key: 'other', n: rest });
  // Largest-remainder rounding, so the list never adds to 99% or 101%.
  const exact = rows.map(r => (r.n / total) * 100);
  const pct = exact.map(Math.floor);
  let left = 100 - pct.reduce((s, n) => s + n, 0);
  exact
    .map((v, i) => [v - Math.floor(v), i] as const)
    .sort((a, b) => b[0] - a[0])
    .forEach(([, i]) => { if (left > 0) { pct[i] += 1; left -= 1; } });
  return rows.map((r, i) => ({ ...r, pct: pct[i] }));
}


const sum = (list: number[]) => list.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);

export interface ReachWindow {
  reach: PostReachRange;
  engaged: PostEngagedTotals | null;
  /** New viewers (members + signed out) in the range, or null without per-day numbers. */
  people: number | null;
}

/** Indexes of `days` inside a custom range. */
function customIndexes(days: string[], custom: CustomDays): number[] {
  const out: number[] = [];
  days.forEach((d, i) => { if (d >= custom.from && d <= custom.to) out.push(i); });
  return out;
}

/** Everything the Reach card shows for one range. Custom ranges add up the per-day numbers. */
export function reachWindow(stats: Pick<PostStats, 'sources' | 'engaged' | 'daily'>, range: ReachRangeId, custom?: CustomDays | null): ReachWindow | null {
  const { sources, engaged, daily } = stats;
  if (!sources) return null;
  if (range === 'custom') {
    if (!custom || !daily || !sources.daily) return null;
    const idx = customIndexes(daily.days, custom);
    const pick = (list: number[] | undefined) => idx.map(i => list?.[i] ?? 0);
    const bySource: Record<string, number> = {};
    for (const [k, list] of Object.entries(sources.daily.src || {})) {
      const n = sum(pick(list));
      if (n > 0) bySource[k] = n;
    }
    let engagedTotals: PostEngagedTotals | null = null;
    if (engaged?.daily) {
      const sessions = sum(pick(engaged.daily.sessions));
      const seconds = sum(pick(engaged.daily.seconds));
      const finished = sum(pick(engaged.daily.finished));
      engagedTotals = {
        sessions,
        seconds,
        avgSeconds: sessions ? Math.round(seconds / sessions) : 0,
        finishedPct: sessions ? Math.round((finished / sessions) * 100) : 0,
      };
    }
    return {
      reach: { impressions: sum(pick(sources.daily.imp)), views: sum(Object.values(bySource)), bySource },
      engaged: engagedTotals,
      people: sum(pick(daily.signedIn)) + sum(pick(daily.signedOut)),
    };
  }
  const reach = sources.ranges?.[range] ?? sources.ranges?.all;
  if (!reach) return null;
  const last = (list: number[] | undefined) => {
    const l = list ?? [];
    return range === 'all' ? l : l.slice(-(range === '24h' ? 1 : Number(range)));
  };
  return {
    reach,
    engaged: engaged?.ranges?.[range] ?? null,
    people: daily ? sum(last(daily.signedIn)) + sum(last(daily.signedOut)) : null,
  };
}

/** Last `n` UTC days up to today, or from the post's first day if it is younger. */
export function defaultCustomDays(days: string[], n = 14): CustomDays {
  const to = days[days.length - 1] ?? new Date().toISOString().slice(0, 10);
  const from = days[Math.max(0, days.length - n)] ?? to;
  return { from, to };
}

/** "45s", "12m", "3.4h": total time spent, short. */
function fmtTotal(seconds: number, t: (k: string, o: Record<string, unknown>) => string): string {
  if (seconds < 60) return t('postStats.secondsShort', { defaultValue: '{{n}}s', n: Math.round(seconds) });
  if (seconds < 3600) return t('postStats.minutesShort', { defaultValue: '{{n}}m', n: Math.round(seconds / 60) });
  return t('postStats.hoursShort', { defaultValue: '{{n}}h', n: fmt(Math.round(seconds / 360) / 10) });
}

export function ReachSources({ stats, range }: { stats: Pick<PostStats, 'sources' | 'engaged' | 'daily'>; range: ReachRangeId }) {
  const { t, i18n } = useTranslation();
  const days = stats.daily?.days ?? [];
  const [custom, setCustom] = useState<CustomDays>(() => defaultCustomDays(days));
  const w = useMemo(() => reachWindow(stats, range, custom), [stats, range, custom]);
  const sources = stats.sources;
  if (!sources || !w) return null;
  const r = w.reach;
  const e = w.engaged;
  const kind = stats.engaged?.kind ?? null;
  const rows = sourceRows(r.bySource || {});
  const dateOpts = { day: 'numeric', month: 'short', year: 'numeric' } as const;
  const since = formatPostDate(new Date(sources.since), i18n.language, dateOpts);
  const dayLabel = (d: string) => formatPostDate(new Date(`${d}T12:00:00Z`), i18n.language, { day: 'numeric', month: 'short' });
  const title = range === 'all'
    ? t('postStats.rangeTitleAll', 'Since it was posted')
    : range === '24h'
      ? t('postStats.range24hTitle', 'Last 24 hours')
      : range === 'custom'
        ? t('postStats.rangeTitleCustom', { defaultValue: '{{from}} to {{to}}', from: dayLabel(custom.from), to: dayLabel(custom.to) })
        : t('postStats.rangeTitleDays', { defaultValue: 'Last {{n}} days', n: range });
  const newChip = (
    <span className="ms-1 rounded-full bg-white px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-black">
      {t('postStats.new', 'New')}
    </span>
  );
  const reading = kind === 'read';
  const readSince = reading && stats.engaged?.since
    ? formatPostDate(new Date(stats.engaged.since), i18n.language, dateOpts)
    : null;
  const noSessions = !e || e.sessions <= 0;

  return (
    <>
      {range === 'custom' && days.length ? (
        <div className="flex items-center gap-2 text-xs" data-reach-custom>
          <label className="flex flex-1 min-w-0 flex-col gap-1 text-white/60">
            {t('postStats.customFrom', 'From')}
            <input
              type="date"
              className="h-10 rounded-xl border border-white/15 bg-white/[0.04] px-3 text-sm text-white"
              min={days[0]}
              max={custom.to}
              value={custom.from}
              onChange={(ev) => { const v = ev.target.value; if (v) setCustom(c => ({ ...c, from: v > c.to ? c.to : v })); }}
            />
          </label>
          <label className="flex flex-1 min-w-0 flex-col gap-1 text-white/60">
            {t('postStats.customTo', 'To')}
            <input
              type="date"
              className="h-10 rounded-xl border border-white/15 bg-white/[0.04] px-3 text-sm text-white"
              min={custom.from}
              max={days[days.length - 1]}
              value={custom.to}
              onChange={(ev) => { const v = ev.target.value; if (v) setCustom(c => ({ ...c, to: v < c.from ? c.from : v })); }}
            />
          </label>
        </div>
      ) : null}

      <StatsSection title={title} aside={t('postStats.countingSince', { defaultValue: 'counting since {{date}}', date: since })}>
        <div className="grid grid-cols-2 gap-2" data-reach-range data-reach-kind={kind ?? undefined}>
          <StatTile
            label={t('postStats.impressions', 'Impressions')}
            value={<span className="flex items-center">{fmt(r.impressions)}{newChip}</span>}
            sub={t('postStats.impressionsSub', 'shown on screens')}
          />
          <StatTile
            label={t('postStats.viewsTracked', 'Views')}
            value={fmt(r.views)}
            sub={r.impressions > 0
              ? t('postStats.viewRate', { defaultValue: '{{pct}}% of impressions', pct: Math.min(100, Math.round((r.views / r.impressions) * 100)) })
              : t('postStats.inThisRange', 'in this range')}
          />
          {kind ? (
            <StatTile
              label={reading ? t('postStats.postOpens', 'Post opens') : t('postStats.plays', 'Plays')}
              value={fmt(e?.sessions ?? 0)}
              sub={reading ? t('postStats.postOpensSub', 'stayed 2s or more') : t('postStats.playsSub', 'with watch time')}
            />
          ) : null}
          {w.people != null ? (
            <StatTile label={t('postStats.rangeViewers', 'New viewers')} value={fmt(w.people)} sub={t('postStats.inThisRange', 'in this range')} />
          ) : null}
          {kind ? (
            <StatTile
              label={reading ? t('postStats.readTime', 'Read time') : t('postStats.watchTime', 'Watch time')}
              value={noSessions ? '–' : fmtDuration(e!.avgSeconds)}
              sub={noSessions
                ? (readSince ? t('postStats.countingSince', { defaultValue: 'counting since {{date}}', date: readSince }) : t('postStats.inThisRange', 'in this range'))
                : t(reading ? 'postStats.avgPerOpen' : 'postStats.avgPerPlay', {
                    defaultValue: reading ? 'avg per open · {{total}} total' : 'avg per play · {{total}} total',
                    total: fmtTotal(e!.seconds, t as never),
                  })}
            />
          ) : null}
          {kind ? (
            <StatTile
              label={reading ? t('postStats.readToEnd', 'Read to end') : t('postStats.finished', 'Finished')}
              value={noSessions ? '–' : `${e!.finishedPct}%`}
              sub={reading ? t('postStats.readToEndSub', 'saw the whole post') : t('postStats.finishedSub', 'watched to the end')}
            />
          ) : null}
        </div>
      </StatsSection>

      <StatsSection title={t('postStats.whereFrom', 'Where views came from')} aside={newChip}>
        {rows.length ? (
          <div className="flex flex-col gap-3" data-reach-sources>
            <div className="h-2 rounded-full overflow-hidden flex gap-0.5 bg-white/10" aria-hidden>
              {rows.map((row, i) => (
                <div key={row.key} className="h-full bg-white" style={{ width: `${Math.max(row.pct, 1)}%`, opacity: Math.max(0.25, 1 - i * 0.2) }} />
              ))}
            </div>
            <ul className="flex flex-col gap-2">
              {rows.map((row, i) => (
                <li key={row.key} className="flex items-center gap-2 text-sm">
                  <i className="block h-2 w-2 shrink-0 rounded-full bg-white" style={{ opacity: Math.max(0.25, 1 - i * 0.2) }} aria-hidden />
                  <span className="flex-1 min-w-0 truncate text-white/80">{t(`postStats.source.${row.key}`, SOURCE_DEFAULTS[row.key] ?? SOURCE_DEFAULTS.other)}</span>
                  <span className="text-xs text-white/50 tabular-nums">{fmt(row.n)}</span>
                  <span className="w-10 text-end font-semibold text-white tabular-nums">{row.pct}%</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-xs text-white/50">{t('postStats.whereFromEmpty', { defaultValue: 'Shows here once people view it. Counting started on {{date}}.', date: since })}</p>
        )}
      </StatsSection>
    </>
  );
}

export default ReachSources;
