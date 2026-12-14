import { useState } from 'react';
import { BuildActivity } from './BuildActivity';
import { clients, useClientTree } from './useClientTree';

export function ClientSource({ close }: { close: () => void }) {
  const tree = useClientTree();
  const [shareLabel, setShareLabel] = useState('Share');
  async function share() {
    const url = 'https://git.riftn.com/build';
    try {
      if (navigator.share) return await navigator.share({ title: 'Riftn Git', url });
      await navigator.clipboard.writeText(url);
      setShareLabel('Link copied');
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      window.prompt('Copy Riftn Git link', url);
    }
  }
  const [people, setPeople] = useState(false);

  const { view, path, client } = tree;
  return (
    <section className="mx-auto h-full w-full max-w-3xl overflow-y-auto px-4 pb-32 pt-4 text-white">
      <button type="button" onClick={close} className="py-3 text-sm text-zinc-400">← Build</button>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Riftn Git</h1>
        <button type="button" onClick={() => void share()} className="rounded-md border border-white/20 px-3 py-2 text-sm">{shareLabel}</button>
      </div>
      <div className="mt-4 flex gap-5 border-b border-white/10">
        {['Repositories', 'People'].map((label, index) =>
          <button type="button" key={label} aria-pressed={people === Boolean(index)} onClick={() => setPeople(Boolean(index))}
            className="border-b-2 border-transparent py-2 aria-pressed:border-[#f78166]">{label}</button>)}
      </div>
      {people ? <BuildActivity /> : <>
      <div className="my-5 flex gap-1 border-b border-white/10">
        {clients.map(name => <button type="button" key={name} aria-pressed={client === name}
          onClick={() => tree.select(name)}
          className="border-b-2 border-transparent px-3 py-3 text-sm text-zinc-400 aria-pressed:border-white aria-pressed:text-white">{name}</button>)}
      </div>
      {client === 'Xbox' && <p className="mb-4 text-sm text-zinc-400">Documentation only</p>}
      <div className="mb-3 flex items-center gap-3 break-all font-mono text-sm">
        {path.length > 0 && <button type="button" aria-label="Parent folder" onClick={tree.up}>↑</button>}
        {[client, ...path.map(item => item.name)].join(' / ')}
      </div>
      <div key={client + JSON.stringify(path)} className="divide-y divide-white/10 overflow-hidden rounded-xl border border-white/10">
        {view.error ? <button type="button" onClick={tree.retry} className="p-4">Unable to load source. Retry</button>
          : view.rows ? view.rows.map(row => (
            <button type="button" key={row.name} onClick={() => tree.open(row)}
              className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left text-sm hover:bg-white/5">
              <span className="break-all">{row.name}</span>
              <span className="shrink-0 text-xs text-zinc-400">{row.type === 'dir' ? '›' : Math.ceil(row.size / 1024) + ' KB'}</span>
            </button>))
          : view.text !== undefined ? <pre dir="ltr" className="overflow-auto p-4 text-xs leading-5">{view.text}</pre>
          : <p role="status" className="p-4">Loading…</p>}
      </div>
      </>}
    </section>
  );
}
