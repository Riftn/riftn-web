import { tools, saveKinds } from '@/lib/community-tools';
import { useCommunityTools, type ChatToolsProps } from '@/lib/use-community-tools';

const button = 'rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-100 bg-white/[0.07] hover:bg-white/15 disabled:opacity-40 focus-visible:outline focus-visible:outline-2';

export function CommunityChatTools(props: ChatToolsProps) {
  const action = useCommunityTools(props);
  const { copy, open, extra } = action;
  const inTopBar = props.open !== undefined;
  return (
    <div className="mb-1">
      {/* In a group's chat the tools open from the + menu beside search, so
          this line only shows while they are open or a writing sprint runs. */}
      {(!inTopBar || open || !!action.sprint) && (
        <button type="button" aria-expanded={open} onClick={action.toggle}
          className="py-1 pr-3 text-xs font-medium text-zinc-300 hover:text-white">
          {(!inTopBar || open) && <>{copy.tools} {open ? '−' : '+'}</>}
          {!open && action.sprint && <span className={inTopBar ? 'tabular-nums' : 'ml-2 tabular-nums'}>{action.sprint}</span>}
        </button>
      )}
      {action.join && <button type="button" className={button} onClick={action.join}>{action.session.join}</button>}
      {action.localTimes && (
        <p className="text-xs whitespace-pre-line text-zinc-200 py-1" aria-live="polite">
          {action.session.local}{'\n'}{action.localTimes}
        </p>
      )}
      {open && (
        <section aria-label={copy.tools} className="max-h-48 overflow-y-auto overscroll-contain space-y-2 pb-2">
          <div className="flex flex-wrap gap-1">
            {action.linked && <button type="button" className={button} onClick={action.linked}>{action.session.linked}</button>}
            {tools.map(tool => (
              <button key={tool} type="button" className={button} disabled={tool === 'clean' && !action.canClean}
                onClick={() => action.apply(tool)}>{copy[tool]}</button>
            ))}
            <button type="button" className={button} title={copy.options} onClick={() => action.onePick(false)}>{action.ballot.single}</button>
            <button type="button" className={button} title={extra.gameHint} onClick={action.games}>{extra.games}</button>
            <button type="button" className={button} title={extra.gameHint} onClick={() => action.onePick(true)}>{action.ballot.games}</button>
            <button type="button" className={button} title={extra.timeHint} onClick={action.times}>{extra.times}</button>
            {action.tasks > 0 && <button type="button" className={button} onClick={action.list}>{extra.tasks} · {action.tasks}</button>}
            {action.undo && <button type="button" className={button} onClick={action.undo}>{copy.undo}</button>}
          </div>
          <p aria-live="polite" className="text-xs text-zinc-300">{action.error || copy.hint}</p>
          <label className="flex items-center gap-2 text-xs text-zinc-200">
            <input type="checkbox" checked={props.cleanOnSend} onChange={props.toggleCleaning} />{extra.privacy}
          </label>
          <div className="flex flex-wrap gap-1 items-center text-xs text-zinc-200 tabular-nums">
            <span className="mr-1">{extra.sprint}</span>
            {action.sprint ? <>
              <span>{action.sprint}</span>
              <button type="button" className={button} onClick={action.stop}>{extra.stop}</button>
            </> : [5, 15, 25].map(minutes => <button key={minutes} type="button" className={button}
                onClick={() => action.begin(minutes)}>{minutes}{'′'}</button>)}
          </div>
          {action.canInvite && (
            <div className="flex flex-wrap gap-1 items-center text-xs text-zinc-200">
              <span className="mr-1">{action.session.invite}</span>
              {[5, 15, 25].map(minutes => <button key={minutes} type="button" className={button}
                aria-label={action.session.invite + ' ' + minutes + '′'} onClick={() => action.invite(minutes)}>{minutes}{'′'}</button>)}
            </div>
          )}
          <p className="text-xs text-zinc-400">{copy.local} · {action.lines.length}/50</p>
          <div className="flex flex-wrap gap-1">
            {saveKinds.map(kind => (
              <button key={kind} type="button" className={button} disabled={!action.canSave}
                onClick={() => action.save(kind)}>+ {copy[kind]}</button>
            ))}
          </div>
          {action.lines.length > 1 && <input type="search" value={action.query} aria-label={extra.find}
            placeholder={extra.find} onChange={e => action.setQuery(e.target.value)}
            className="w-full rounded-lg bg-white/5 px-3 py-2 text-sm text-zinc-100" />}
          {action.matches.map(({ line, i }) => (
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
