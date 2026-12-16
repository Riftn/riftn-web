import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import Check from '@/components/ui/cut-icons/check';
import { USER_STATS_ENDPOINT, type UserStats } from '@/hooks/use-user-stats';
import { useAgentStats } from '@/hooks/use-agent-stats';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';
import { missionBoard, type Mission } from './growthReport';


function download(stats: UserStats, csv: boolean) {
  const columns = ['date', 'registered', 'newUsers', 'activeDaily', 'activeWeekly', 'activeMonthly'] as const;
  const body = csv ? [
    columns.join(',') + ',fetchedAt,timezone',
    ...stats.history.days.map(row => [...columns.map(key => row[key]), stats.fetchedAt, 'UTC'].join(',')),
  ].join('\r\n') : JSON.stringify(stats, null, 2);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([body], { type: csv ? 'text/csv' : 'application/json' }));
  link.download = 'riftn-community.' + (csv ? 'csv' : 'json');
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** One open mission: where the count is, the bar to the next rung, and the whole ladder under it. */
function MissionCard({ mission, label, period, formatDate }: {
  mission: Mission;
  label: string;
  period: string;
  formatDate: (iso: string, month: boolean) => string;
}) {
  const { t } = useTranslation();
  const title = t('statsGrowth.roadTo', { target: formatCount(mission.target), label });
  const complete = mission.done || (mission.value != null && mission.value >= mission.target);
  return (
    <article data-page-bento data-kit-section className="min-w-0 bg-zinc-900 border border-zinc-800 p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="min-w-0 text-sm font-semibold text-white">{title}</h3>
        <span className="shrink-0 text-[11px] text-zinc-500 tabular-nums">
          {mission.done
            ? t('statsGrowth.allDone')
            : t('statsGrowth.stage', { n: mission.stage, total: mission.steps.length })}
        </span>
      </div>
      <p className="mt-0.5 text-[11px] text-zinc-500">{period}</p>

      {mission.value == null ? (
        <p className="mt-3 text-sm text-zinc-400">{t('statsGrowth.unavailable')}</p>
      ) : (
        <>
          {/* Thin rail lit in the theme colour; light themes draw it in ink, unlit, for contrast. */}
          <div className="mt-3 flex items-center gap-3 tabular-nums">
            <div role="progressbar" aria-label={title} aria-valuemin={0} aria-valuemax={mission.target}
              aria-valuenow={Math.min(mission.target, mission.value)} data-mission-bar
              className={cn(
                'h-1.5 min-w-0 flex-1 rounded-full text-[var(--tint-accent)] bg-[color-mix(in_srgb,currentColor_16%,transparent)]',
                '[html[data-theme=light]_&]:text-[#111114] [html[data-system-tone=light]_&]:text-[#111114]',
              )}>
              <div className={cn(
                'h-full rounded-full bg-current shadow-[0_0_10px_currentColor,0_0_2px_currentColor]',
                '[html[data-theme=light]_&]:shadow-none [html[data-system-tone=light]_&]:shadow-none',
              )} style={{ width: `${Math.min(100, mission.percent ?? 0)}%` }} />
            </div>
            {complete && (
              <Check aria-hidden className={cn(
                'h-4 w-4 shrink-0 text-[var(--tint-accent)]',
                '[html[data-theme=light]_&]:text-[#111114] [html[data-system-tone=light]_&]:text-[#111114]',
              )} />
            )}
            <span className="shrink-0 text-xs font-semibold text-white">{Math.min(100, mission.percent ?? 0)}%</span>
            <span className="shrink-0 text-xs text-zinc-400">{formatCount(mission.value)} / {formatCount(mission.target)}</span>
          </div>
          <p className="mt-2 text-[13px] text-zinc-300">
            {mission.remaining ? t('statsGrowth.toGo', { remaining: formatCount(mission.remaining) }) : t('statsGrowth.targetMet')}
          </p>
        </>
      )}
      {mission.best && (
        <p className="mt-1 text-[11px] text-zinc-500">
          {t('statsGrowth.best', { value: formatCount(mission.best.value), date: formatDate(mission.best.date, false) })}
        </p>
      )}

      <ol className="mt-3 flex flex-wrap gap-1.5">
        {mission.steps.map((step, index) => {
          const open = !mission.done && index === mission.stage - 1;
          return (
            <li key={step.target} aria-current={open ? 'step' : undefined}
              className={cn(
                'inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-xs tabular-nums',
                step.reached
                  ? 'border-transparent bg-[color-mix(in_srgb,currentColor_8%,transparent)] text-white'
                  : open
                    ? 'border-[color-mix(in_srgb,currentColor_45%,transparent)] font-semibold text-white'
                    : 'border-[color-mix(in_srgb,currentColor_25%,transparent)] text-zinc-500',
              )}>
              {step.reached && <Check aria-hidden className="h-3 w-3 shrink-0" />}
              {formatCount(step.target)}
              {step.reached && <span className="sr-only"> {t('statsGrowth.reached')}</span>}
            </li>
          );
        })}
      </ol>
    </article>
  );
}

