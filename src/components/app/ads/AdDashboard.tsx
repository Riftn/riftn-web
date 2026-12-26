import { OutArrow } from '@/components/ui/out-arrow';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MessageCircle, RefreshCw } from 'lucide-react';
import { useAdCampaigns } from '@/hooks/use-ads';
import { choices, metricLabels, reasonLabel, showValue, week } from '@/lib/ads/feedback';
import { useInbox } from '@/lib/ads/use-feedback';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { LoadFailed } from '@/components/app/LoadFailed';

interface Props {
  campaign: string | null;
  select: (id: string | null) => void;
  openInbox?: () => void;
}

export function AdDashboard({ campaign, select, openInbox }: Props) {
  const { t } = useTranslation();
  const metrics = metricLabels();
  const campaigns = useAdCampaigns();
  const inbox = useInbox(campaign);
  const [metric, setMetric] = useState(0);
  const [day, setDay] = useState(6);
  const result = inbox.data?.pages[0];
  const { days, totals, counts } = week(result);
  const max = Math.max(1, ...days.map(d => d.values[metric]));
  const notes = inbox.data?.pages.flatMap(page => page.notes) ?? [];
  const ctr = totals[0] ? (100 * totals[1] / totals[0]).toFixed(2) + '%' : '—';
  const ecpm = totals[0] ? showValue(2, 1000 * totals[2] / totals[0]) : '—';
  return <section data-page-bento className="space-y-4 rounded-xl bg-zinc-900 p-4 text-white">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-[15px] font-bold">{openInbox ? t('ads.responsePerformance', { defaultValue: 'Performance' }) : metrics[3]}</h2>
      <div className="flex max-w-full items-center gap-2">
        <select aria-label={t('ads.campaignWord', { defaultValue: 'Campaign' })} className="min-w-0 max-w-56 h-9 rounded-lg border border-foreground/15 bg-background px-3 text-sm text-foreground"
          value={campaign ?? ''} onChange={event => select(event.target.value || null)}>
          <option value="">{t('ads.responseAll', { defaultValue: 'All campaigns' })}</option>
          {campaigns.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <button type="button" className="p-3" aria-label={t('common.refresh', { defaultValue: 'Refresh' })} disabled={inbox.isFetching}
          onClick={() => void inbox.refetch()}><RefreshCw size={16}/></button>
      </div>
    </div>
    {inbox.isError && <LoadFailed onRetry={inbox.refetch} busy={inbox.isFetching} />}
    {!result && !inbox.isError && <PageRowsLoading rows={4} bare />}
    {result && <>
      {openInbox ? <>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {metrics.map((label, i) => <button type="button" key={label} aria-pressed={metric === i}
            className="min-w-0 rounded-xl border border-foreground/10 p-3 text-left aria-pressed:border-foreground/50 aria-pressed:bg-foreground/10"
            onClick={() => setMetric(i)}>
            <span className="text-xs">{label}</span>
            <strong className="mt-1 block break-words text-xl tracking-tight tabular-nums">{showValue(i, totals[i])}</strong>
          </button>)}
        </div>
        <div className="flex flex-wrap justify-between gap-2 text-xs">
          <span>{t('ads.responseWeek', { defaultValue: 'Last 7 days' })} · UTC</span>
          <strong aria-live="polite">{days[day].day} · {showValue(metric, days[day].values[metric])} {metrics[metric].toLowerCase()}</strong>
        </div>
        <div className="flex gap-2">
          {days.map((d, i) => <button type="button" key={d.day} aria-pressed={day === i}
            aria-label={d.day + ' ' + showValue(metric, d.values[metric]) + ' ' + metrics[metric]}
            className="min-w-0 flex-1 text-xs" onClick={() => setDay(i)}>
            <span className="flex h-24 items-end justify-center border-b border-foreground/20">
              <span className={'w-4/5 rounded-t-md ' + (day === i ? 'bg-foreground' : 'bg-foreground/35')}
                style={{ height: (100 * d.values[metric] / max) + '%' }}/>
            </span>
            <span className={'mt-2 block truncate ' + (day === i ? 'font-bold underline' : '')}>{d.label}</span>
          </button>)}
        </div>
        <p className="text-xs text-muted-foreground">{ctr} CTR · {ecpm} eCPM</p>
      </> : <>
        <p className="text-sm">{totals[3]} {t('ads.responseResponses', { defaultValue: 'Responses' }).toLowerCase()} · {t('ads.responseWeek', { defaultValue: 'Last 7 days' })} (UTC)</p>
        {choices.map(key => <div key={key} className="flex items-center gap-3 text-sm">
          <span className="w-28">{reasonLabel(key)}</span>
          <span className="h-2 flex-1 overflow-hidden rounded-full bg-foreground/10">
            <span className="block h-full bg-foreground" style={{ width: (100 * counts[key] / Math.max(1, totals[3])) + '%' }}/>
          </span><strong>{counts[key]}</strong>
        </div>)}
      </>}
      <div className="flex items-center justify-between gap-2 border-t border-foreground/10 pt-4">
        <h3 className="font-bold">{openInbox ? t('ads.responseLatest', { defaultValue: 'Latest feedback' }) : t('ads.responseResponses', { defaultValue: 'Responses' })}</h3>
        {openInbox && <button className="text-sm font-semibold" type="button" onClick={openInbox}>{t('ads.responseView', { defaultValue: 'View all' })} <OutArrow /></button>}
      </div>
      {!notes.length && <p className="text-sm text-muted-foreground">{t('ads.responseEmpty', { defaultValue: 'No feedback yet. Responses from sponsored ads will appear here.' })}</p>}
      {(openInbox ? notes.slice(0, 2) : notes).map(n => <article key={n.id} className="flex gap-3 border-t border-foreground/10 pt-3">
        <MessageCircle size={17} className="mt-1 shrink-0"/>
        <div className="min-w-0 flex-1 break-words">
          <div className="flex flex-wrap items-center justify-between gap-2"><strong>{reasonLabel(n.reaction)}</strong><time className="text-xs text-muted-foreground">{n.day}</time></div>
          {n.note && <p dir="auto" className="my-1 whitespace-pre-wrap text-sm">{n.note}</p>}
          <p className="text-xs text-muted-foreground">{n.campaign} · {n.headline} · {n.placement === 'feed' ? t('ads.responseFeed', { defaultValue: 'Feed' }) : t('ads.responseVideo', { defaultValue: 'Support video' })}</p>
        </div>
      </article>)}
      {!openInbox && inbox.hasNextPage && <button type="button" disabled={inbox.isFetching}
        className="w-full rounded-xl border border-foreground/15 py-3" onClick={() => void inbox.fetchNextPage()}>{t('common.showMore', { defaultValue: 'Show more' })}</button>}
    </>}
  </section>;
}
