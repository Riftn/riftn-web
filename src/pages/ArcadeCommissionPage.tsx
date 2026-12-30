import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ChevronRight, CircleCheck, Search, Share2, ShieldCheck } from 'lucide-react';
import { SEOHead } from '@/components/SEOHead';
import { ArcadeHead } from '@/components/app/arcade/ArcadeHead';
import { PageEmpty, PageRowsLoading, PageSection, PageTabs } from '@/components/app/page-kit/PageKit';
import { Button } from '@/components/ui/button';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { apiCall, apiRelayBase } from '@/lib/api/dehub/core';
import { isKidsModeLocked } from '@/lib/kids-mode-lock';
import { getAffiliateRef, getAffiliateSubRef } from '@/lib/affiliateRef';
import { withAffiliateRef } from '@/lib/affiliate';
import { commissionCopy } from '@/lib/commission-copy';
import { canonical, categories, privateRequest, useCommission, type CommissionApi, type Tab } from '@/lib/use-commission';

const api: CommissionApi = {
  list: () => apiCall('/api/games/sec'),
  file: body => privateRequest(apiRelayBase() + '/api', 'reports', body, isKidsModeLocked()),
  status: receipt => privateRequest(apiRelayBase() + '/api', 'status', { receipt }, isKidsModeLocked()),
  uuid: () => crypto.randomUUID(),
};
const field = 'block w-full min-h-11 rounded-[10px] border border-current/20 bg-transparent px-3 py-2 text-base font-normal focus-visible:outline focus-visible:outline-2';
const action = 'min-h-11 rounded-[10px] text-sm font-semibold';
const quiet = 'min-h-11 text-sm font-semibold underline-offset-4 hover:underline';
const text = 'break-words [overflow-wrap:anywhere]';

