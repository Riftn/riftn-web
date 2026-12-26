import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { askConfirm } from '@/lib/ask';
import { useAuth } from '@/contexts/AuthContext';
import { builderApi, builderPricingApi, formatMicrosUsd } from '@/lib/builder/api';
import { fetchBuildListings, publishToArcade, setBuildOnArcade } from '@/lib/builder/arcade';
import { LoadFailed } from '@/components/app/LoadFailed';
import { KitButton, PageBody, PageEmpty, PageIsland, PageRowsLoading, PageSection } from '@/components/app/page-kit/PageKit';
import { Textarea } from '@/components/ui/textarea';

const prefix = 'Build a playable arcade game with touch and keyboard controls. ';
const busy = new Set(['queued', 'generating', 'publishing', 'updating']);

export default function GameStudioPage() {
  const { walletAddress, openLoginModal } = useAuth();
  const { t } = useTranslation();
  const wallet = walletAddress?.toLowerCase();
  return <>
    <PageIsland back backFallback="/arcade" title={t('arcade.studioTitle')} icon="arcade" className="top-0 mx-auto max-w-4xl" />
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
  const { t } = useTranslation();
  const cache = useQueryClient();
  const field = useRef<HTMLTextAreaElement>(null);
  const [prompt, setPrompt] = useState('');
  const [target, setTarget] = useState('');
  const [pending, setPending] = useState(false);
  const [all, setAll] = useState(false);
  const [model, setModel] = useState('');
  const pricing = useQuery({ queryKey: ['game-pricing', wallet], queryFn: builderPricingApi.pricing });
  const quote = pricing.data?.models?.find(m => m.id === (model || pricing.data?.model));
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
    } catch (e) { toast.error(e instanceof Error ? e.message : t('arcade.studioFailed')); }
    finally { setPending(false); }
  };
  const submit = () => {
    if (!quote || !prompt.trim() || (target && (!selected || busy.has(selected.status)))) return;
    void run(async () => {
      if (target) await builderApi.editGame(target, prompt.trim(), quote.id);
      else await builderApi.createGame(prefix + prompt.trim(), quote.id);
      setPrompt('');
      setTarget('');
      toast.success(t('arcade.studioRequested'));
    });
  };
  const games = projects.data?.filter(p => all || p.listed || /\b(game|arcade|games)\b/i.test(p.name + ' ' + p.prompt));
  return <>
    <PageSection title={selected ? t('arcade.studioEditing', { name: selected.name }) : t('arcade.studioNew')}>
      <Textarea ref={field} aria-label={t('arcade.studioAsk')} className="min-h-28 rounded-xl border-white/15 bg-zinc-800 text-white placeholder:text-zinc-500" disabled={pending}
        placeholder={target ? t('arcade.studioAskEdit') : t('arcade.studioAsk')}
        maxLength={2000 - prefix.length} value={prompt} onChange={e => setPrompt(e.target.value)} />
      <div className="mt-3 flex flex-wrap items-center gap-3 text-[13px] text-zinc-400">
        {pricing.data?.models && <select aria-label={t('builder.modelLabel')} className="h-10 max-w-full rounded-xl border border-white/15 bg-zinc-800 px-3 text-sm text-white"
          value={quote?.id ?? ''} onChange={e => setModel(e.target.value)}>
          {pricing.data.models.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>}
        {quote && <span>{t('arcade.studioUpTo', { price: formatMicrosUsd(quote.maxMicros) })}</span>}
      </div>
      {pricing.isLoadingError && <LoadFailed onRetry={pricing.refetch} busy={pricing.isFetching} />}
      <div className="mt-3 flex flex-wrap gap-2">
        <KitButton disabled={!quote || !prompt.trim() || pending || (!!target && (!selected || busy.has(selected.status)))} onClick={submit}>
          {target ? t('arcade.studioApply') : t('arcade.studioBuild')}
        </KitButton>
        {target && <KitButton variant="quiet" disabled={pending} onClick={() => { setTarget(''); setPrompt(''); }}>{t('common.cancel')}</KitButton>}
      </div>
    </PageSection>
    <PageSection>
      <div className="flex flex-wrap gap-2">
        <button type="button" data-kit-chip data-size="sm" data-active={!all || undefined} aria-pressed={!all} onClick={() => setAll(false)}>{t('arcade.studioMine')}</button>
        <button type="button" data-kit-chip data-size="sm" data-active={all || undefined} aria-pressed={all} onClick={() => setAll(true)}>{t('arcade.studioAll')}</button>
      </div>
      {projects.isLoading && <PageRowsLoading rows={4} bare className="pt-4" />}
      {projects.isLoadingError && <LoadFailed onRetry={projects.refetch} busy={projects.isFetching} />}
      {games && !games.length && <PageEmpty icon="arcade" title={t('arcade.studioEmpty')} />}
      {!!games?.length && <div className="mt-2 divide-y divide-white/10">
        {games.map(p => {
          const name = p.name || t('arcade.studioNew');
          return <article key={p.id} className="flex flex-wrap items-center gap-2 py-3">
            <div className="min-w-0 flex-1 basis-44">
              <h3 className="truncate text-sm font-semibold text-white">{p.emoji} {name}</h3>
              <p className="truncate text-xs text-zinc-400">{p.listed ? t('arcade.studioOnArcade') : p.status_detail || p.status} · v{p.version}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {!!p.version && <Link data-kit-chip data-size="sm" to={'/builder/preview/' + p.id}>{t('arcade.studioPreview')}</Link>}
              <button type="button" data-kit-chip data-size="sm" disabled={pending || busy.has(p.status)} onClick={async () => {
                if (target !== p.id && prompt && !(await askConfirm(t('arcade.studioDiscardAsk'), { action: t('arcade.studioDiscard'), danger: true }))) return;
                if (target !== p.id) setPrompt('');
                setTarget(p.id);
                field.current?.focus();
              }}>{t('common.edit')}</button>
              <button type="button" data-kit-chip data-size="sm" disabled={pending || !p.version || busy.has(p.status)} onClick={async () => {
                if (p.listed) void run(() => setBuildOnArcade(p.id, wallet, false));
                else if (await askConfirm(t('arcade.studioPublishAsk', { name }), { action: t('arcade.studioPublish') })) void run(() => publishToArcade(p.id, wallet));
              }}>{p.listed ? t('arcade.studioUnlist') : t('arcade.studioPublish')}</button>
              <button type="button" data-kit-chip data-size="sm" disabled={pending || busy.has(p.status)} onClick={async () => {
                if (!(await askConfirm(t('arcade.studioDeleteAsk', { name }), { action: t('common.delete'), danger: true }))) return;
                void run(async () => {
                  const result = await builderApi.remove(p.id);
                  if (!result.ok || (await builderApi.list()).projects.some(row => row.id === p.id)) throw new Error(t('arcade.studioDeleteUnsure'));
                  if (target === p.id) { setTarget(''); setPrompt(''); }
                  toast.success(t('arcade.studioDeleted'));
                });
              }}><span className="text-red-400">{t('common.delete')}</span></button>
            </div>
          </article>;
        })}
      </div>}
    </PageSection>
  </>;
}
