/**
 * Post Info > Reach: impressions and "Where views came from" for the picked
 * date range. Fed by the reach beacon (src/lib/view-source.ts).
 */

import { useTranslation } from 'react-i18next';
import type { PostStats } from '@/lib/api/dehub/post-stats';
import { formatPostDate } from '@/i18n/post-timestamp';
import { StatsSection, StatTile, fmt } from './stats-parts';

export type ReachRangeId = '24h' | '7' | '30' | '90' | 'all';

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

export function ReachSources({ sources, range }: { sources: NonNullable<PostStats['sources']>; range: ReachRangeId }) {
  const { t, i18n } = useTranslation();
  const r = sources.ranges?.[range] ?? sources.ranges?.all;
  if (!r) return null;
  const rows = sourceRows(r.bySource || {});
  const since = formatPostDate(new Date(sources.since), i18n.language, { day: 'numeric', month: 'short', year: 'numeric' });
  const title = range === 'all'
    ? t('postStats.rangeTitleAll', 'Since it was posted')
    : range === '24h'
      ? t('postStats.range24hTitle', 'Last 24 hours')
      : t('postStats.rangeTitleDays', { defaultValue: 'Last {{n}} days', n: range });
  const newChip = (
    <span className="ms-1 rounded-full bg-white px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-black">
      {t('postStats.new', 'New')}
    </span>
  );

  return (
    <>
      <StatsSection title={title} aside={t('postStats.countingSince', { defaultValue: 'counting since {{date}}', date: since })}>
        <div className="grid grid-cols-2 gap-2" data-reach-range>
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
