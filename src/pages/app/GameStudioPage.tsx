import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { askConfirm } from '@/lib/ask';
import { useAuth } from '@/contexts/AuthContext';
import { builderApi, builderPricingApi, formatMicrosUsd } from '@/lib/builder/api';
import { fetchBuildListings, publishToArcade, setBuildOnArcade } from '@/lib/builder/arcade';
import { Button } from '@/components/ui/button';
import { KitButton, PageBody, PageEmpty, PageIsland } from '@/components/app/page-kit/PageKit';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';

const prefix = 'Build a playable arcade game with touch and keyboard controls. ';
const busy = new Set(['queued', 'generating', 'publishing', 'updating']);

export default function GameStudioPage() {
  const { walletAddress, openLoginModal } = useAuth();
  const { t } = useTranslation();
  const wallet = walletAddress?.toLowerCase();
  return <>
    <PageIsland title="Game Studio" icon="arcade" className="mx-auto max-w-4xl">
      <Link to="/arcade" className="text-sm underline underline-offset-4">Back to Arcade</Link>
    </PageIsland>
    <PageBody className="mx-auto max-w-4xl">
      {wallet ? <Workspace key={wallet} wallet={wallet} /> : (
        <PageEmpty
          icon="arcade"
          title={t('arcade.studioSignInTitle')}
          body={t('arcade.studioSignInBody')}
          action={<KitButton variant="primary" onClick={() => openLoginModal()}>{t('work.signIn')}</KitButton>}
        />
      )}
    </PageBody>
  </>;
}

function Workspace({ wallet }: { wallet: string }) {
  const cache = useQueryClient();
  const [prompt, setPrompt] = useState('');
  const [target, setTarget] = useState('');
  const [pending, setPending] = useState(false);
  const [all, setAll] = useState(false);
  const [model, setModel] = useState('');
  const pricing = useQuery({ queryKey: ['game-pricing', wallet], queryFn: builderPricingApi.pricing });
  const quote = pricing.data?.models.find(m => m.id === (model || pricing.data?.model));
  const projects = useQuery({
    queryKey: ['game-projects', wallet],
    queryFn: async () => {
      const { projects } = await builderApi.list();
      const listings = await fetchBuildListings(projects.flatMap(p => p.miniapp_app_id ? [p.miniapp_app_id] : []));
      return projects.map(p => ({ ...p, listed: !!(p.miniapp_app_id && listings[p.miniapp_app_id]?.arcade) }));
    },
    refetchInterval: query => query.state.data?.some(p => busy.has(p.status)) ? 5000 : false,
  });
  const selected = projects.data?.find(p => p.id === target);
  const run = async (fn: () => Promise<unknown>) => {
    if (pending) return;
    setPending(true);
    try {
      await fn();
      await Promise.all(['game-projects', 'builder-space', 'arcade-builds'].map(key =>
        cache.invalidateQueries({ queryKey: [key] })));
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not update your game.'); }
    finally { setPending(false); }
  };
  const submit = () => {
    if (!quote || !prompt.trim() || (target && (!selected || busy.has(selected.status)))) return;
    void run(async () => {
      if (target) await builderApi.editGame(target, prompt.trim(), quote.id);
      else await builderApi.createGame(prefix + prompt.trim(), quote.id);
      setPrompt('');
      setTarget('');
      toast.success('Build requested');
    });
  };
  return <div className="space-y-5 text-foreground">
    <section className="space-y-3 rounded-2xl border border-border p-4">
      <h2 className="font-semibold">{selected ? 'Edit ' + selected.name : 'New game'}</h2>
      <textarea aria-label="Game prompt" className="min-h-28 w-full resize-y bg-transparent text-base" disabled={pending}
        placeholder={target ? 'What should the assistant change?' : 'Describe the goal, controls and look of your game…'}
        maxLength={2000 - prefix.length} value={prompt} onChange={e => setPrompt(e.target.value)} />
      <div className="flex flex-wrap items-center gap-3 text-sm">
        {pricing.data && <select aria-label="Model" className="max-w-full rounded-lg bg-background p-2"
          value={quote?.id ?? ''} onChange={e => setModel(e.target.value)}>
          {pricing.data.models.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>}
        {quote && <span>Up to {formatMicrosUsd(quote.maxMicros)} per prompt</span>}
        {pricing.isError && <button onClick={() => void pricing.refetch()}>Retry pricing</button>}
        {target && <Button variant="ghost" disabled={pending} onClick={() => { setTarget(''); setPrompt(''); }}>Cancel</Button>}
        <Button disabled={!quote || !prompt.trim() || pending || (!!target && (!selected || busy.has(selected.status)))} onClick={submit}>
          {target ? 'Apply changes' : 'Build game'}
        </Button>
      </div>
    </section>
    <div className="flex items-center justify-between">
      <h2 className="font-semibold">{all ? 'All projects' : 'My games'}</h2>
      <button className="text-sm underline underline-offset-4" onClick={() => setAll(!all)}>{all ? 'Games only' : 'Find older projects'}</button>
    </div>
    {projects.isLoading && <PageRowsLoading rows={4} label={"Loading projects…"} className="py-2" />}
    {projects.isError && <button onClick={() => void projects.refetch()}>Retry projects</button>}
    {projects.data?.filter(p => all || p.listed || /\b(game|arcade|games)\b/i.test(p.name + ' ' + p.prompt)).map(p =>
      <article key={p.id} className="flex flex-wrap items-center gap-2 border-b border-border pb-4">
        <div className="min-w-0 flex-1 basis-44">
          <h3 className="truncate font-medium">{p.emoji} {p.name || 'New game'}</h3>
          <p className="text-xs text-muted-foreground">{p.listed ? 'On Arcade' : p.status_detail || p.status} · v{p.version}</p>
        </div>
        {!!p.version && <Link className="p-2 text-sm underline" to={'/builder/preview/' + p.id}>Preview</Link>}
        <Button size="sm" variant="ghost" disabled={pending || busy.has(p.status)} onClick={async () => {
          if (target !== p.id && prompt && !(await askConfirm('Discard your current draft?', { action: 'Discard', danger: true }))) return;
          if (target !== p.id) setPrompt('');
          setTarget(p.id);
          document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Game prompt"]')?.focus();
        }}>Edit</Button>
        <Button size="sm" variant="secondary" disabled={pending || !p.version || busy.has(p.status)} onClick={async () => {
          if (p.listed) void run(() => setBuildOnArcade(p.id, wallet, false));
          else if (await askConfirm('Make “' + p.name + '” public and publish it to Arcade?', { action: 'Publish' })) void run(() => publishToArcade(p.id, wallet));
        }}>{p.listed ? 'Unlist' : 'Publish'}</Button>
        <Button size="sm" variant="ghost" className="text-red-500" disabled={pending || busy.has(p.status)} onClick={async () => {
          if (!(await askConfirm('Permanently delete “' + (p.name || 'New game') + '”, all versions, play counts and scores? This cannot be undone.', { action: 'Delete', danger: true }))) return;
          void run(async () => {
            const result = await builderApi.remove(p.id);
            if (!result.ok || (await builderApi.list()).projects.some(row => row.id === p.id)) throw new Error('Deletion could not be verified.');
            if (target === p.id) { setTarget(''); setPrompt(''); }
            toast.success('Project deleted');
          });
        }}>Delete</Button>
      </article>)}
  </div>;
}
