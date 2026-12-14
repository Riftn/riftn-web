import { useActivity, contributionGrid, breakdown, type Activity } from './useActivity';

function Portrait({ person }: { person: Activity }) {
  return person.avatar
    ? <img className="h-8 w-8 rounded-full object-cover" loading="lazy" src={person.avatar} alt="" />
    : <span className="grid h-8 w-8 place-items-center rounded-full bg-zinc-700 text-xs uppercase">{person.name.slice(0, 2)}</span>;
}

export function BuildActivity({ preview = false }: { preview?: boolean }) {
  const a = useActivity();
  const p = a.selected;
  const grid = p ? contributionGrid(p, a.year) : null;
  const unit = a.code ? 'commits' : 'actions';
  if (a.error) return <button type="button" onClick={a.retry}>Retry loading activity</button>;
  if (!a.history) return <p role="status">Loading activity…</p>;
  return (
    <section className="my-4 rounded-xl border border-white/10 p-4 text-sm text-white">
      <div className="mb-3 flex flex-wrap gap-4 border-b border-white/10">
        {['Builders', 'Contributors'].map((label, i) => (
          <button type="button" key={label} aria-pressed={a.code === Boolean(i)}
            className="border-b-2 border-transparent pb-2 aria-pressed:border-[#f78166]"
            onClick={() => a.changeTab(Boolean(i))}>{label} {i ? a.authors.length : a.builders.length}</button>
        ))}
      </div>
      {p && grid ? <>
        <button type="button" className="mb-3 text-zinc-400" onClick={() => a.open(null)}>← All {a.code ? 'contributors' : 'builders'}</button>
        <h2 className="flex items-center gap-2 font-semibold"><Portrait person={p} />{p.name} · {p.total.toLocaleString()} {unit}</h2>
        <p className="my-2 text-xs text-zinc-400">{breakdown(p)}</p>
        <div className="flex items-center justify-between">
          <span>{grid.total.toLocaleString()} {unit}</span>
          <select className="rounded bg-zinc-800 p-1" aria-label="Activity year" value={a.year}
            onChange={e => { a.setYear(e.target.value); a.setDate(''); }}>
            {grid.years.map(y => <option key={y} value={y}>{y || 'Last year'}</option>)}
          </select>
        </div>
        <div key={a.year} className="my-3 overflow-x-auto" ref={el => { if (el && !a.date) el.scrollLeft = el.scrollWidth; }}>
          <div className="grid w-max grid-flow-col grid-rows-7 gap-[3px]" style={{ gridTemplateRows: 'repeat(7,11px)' }}>
            {grid.cells.map(c => <button type="button" key={c.date} disabled={c.hidden} title={c.date + ' · ' + c.count}
              aria-label={c.date + ' · ' + c.count + ' ' + unit} onClick={() => a.setDate(c.date)}
              style={{ backgroundColor: c.color, visibility: c.hidden ? 'hidden' : 'visible', width: 11, borderRadius: 2 }} />)}
          </div>
        </div>
        <p className="text-xs text-zinc-400">{a.date ? a.date + ' · ' + (p.days[a.date] ?? 0) + ' ' + unit : 'Select a day to see activity in UTC.'}</p>
      </> : <>
        <p className="mb-3 text-xs text-zinc-400">Most active · {a.history.asOf} · {a.history.commits.toLocaleString()} client commits</p>
        {preview ? <div className="flex flex-wrap gap-1.5">
          {a.rows.map(row => <button key={row.id} type="button" title={row.name + ' · ' + row.total + ' ' + unit}
            aria-label={row.name + ' · ' + row.total + ' ' + unit} onClick={() => a.open(row)}><Portrait person={row} /></button>)}
        </div> : <>
          <input placeholder="Find a person" aria-label="Find a person" className="w-full rounded-md border border-white/15 bg-transparent p-2"
            value={a.filter} onChange={e => a.setFilter(e.target.value)} />
          <div className="max-h-80 overflow-auto">
            {a.rows.map(row => <button type="button" key={row.id} onClick={() => a.open(row)}
              className="flex w-full items-center gap-2 border-b border-white/10 py-2 hover:bg-white/5">
              <Portrait person={row} /><span className="truncate">{row.name}</span>
              <span className="ml-auto shrink-0 text-xs text-zinc-400">{row.total.toLocaleString()} {unit}</span>
            </button>)}
            {!a.rows.length && <p className="py-2">No matches</p>}
          </div>
        </>}
      </>}
    </section>
  );
}
