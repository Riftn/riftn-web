import { useMemo, useState } from 'react';
import { selectedCalendar, type EventTime } from '@/lib/community-calendar';
import { localRange, planEvents, plannerLabels, togglePlan } from '@/lib/event-planner';
import { formatCount } from '@/lib/format-count';
import { sessionLabels } from '@/lib/community-sessions';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { toast } from 'sonner';

export function EventPlanner({ events, language }: { events: readonly EventTime[]; language: string }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(() => new Set());
  const [titles, setTitles] = useState(false);
  const [limit, setLimit] = useState(8);
  const labels = plannerLabels(language);
  const { eligible, count, conflicts } = useMemo(() => planEvents(events, selected), [events, selected]);
  const clear = () => { setSelected(new Set()); setTitles(false); setLimit(8); };
  if (!eligible.length) return null;
  const download = () => {
    const data = selectedCalendar(eligible, selected, titles);
    if (!data) { clear(); toast.error(sessionLabels(language).failed); return; }
    const url = URL.createObjectURL(new Blob([data], { type: 'text/calendar;charset=utf-8' }));
    try {
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'riftn-calendar.ics';
      document.body.appendChild(anchor);
      try { anchor.click(); } finally { anchor.remove(); }
    } finally { window.setTimeout(() => URL.revokeObjectURL(url), 30000); }
  };
  const button = 'rounded-lg border border-white/15 px-3 py-2 text-sm hover:bg-white/10 disabled:opacity-50';
  return (
    <section className="mb-3 text-sm text-zinc-100">
      <KitButton variant="quiet" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? labels.close : labels.title}
      </KitButton>
      {open && (
        <div data-scene-pane="" className="mt-2 space-y-3 rounded-xl border border-white/10 p-3">
          <p className="text-xs text-zinc-300">{labels.hint} {labels.duration}</p>
          <div className="max-h-72 overflow-y-auto divide-y divide-white/10">
            {eligible.slice(0, limit).map(event => (
              <label key={event.event_number} className="flex cursor-pointer items-start gap-3 py-2">
                <input type="checkbox" className="mt-1" checked={selected.has(event.event_number)}
                  onChange={() => setSelected(prev => togglePlan(prev, event.event_number))} />
                <span className="min-w-0 break-words">
                  <bdi>{event.title}</bdi>
                  <span className="block text-xs text-zinc-300">{localRange(event, language)}</span>
                  {conflicts.has(event.event_number) && <span className="block text-xs text-amber-300">{labels.overlap}</span>}
                </span>
              </label>
            ))}
            {eligible.length > limit && <button type="button" className={button} onClick={() => setLimit(n => n + 8)}>{labels.more}</button>}
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={titles} onChange={event => setTitles(event.target.checked)} />
            {labels.titles}
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!count} className={button} onClick={download}>{labels.save} · {formatCount(count)}</button>
            <button type="button" disabled={!selected.size && !titles} className={button} onClick={clear}>{labels.clear}</button>
          </div>
        </div>
      )}
    </section>
  );
}
