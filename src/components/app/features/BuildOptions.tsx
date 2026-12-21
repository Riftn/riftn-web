import React from 'react';
import { buildOptions, type OptionsSource } from '../../../lib/build-options';

export function OptionsTab({ selected, onSelect }: { selected: boolean; onSelect: () => void }) {
  return (
    <button type="button" role="tab" aria-selected={selected} onClick={onSelect}
      className="shrink-0 rounded-lg px-3 py-2 text-sm aria-selected:bg-white/15">
      Options
    </button>
  );
}

interface Props {
  source: OptionsSource;
  openPrompt: (requestId: string, promptId: string) => void;
  loadMore: (cursor: string) => void;
  loading?: boolean;
  retry?: () => void;
}

export function OptionsPanel({ source, openPrompt, loadMore, loading, retry }: Props) {
  const result = buildOptions(source);
  const next = result?.next;
  return (
    <section role="tabpanel" aria-label="Options" aria-busy={!!loading} className="grid gap-3">
      {result?.rows.map(row => (
        <button key={row.requestId} type="button" onClick={() => openPrompt(row.requestId, row.promptId)}
          className="flex flex-wrap items-center gap-2 rounded-xl bg-white/5 p-4 text-left">
          <span className="min-w-0 flex-1 break-words">{row.title}</span>
          {row.waiting && <span className="rounded-full bg-white/15 px-3 py-1 text-xs">Waiting for your answer</span>}
        </button>
      ))}
      {loading ? <p role="status">Loading options…</p>
        : retry ? <button type="button" onClick={retry}>Retry options</button>
        : next ? <button type="button" onClick={() => loadMore(next)}>Load more</button>
        : result && !result.rows.length ? <p>No matching requests waiting for an answer.</p>
        : null}
    </section>
  );
}
