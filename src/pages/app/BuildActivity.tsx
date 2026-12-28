import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { fitImage } from '@/lib/media-url';
import { useActivity, contributionGrid, breakdown, type Activity } from './useActivity';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';

function Portrait({ person }: { person: Activity }) {
  return person.avatar
    ? <img className="h-8 w-8 rounded-full object-cover" loading="lazy" src={fitImage(person.avatar, 32)} alt="" />
    : <span className="grid h-8 w-8 place-items-center rounded-full bg-zinc-700 text-xs">{person.name.slice(0, 2)}</span>;
}

export function BuildActivity({ preview = false }: { preview?: boolean }) {
  const { t, i18n } = useTranslation();
  const a = useActivity();
  const p = a.selected;
  const grid = p ? contributionGrid(p, a.year) : null;
  /** "12 commits" on the code tab, "12 actions" on the builders tab. */
  const units = (count: number) => t(a.code ? 'buildActivity.commits' : 'buildActivity.actions', { count });
  const day = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short', year: 'numeric' });
  if (a.error) return <button type="button" onClick={a.retry}>{t('buildActivity.retry')}</button>;
  if (!a.history) return <section data-page-bento className="mb-3 rounded-2xl bg-zinc-900 p-3 sm:p-4"><PageRowsLoading rows={4} round label={t('buildActivity.loading')} /></section>;
  return (
    <section data-page-bento className="mb-3 rounded-2xl bg-zinc-900 p-3 text-sm text-white sm:p-4">
      <div className="mb-3 flex flex-wrap gap-4 border-b border-white/10">
        {[t('buildActivity.builders'), t('buildActivity.contributors')].map((label, i) => (
          <button type="button" key={label} aria-pressed={a.code === Boolean(i)}
            className="border-b-2 border-transparent pb-2 aria-pressed:border-current"
            onClick={() => a.changeTab(Boolean(i))}>{label} {i ? a.authors.length : a.builders.length}</button>
        ))}
      </div>
      {p && grid ? <>
        <button type="button" className="mb-3 flex items-center gap-1.5 text-zinc-400" onClick={() => a.open(null)}><ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />{a.code ? t('buildActivity.allContributors') : t('buildActivity.allBuilders')}</button>
        <h2 className="flex items-center gap-2 font-semibold"><Portrait person={p} />{p.name} · {units(p.total)}</h2>
        <p className="my-2 text-xs text-zinc-400">{breakdown(p, t)}</p>
        <div className="flex items-center justify-between">
          <span>{units(grid.total)}</span>
          <select aria-label={t('buildActivity.year')} value={a.year}
            onChange={e => { a.setYear(e.target.value); a.setDate(''); }}>
            {grid.years.map(y => <option key={y} value={y}>{y || t('buildActivity.lastYear')}</option>)}
          </select>
        </div>
        <div key={a.year} className="my-3 overflow-x-auto" ref={el => { if (el && !a.date) el.scrollLeft = el.scrollWidth; }}>
          <div className="grid w-max grid-flow-col grid-rows-7 gap-[3px]" style={{ gridTemplateRows: 'repeat(7,11px)' }}>
            {grid.cells.map(c => <button type="button" key={c.date} disabled={c.hidden} title={day(c.date) + ' · ' + c.count}
              aria-label={day(c.date) + ' · ' + units(c.count)} onClick={() => a.setDate(c.date)}
              style={{ backgroundColor: c.color, visibility: c.hidden ? 'hidden' : 'visible', width: 11, borderRadius: 2 }} />)}
          </div>
        </div>
        <p className="text-xs text-zinc-400">{a.date ? day(a.date) + ' · ' + units(p.days[a.date] ?? 0) : t('buildActivity.pickDay')}</p>
      </> : <>
        {preview ? <div className="flex flex-wrap gap-1.5">
          {a.rows.map(row => <button key={row.id} type="button" title={row.name + ' · ' + units(row.total)}
            aria-label={row.name + ' · ' + units(row.total)} onClick={() => a.open(row)}><Portrait person={row} /></button>)}
        </div> : <>
          <input placeholder={t('buildActivity.findPerson')} aria-label={t('buildActivity.findPerson')} className="w-full rounded-xl border border-white/15 bg-transparent p-2"
            value={a.filter} onChange={e => a.setFilter(e.target.value)} />
          <div className="max-h-80 overflow-auto">
            {a.rows.map(row => <button type="button" key={row.id} onClick={() => a.open(row)}
              className="flex w-full items-center gap-2 border-b border-white/10 py-2 hover:bg-white/5">
              <Portrait person={row} /><span className="truncate">{row.name}</span>
              <span className="ml-auto shrink-0 text-xs text-zinc-400">{units(row.total)}</span>
            </button>)}
            {!a.rows.length && <p className="py-2">{t('buildActivity.noMatches')}</p>}
          </div>
        </>}
      </>}
    </section>
  );
}