function Registry() {
  const { i18n } = useTranslation();
  const w = commissionCopy(i18n.language);
  const c = useCommission(api);
  const [copied, setCopied] = useState('');
  const [limit, setLimit] = useState(30);
  const d = c.draft;
  const item = c.current;
  const tabs = (['board', 'report', 'track'] as const).map(id => ({ id, label: w[id] }));
  const copy = async (value: string) => {
    try { await navigator.clipboard.writeText(value); setCopied(value); }
    catch { window.prompt(w.copy, value); }
  };
  const share = () => {
    const ref = getAffiliateRef();
    const url = ref ? new URL(withAffiliateRef(canonical, ref, getAffiliateSubRef()), canonical).href : canonical;
    if (navigator.share) void navigator.share({ title: w.title, url }).catch(() => undefined);
    else void copy(url);
  };
  const back = <button className={quiet + ' inline-flex items-center gap-2'} onClick={() => c.go('board')}>
    <ArrowLeft size={17} aria-hidden />{w.board}
  </button>;
  const submit = (label: string, ready: boolean) => <Button className={action + ' w-full'} type="submit" disabled={c.busy || !ready}>
    {c.busy ? w.sending : label}
  </Button>;
  return <PageSection>
    <div className="flex items-center justify-between gap-1">
      <div className="min-w-0 flex-1"><PageTabs<Tab> tabs={tabs} value={c.tab} onChange={next => {
        if (next === 'report' && c.tab !== 'report') c.start();
        else c.go(next);
      }} variant="underline" /></div>
      <button className="flex size-11 shrink-0 items-center justify-center" aria-label={w.share} onClick={share}>
        {copied.startsWith('https:') ? <CircleCheck size={19} /> : <Share2 size={19} />}
      </button>
    </div>
    {c.tab === 'board' && (c.board.isPending ? <PageRowsLoading rows={6} bare oneLine /> :
      c.board.isError ? <PageEmpty title={w.load} action={<Button className={action} onClick={() => void c.board.refetch()}>{w.retry}</Button>} /> :
      item ? <article className={'grid gap-4 ' + text}>
        <div>{back}</div>
        <div>
          <div className="text-sm text-muted-foreground">{w[item.category]}</div>
          <h2 className="text-2xl font-bold">{item.name}</h2>
          {item.aliases && <p className="text-sm">{item.aliases}</p>}
        </div>
        <p className="whitespace-pre-line leading-relaxed">{item.summary}</p>
        <dl className="grid gap-2 text-sm tabular-nums">
          {[[w.reports, item.reports], [w.first, new Date(item.first).toLocaleDateString()], [w.last, new Date(item.latest).toLocaleDateString()]].map(([label, value]) =>
            <div key={label} className="flex justify-between gap-2"><dt>{label}</dt><dd className="font-semibold">{value}</dd></div>)}
        </dl>
        <Button className={action} onClick={() => c.start(item)}>{w.add}</Button>
        <button className={quiet} onClick={() => c.start(item, true)}>{w.correction}</button>
      </article> : !c.board.data.length ? <PageEmpty icon={<ShieldCheck size={36} />} title={w.none}
        action={<Button className={action} onClick={() => c.start()}>{w.new}</Button>} /> : <>
        {c.searchable && <div className="my-3 flex flex-wrap items-center gap-3">
          <label className="relative min-w-32 flex-1">
            <Search size={16} className="absolute start-3 top-3.5" aria-hidden />
            <input type="search" className={field + ' ps-9'} aria-label={w.search} placeholder={w.search} value={c.query} onChange={e => c.setQuery(e.target.value)} />
          </label>
          <button className={quiet} aria-pressed={c.recent} onClick={() => c.setRecent(!c.recent)}>{c.recent ? w.ranked : w.recent}</button>
        </div>}
        {!c.rows.length ? <PageEmpty title={w.noMatch} action={<button className={quiet} onClick={() => c.setQuery('')}>{w.clear}</button>} /> :
          <div>
            <div className="py-2 text-end text-xs font-medium text-muted-foreground">{w.reports}</div>
            {c.rows.slice(0, limit).map(row => <button key={row.id} type="button" onClick={() => c.select(row.id)}
              className="flex min-h-14 w-full items-center gap-3 border-b border-current/10 py-3 text-start hover:bg-foreground/5">
              <span className="w-7 shrink-0 text-sm tabular-nums text-muted-foreground">{row.rank}</span>
              <span className={'min-w-0 flex-1 font-semibold ' + text}>{row.name}</span>
              <span className="font-bold tabular-nums">{row.reports.toLocaleString()}</span><ChevronRight size={17} aria-hidden />
            </button>)}
            {limit < c.rows.length && <button className={quiet + ' w-full'} onClick={() => setLimit(limit + 30)}>{w.more}</button>}
          </div>}
      </>)}
    {c.tab === 'report' && (c.saved ? <div className="grid gap-4 py-8 text-center" role="status">
      <CircleCheck size={32} className="mx-auto" /><h2 className="font-semibold">{w.save}</h2>
      <code className="select-all break-all text-sm">{c.saved}</code>
      <Button className={action} onClick={() => void copy(c.saved)}>{copied === c.saved ? w.copied : w.copy}</Button>
      <button className={quiet} onClick={() => c.start()}>{w.new}</button>
    </div> : <form className="mt-4 grid gap-4 text-sm font-semibold" onSubmit={event => { event.preventDefault(); void c.send(); }}>
      {d.target ? <div><h2 className={text}>{d.subject}</h2><button className={quiet} type="button" onClick={() => c.start()}>{w.new}</button></div> : <>
        <label>{w.name}<input className={field + ' mt-2'} required minLength={2} maxLength={80} value={d.subject} onChange={e => c.change({ subject: e.target.value })} /></label>
        {c.match && <button className={quiet + ' text-start'} type="button" onClick={() => {
          if (c.match) c.change({ target: c.match.id, subject: c.match.name, category: c.match.category });
        }}>{w.match} · {c.match.name}</button>}
        <fieldset><legend>{w.category}</legend><div className="flex flex-wrap gap-x-4">
          {categories.map(category => <label key={category} className="flex min-h-11 items-center gap-2 font-normal">
            <input type="radio" name="category" checked={d.category === category} onChange={() => c.change({ category })} />{w[category]}
          </label>)}
        </div></fieldset>
      </>}
      <label>{d.correction ? w.change : w.details} <span className="text-xs font-normal">({w.minimum} 24)</span>
        <textarea className={field + ' mt-2'} required minLength={24} maxLength={2000} rows={4} value={d.details} onChange={e => c.change({ details: e.target.value })} /></label>
      <label>{w.proof} <span className="text-xs font-normal">({w.minimum} 8)</span>
        <input className={field + ' mt-2'} required minLength={8} maxLength={600} autoComplete="off" value={d.evidence} onChange={e => c.change({ evidence: e.target.value })} /></label>
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
        {w.anonymous}
        <input type="checkbox" className="size-5" checked={d.anonymous} disabled={c.busy}
          onChange={event => c.change({ anonymous: event.target.checked })} />
      </label>
      {!d.anonymous && <label>{w.contact}
        <input className={field + ' mt-2'} value={d.contact} autoComplete="off" required minLength={2} maxLength={80}
          onChange={event => c.change({ contact: event.target.value })} /></label>}
      <p className="text-sm font-normal text-muted-foreground">{w.privacy}</p>
      {c.problem && <p role="alert">{w.error}</p>}{submit(w.send, c.valid)}
    </form>)}
    {c.tab === 'track' && <form className="mt-4 grid gap-4" onSubmit={event => { event.preventDefault(); void c.send(); }}>
      <label className="text-sm font-semibold">{w.receipt}<input className={field + ' mt-2'} autoComplete="off" value={c.receipt} onChange={e => c.check(e.target.value)} /></label>
      {submit(w.check, c.trackable)}
      {c.problem ? <p role="alert">{w.missing}</p> : c.status && <p role="status">{w[c.status.state]}</p>}
      {c.status?.caseId && <button type="button" className={quiet} onClick={() => { c.go('board'); c.select(c.status?.caseId ?? ''); }}>{w.open}</button>}
    </form>}
  </PageSection>;
}

export default function ArcadeCommissionPage() {
  const kids = useKidsModeLock();
  const { i18n } = useTranslation();
  const w = commissionCopy(i18n.language);
  return <main data-glass-page data-theme-page-surface className="min-h-[100dvh] bg-background text-foreground">
    <SEOHead title={w.title + ' | Riftn Arcade'} description={w.blurb} url={canonical} image="https://riftn.com/og/arcade-sec.jpg" />
    <div data-edge-sections className="mx-auto max-w-[740px] px-4 pb-24 pt-6 sm:px-8">
      <ArcadeHead icon={<ShieldCheck aria-hidden size={24} />} title={<><span className="sm:hidden">SEC · {w.short}</span><span className="hidden sm:inline">{w.title}</span></>} />
      {kids ? <PageEmpty title={w.closed} /> : <Registry />}
    </div>
  </main>;
}
