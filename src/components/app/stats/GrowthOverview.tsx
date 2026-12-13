import { useState } from 'react';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { USER_STATS_ENDPOINT, type UserStats } from '@/hooks/use-user-stats';
import { growthReport } from './growthReport';

const number = (n: number) => n.toLocaleString('en-US');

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
  const [message, setMessage] = useState('');
  const goals = growthReport(stats);
  async function share(text: string) {
    const url = 'https://riftn.com/stats';
    try {
      if (navigator.share) await navigator.share({ text, url });
      else {
        await navigator.clipboard.writeText(text + ' ' + url);
        setMessage('Copied to clipboard');
      }
    } catch (error) {
      if ((error as Error).name !== 'AbortError') setMessage(text + ' ' + url);
    }
  }

  return (
    <section className="space-y-4 p-4 text-zinc-100" aria-label="Community milestones">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Together We Grow</h2>
          <p className="text-sm text-zinc-400">One Community. One Mission.</p>
        </div>
        <button className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-black"
          onClick={() => share('Join the RIFTN community')}>Invite friends &amp; creators</button>
      </div>
      <div className="grid gap-3 lg:grid-cols-3">
        {goals.map(goal => (
          <article key={goal.key} className="min-w-0 space-y-3 rounded-xl border border-white/10 bg-zinc-900 p-4">
            <h3 className="font-medium">Road to {number(goal.target)} {goal.label.toLowerCase()}</h3>
            <p className="text-xs text-zinc-400">{goal.period}</p>
            {goal.value == null ? <p>Unavailable</p> : (
              <>
                <div className="flex items-baseline justify-between tabular-nums">
                  <strong className="text-3xl">{number(goal.value)}</strong>
                  <span>{goal.percent}%</span>
                </div>
                <progress aria-label={goal.label} className="block h-2 w-full accent-white"
                  value={Math.min(goal.target, goal.value)} max={goal.target} />
                <p className="text-sm">{goal.remaining ? number(goal.remaining) + ' remaining · Next ' + number(goal.next) : 'Target met in current snapshot'}</p>
              </>
            )}
            <div aria-hidden className="h-20">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={goal.series}>
                  <XAxis dataKey="date" hide />
                  <YAxis hide domain={['auto', 'auto']} />
                  <Tooltip contentStyle={{ background: '#18181b' }} />
                  <Line name={goal.label} dataKey="value" type="linear" stroke="white" dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <details className="text-xs leading-5 text-zinc-300">
              <summary className="cursor-pointer">31 days through {goal.through} UTC</summary>
              <p>{goal.key === 'registered' ? 'Cumulative registrations in account history.' : stats.provenance.activeDefinition}</p>
              <table className="w-full tabular-nums"><tbody>
                {goal.series.map(row => <tr key={row.date}><th scope="row">{row.date}</th><td>{row.value ?? 'Unavailable'}</td></tr>)}
              </tbody></table>
            </details>
            <p className="text-xs text-zinc-300">Last snapshot vs {goal.lag}d earlier · {goal.delta == null ? 'Unavailable' : (goal.delta > 0 ? '+' : '') + number(goal.delta)}</p>
            {goal.average != null && <p className="text-xs">7 daily snapshots · {goal.average.toFixed(1)} daily average</p>}
            {goal.first && <p className="text-xs">First snapshot at target · {goal.first}</p>}
            {goal.value != null && <button className="py-2 text-sm underline" onClick={() => share(
              'RIFTN · ' + goal.label + ' ' + number(goal.value!) + ' / ' + number(goal.target) + ' · ' + goal.period + ' · ' + stats.fetchedAt
            )}>Share progress</button>}
          </article>
        ))}
      </div>
      <p role="status" className="text-sm empty:hidden">{message}</p>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <a className="underline" href="/app/explore#new-members">Meet new members</a>
        <a className="underline" href="/app/explore">Discover creators</a>
        <a className="underline" href={USER_STATS_ENDPOINT}>Data source</a>
        <button onClick={() => download(stats, true)}>History CSV</button>
        <button onClick={() => download(stats, false)}>Community JSON</button>
      </div>
      <p className="text-xs text-zinc-400">Community snapshot · {stats.fetchedAt} · Refreshes every minute. Today is partial. Active goals count logged users only. Historical snapshots can precede midnight. CSV activity columns include external estimates.</p>
    </section>
  );
}
