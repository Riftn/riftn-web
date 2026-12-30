import { useState } from 'react';
import { results, type ChoiceProps } from '@/lib/community-choices';
import { formatCount } from '@/lib/format-count';
import { Check } from 'lucide-react';

export function CommunityChoices(props: ChoiceProps) {
  const [open, setOpen] = useState(false);
  const { rows, total, title, summary, hide, hint } = results(props);
  return (
    <div className="mt-2 text-xs text-zinc-100" onClick={event => event.stopPropagation()}
      onDoubleClick={event => event.stopPropagation()} onPointerDown={event => event.stopPropagation()}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-white/15 px-3 py-2 hover:bg-white/10">
        <span className="font-medium">{open ? hide : title}</span>
        <span className="tabular-nums text-zinc-300">{summary}</span>
      </button>
      {open && (
        <div className="mt-2 grid gap-1.5" role="group" aria-label={title}>
          {props.respond && <span className="text-zinc-300">{hint}</span>}
          {rows.map(({ key, label, mine, votes }) => (
            <button type="button" key={key} aria-pressed={mine} disabled={!props.respond}
              onClick={() => props.respond?.(key)}
              className={'relative flex w-full items-center gap-2 overflow-hidden rounded-lg border p-2 text-left enabled:hover:bg-white/10 ' +
                (mine ? 'border-white/60' : 'border-white/15')}>
              <span aria-hidden="true" className="absolute inset-y-0 start-0 bg-white/10"
                style={{ width: (total ? votes / total * 100 : 0) + '%' }} />
              <span>{key}</span>
              <span className="min-w-0 flex-1 text-start [overflow-wrap:anywhere]">{label}</span>
              {mine && <Check aria-hidden className="h-3.5 w-3.5 shrink-0" />}
              <span className="shrink-0 tabular-nums">{formatCount(votes)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
