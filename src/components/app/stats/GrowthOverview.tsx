import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { USER_STATS_ENDPOINT, type UserStats } from '@/hooks/use-user-stats';
import { growthReport } from './growthReport';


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

export function GrowthOverview({ stats }: { stats: UserStats }) {
  const { t, i18n } = useTranslation();
  const [message, setMessage] = useState('');
  const goals = growthReport(stats);
  const number = (n: number) => n.toLocaleString(i18n.language || 'en-US');
  const labelOf = (key: string, fallback: string) => t(`statsGrowth.goals.${key}`, { defaultValue: fallback });
  // Members is every account, one figure everywhere on the page.
  const periodOf = (key: string, fallback: string) => key === 'registered' ? t('statsGrowth.allMembers') : t(`statsGrowth.periods.${key}`, { defaultValue: fallback });
  async function share(text: string) {
    const url = 'https://riftn.com/stats';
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
    <section className="space-y-4 p-4 text-zinc-100" aria-label={t('statsGrowth.ariaLabel')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">{t('statsGrowth.title')}</h2>
          <p className="text-sm text-zinc-400">{t('statsGrowth.mission')}</p>
        </div>
        {/* The person's own affiliate page: their invite link and what it has earned. */}
        <Link to="/affiliate" className="inline-flex h-[42px] items-center rounded-[10px] bg-white px-4 text-sm font-semibold text-black transition-transform active:scale-[0.97]">
          {t('statsGrowth.invite')}
        </Link>
      </div>
      <div className="grid gap-3 lg:grid-cols-3">
        {goals.map(goal => (
          <article key={goal.key} className="min-w-0 space-y-3 rounded-xl border border-white/10 bg-zinc-900 p-4">
            <h3 className="font-medium">{t('statsGrowth.roadTo', { target: number(goal.target), label: labelOf(goal.key, goal.label) })}</h3>
            <p className="text-xs text-zinc-400">{periodOf(goal.key, goal.period)}</p>
            {goal.value == null ? <p>{t('statsGrowth.unavailable')}</p> : (
              <>
                <div className="flex items-baseline justify-between tabular-nums">
                  <strong className="text-3xl">{number(goal.value)}</strong>
                  <span>{goal.percent}%</span>
                </div>
                <progress aria-label={labelOf(goal.key, goal.label)} className="block h-2 w-full accent-white"
                  value={Math.min(goal.target, goal.value)} max={goal.target} />
                <p className="text-sm">{goal.remaining ? t('statsGrowth.remaining', { remaining: number(goal.remaining), next: number(goal.next) }) : t('statsGrowth.targetMet')}</p>
              </>
            )}
            <div aria-hidden className="h-20">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={goal.series}>
                  <XAxis dataKey="date" hide />
                  <YAxis hide domain={['auto', 'auto']} />
                  <Tooltip contentStyle={{ background: '#18181b' }} />
                  <Line name={labelOf(goal.key, goal.label)} dataKey="value" type="linear" stroke="white" dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <details className="text-xs leading-5 text-zinc-300">
              <summary className="cursor-pointer">{t('statsGrowth.history', { date: goal.through })}</summary>
              <p>{goal.key === 'registered' ? t('statsGrowth.registeredNote') : stats.provenance.activeDefinition}</p>
              <table className="w-full tabular-nums"><tbody>
                {goal.series.map(row => <tr key={row.date}><th scope="row">{row.date}</th><td>{row.value ?? t('statsGrowth.unavailable')}</td></tr>)}
              </tbody></table>
            </details>
            <p className="text-xs text-zinc-300">{t('statsGrowth.lastVs', { days: goal.lag, delta: goal.delta == null ? t('statsGrowth.unavailable') : (goal.delta > 0 ? '+' : '') + number(goal.delta) })}</p>
            {goal.average != null && <p className="text-xs">{t('statsGrowth.average', { average: goal.average.toLocaleString(i18n.language || 'en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })}</p>}
            {goal.first && <p className="text-xs">{t('statsGrowth.first', { date: goal.first })}</p>}
            {goal.value != null && <button className="py-2 text-sm underline" onClick={() => share(
              'RIFTN · ' + labelOf(goal.key, goal.label) + ' ' + number(goal.value!) + ' / ' + number(goal.target) + ' · ' + periodOf(goal.key, goal.period) + ' · ' + stats.fetchedAt
            )}>{t('statsGrowth.share')}</button>}
          </article>
        ))}
      </div>
      <p role="status" className="text-sm empty:hidden">{message}</p>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <a className="underline" href="/app/explore#new-members">{t('statsGrowth.meetNew')}</a>
        <a className="underline" href="/app/explore">{t('statsGrowth.discover')}</a>
        <a className="underline" href={USER_STATS_ENDPOINT}>{t('statsGrowth.source')}</a>
        <button onClick={() => download(stats, true)}>{t('statsGrowth.csv')}</button>
        <button onClick={() => download(stats, false)}>{t('statsGrowth.json')}</button>
      </div>
      <p className="text-xs text-zinc-400">{t('statsGrowth.snapshotFooter', { time: stats.fetchedAt })}</p>
    </section>
  );
}