export function GrowthOverview({ stats }: { stats: UserStats }) {
  const { t, i18n } = useTranslation();
  const { data: agents } = useAgentStats();
  const [message, setMessage] = useState('');
  const { missions, finished } = missionBoard(stats, agents);
  const labelOf = (key: string, fallback: string) => t(`statsGrowth.goals.${key}`, { defaultValue: fallback });
  // Members is every account, one figure everywhere on the page.
  const periodOf = (key: string, fallback: string) => key === 'registered' ? t('statsGrowth.allMembers') : t(`statsGrowth.periods.${key}`, { defaultValue: fallback });
  const snapshotTime = Number.isNaN(Date.parse(stats.fetchedAt)) ? stats.fetchedAt : new Date(stats.fetchedAt).toLocaleString(i18n.language || 'en-US', { dateStyle: 'medium', timeStyle: 'short' });
  const formatDate = (iso: string, month: boolean) => {
    const when = new Date((month ? iso + '-01' : iso) + 'T00:00:00Z');
    const options: Intl.DateTimeFormatOptions = month
      ? { month: 'long', year: 'numeric', timeZone: 'UTC' }
      : { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' };
    try {
      return when.toLocaleDateString(i18n.language || 'en', options);
    } catch {
      return when.toLocaleDateString('en', options);
    }
  };

  async function share() {
    const url = 'https://riftn.com/stats';
    const text = ['RIFTN · ' + t('statsGrowth.boardTitle'), ...missions
      .filter(mission => mission.value != null)
      .map(mission => labelOf(mission.key, mission.label) + ' ' + formatCount(mission.value) + ' / ' + formatCount(mission.target)), snapshotTime]
      .join(' · ');
    try {
      if (navigator.share) await navigator.share({ text, url });
      else {
        await navigator.clipboard.writeText(text + ' ' + url);
        setMessage(t('statsGrowth.copied'));
      }
    } catch (error) {
      if ((error as Error).name !== 'AbortError') setMessage(text + ' ' + url);
    }
  }

  return (
    // A fragment, not a wrapper: each block is its own child of the page body,
    // so the kit's spacing and the immersive themes' edge-to-edge hairlines
    // apply to it exactly as they do on every other tab.
    <>
      <div className="flex flex-wrap items-end justify-between gap-3 px-1 pt-2" aria-label={t('statsGrowth.ariaLabel')} role="group">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-white">{t('statsGrowth.boardTitle')}</h2>
          <p className="mt-0.5 text-[13px] text-zinc-400">{t('statsGrowth.boardIntro')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" data-kit-button="quiet" onClick={share}>{t('statsGrowth.share')}</button>
          {/* The person's own affiliate page: their invite link and what it has earned. */}
          <Link to="/affiliate" data-kit-button="primary">{t('statsGrowth.invite')}</Link>
        </div>
      </div>
      <p role="status" className="px-1 text-sm empty:hidden">{message}</p>

      <div data-kit-flat-skip className="grid grid-cols-1 lg:grid-cols-2 gap-0 sm:gap-3">
        {missions.map(mission => (
          <MissionCard key={mission.key} mission={mission}
            label={labelOf(mission.key, mission.label)}
            period={periodOf(mission.key, mission.period)}
            formatDate={formatDate} />
        ))}
      </div>

      {/* Every rung already reached, newest first, dated from the daily history. */}
      <div data-page-bento data-kit-section className="bg-zinc-900 border border-zinc-800 p-4">
        <h3 className="text-sm font-semibold text-white">{t('statsGrowth.finishedTitle')}</h3>
        <p className="mt-0.5 text-[11px] text-zinc-500">{t('statsGrowth.finishedNote')}</p>
        {finished.length === 0 ? (
          <p className="pt-3 text-sm text-zinc-500">{t('statsGrowth.finishedEmpty')}</p>
        ) : (
          <ul className="mt-2 divide-y divide-[color-mix(in_srgb,currentColor_8%,transparent)]">
            {finished.map(item => (
              <li key={item.key + item.target} className="flex items-center gap-3 py-2">
                <Check aria-hidden className="h-4 w-4 shrink-0 text-zinc-400" />
                <span className="min-w-0 flex-1 text-sm text-white">
                  {t('statsGrowth.finishedItem', { target: formatCount(item.target), label: labelOf(item.key, item.label) })}
                </span>
                <span className="shrink-0 text-right text-xs text-zinc-400 tabular-nums">
                  {item.date == null
                    ? t('statsGrowth.dateUnknown')
                    : item.month
                      ? t('statsGrowth.firstSeen', { month: formatDate(item.date, true) })
                      : formatDate(item.date, false)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="px-1 text-[11px] leading-relaxed text-zinc-500">{t('statsGrowth.moreMissions')}</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-sm text-zinc-300">
        <a className="underline" href="/app/explore#new-members">{t('statsGrowth.meetNew')}</a>
        <a className="underline" href="/app/explore">{t('statsGrowth.discover')}</a>
        <a className="underline" href={USER_STATS_ENDPOINT}>{t('statsGrowth.source')}</a>
        <button type="button" className="underline" onClick={() => download(stats, true)}>{t('statsGrowth.csv')}</button>
        <button type="button" className="underline" onClick={() => download(stats, false)}>{t('statsGrowth.json')}</button>
      </div>
      <p className="px-1 text-[11px] text-zinc-500">{t('statsGrowth.snapshotFooter', { time: snapshotTime })}</p>
    </>
  );
}
