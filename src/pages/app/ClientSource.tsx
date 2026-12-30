import { AppState } from '@/components/app/AppState';
import { LoadFailed } from '@/components/app/LoadFailed';
import { askText } from '@/lib/ask';
import { useState } from 'react';
import { ArrowLeft, ChevronRight, CornerLeftUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BuildActivity } from './BuildActivity';
import { clients, useClientTree } from './useClientTree';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';

export function ClientSource({ close }: { close: () => void }) {
  const { t } = useTranslation();
  const tree = useClientTree();
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = 'https://git.riftn.com/build';
    try {
      if (navigator.share) return await navigator.share({ title: 'Riftn Git', url });
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      void askText(t('buildActivity.copyLink'), { value: url, readOnly: true, action: t('common.done') });
    }
  }
  const [people, setPeople] = useState(false);

  const { view, path, client } = tree;
  return (
    <section className="mx-auto h-full w-full max-w-3xl overflow-y-auto px-4 pb-32 pt-4 text-white">
      <button type="button" onClick={close} className="flex min-h-11 min-w-11 items-center gap-1.5 py-3 text-sm text-zinc-400"><ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />{t('buildActivity.backToBuild')}</button>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Riftn Git</h1>
        <button type="button" onClick={() => void share()} className="min-h-11 min-w-11 rounded-md border border-white/20 px-3 py-2 text-sm">{copied ? t('buildActivity.linkCopied') : t('buildActivity.share')}</button>
      </div>
      <div className="mt-4 flex gap-5 border-b border-white/10">
        {[t('buildActivity.repositories'), t('buildActivity.people')].map((label, index) =>
          <button type="button" key={label} aria-pressed={people === Boolean(index)} onClick={() => setPeople(Boolean(index))}
            className="min-h-11 min-w-11 border-b-2 border-transparent py-2 aria-pressed:border-current">{label}</button>)}
      </div>
      {people ? <BuildActivity /> : <>
      <div className="my-5 flex gap-1 border-b border-white/10">
        {clients.map(name => <button type="button" key={name} aria-pressed={client === name}
          onClick={() => tree.select(name)}
          className="min-h-11 min-w-11 border-b-2 border-transparent px-3 py-3 text-sm text-zinc-400 aria-pressed:border-current aria-pressed:text-white">{name}</button>)}
      </div>
      <div className="mb-3 flex items-center gap-3 break-all font-mono text-sm">
        {path.length > 0 && <button type="button" className="grid h-11 w-11 shrink-0 place-items-center" aria-label={t('buildActivity.parentFolder')} onClick={tree.up}><CornerLeftUp className="h-4 w-4" aria-hidden /></button>}
        {[client, ...path.map(item => item.name)].join(' / ')}
      </div>
      <div key={client + JSON.stringify(path)} data-page-bento className="divide-y divide-white/10 overflow-hidden rounded-xl border border-white/10">
        {view.error ? <LoadFailed onRetry={tree.retry} className="[&_button]:!min-h-11 [&_button]:!min-w-11" />
          : view.rows?.length === 0 ? (
            <AppState
              icon="files"
              title={t('savedFolders.emptyFolder')}
              primaryAction={{ label: t('common.retry'), onClick: tree.retry }}
              className="[&_button]:!min-h-11 [&_button]:!min-w-11"
            />
          )
          : view.rows ? view.rows.map(row => (
            <button type="button" key={row.name} onClick={() => tree.open(row)}
              className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left text-sm hover:bg-white/5">
              <span className="min-w-0 break-all">{row.name}</span>
              <span className="max-w-[55%] shrink-0 text-end text-xs text-zinc-400 [overflow-wrap:anywhere]">{tree.docsOnly ? t('buildActivity.docsOnly') : row.type === 'dir' ? <ChevronRight className="h-4 w-4" aria-hidden /> : row.size > 0 ? Math.ceil(row.size / 1024) + ' KB' : null}</span>
            </button>))
          : view.blocked ? <p className="p-4 text-sm text-zinc-400 [overflow-wrap:anywhere]">{t('viralTemplates.previewUnavailable')}</p>
          : view.text !== undefined ? <pre dir="ltr" className="overflow-auto p-4 text-xs leading-5">{view.text}</pre>
          : path[path.length - 1]?.type === 'file' ? (
            <div role="status" aria-label={t('buildActivity.loadingSource')} className="space-y-2 p-4" dir="ltr">
              {[70, 38, 84, 55, 62, 30].map(width =>
                <div key={width} className="theme-skeleton h-3 rounded" style={{ width: width + '%' }} />)}
            </div>
          ) : <PageRowsLoading rows={6} bare oneLine label={t('buildActivity.loadingSource')} className="p-4" />}
      </div>
      </>}
    </section>
  );
}
