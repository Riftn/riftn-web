import { tools, saveKinds } from '@/lib/community-tools';
import { useCommunityTools, type ChatToolsProps } from '@/lib/use-community-tools';

const button = 'rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-100 bg-white/[0.07] hover:bg-white/15 disabled:opacity-40 focus-visible:outline focus-visible:outline-2';

export function CommunityChatTools(props: ChatToolsProps) {
  const action = useCommunityTools(props);
  const { copy, open } = action;
  return (
    <div className="mb-1">
      <button type="button" aria-expanded={open} onClick={action.toggle}
        className="py-1 pr-3 text-xs font-medium text-zinc-300 hover:text-white">
        {copy.tools} {open ? '−' : '+'}
      </button>
      {open && (
        <section aria-label={copy.tools} className="max-h-48 overflow-y-auto overscroll-contain space-y-2 pb-2">
          <div className="flex flex-wrap gap-1">
            {tools.map(tool => (
              <button key={tool} type="button" className={button} disabled={tool === 'clean' && !action.canClean}
                onClick={() => action.apply(tool)}>{copy[tool]}</button>
            ))}
            {action.undo && <button type="button" className={button} onClick={action.undo}>{copy.undo}</button>}
          </div>
          <p aria-live="polite" className="text-xs text-zinc-300">{action.error || copy.hint}</p>
          <p className="text-xs text-zinc-400">{copy.local} · {action.lines.length}/50</p>
          <div className="flex flex-wrap gap-1">
            {saveKinds.map(kind => (
              <button key={kind} type="button" className={button} disabled={!action.canSave}
                onClick={() => action.save(kind)}>+ {copy[kind]}</button>
            ))}
          </div>
          {action.lines.map((line, i) => (
            <div key={i} className="flex items-center gap-2 text-xs text-zinc-200">
              {line.kind === 'task' && <input type="checkbox" checked={!!line.done}
                aria-label={line.value} onChange={() => action.check(i)} />}
              <details className="min-w-0 flex-1">
                <summary className="cursor-pointer truncate">{copy[line.kind]} · <span className={line.done ? 'line-through' : ''}>{line.value}</span></summary>
                <p className="whitespace-pre-wrap break-words py-1">{line.value}</p>
              </details>
              <button type="button" className={button} onClick={() => action.insert(line)}>{copy.insert}</button>
              <button type="button" className={button} onClick={() => action.remove(i)}>{copy.remove}</button>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
