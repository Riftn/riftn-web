/** The pack library: every look, moving, the creator's own, and the ones others share. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FilePick } from '@/components/app/FilePick';
import { PageSection, PageTabs } from '@/components/app/page-kit/PageKit';
import { SETTINGS_FIELD_CLASS } from '@/components/app/settings/SettingsRow';
import { errorCode, isMissing, myShared, packVersions, sameLook, sharePack, stopSharing, takePack, type MySharedPack, type SharedPack } from '@/lib/api/dehub/overlay-packs';
import { isContentModerator } from '@/lib/content-moderator';
import { MAX, dress, exportPack, importPack, lookOf, packOf, withFont, withLook, withPack, type CreatorPack, type StudioFx } from '@/lib/live-overlay/fx/config';
import { PACK_IDS, PACK_NAMES, isPack } from '@/lib/live-overlay/fx/packs';
import type { OverlayWidget } from '@/lib/live-overlay/types';
import { TextButton, newId } from './controls';
import { PackGallery, galleryKey } from './PackGallery';
import { PackPreview, usePreviewKit } from './PackPreview';

const mySharedKey = ['my-shared-packs'] as const;
const TABS = ['riftn', 'mine', 'community'] as const;
type Tab = (typeof TABS)[number];
const REFUSED: Record<string, string> = { PACK_REMOVED: 'removed', PACK_HELD: 'held', PACK_COPY: 'copy' };

interface Props {
  widgets: OverlayWidget[];
  fx: StudioFx;
  selected: OverlayWidget | null;
  wallet?: string | null;
  /** Both at once, so one undo takes back both. */
  onChange: (next: { widgets?: OverlayWidget[]; fx?: StudioFx }) => void;
}

export function PackPanel({ widgets, fx, selected, wallet, onChange }: Props) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const preview = usePreviewKit();
  const [tab, setTab] = useState<Tab>('riftn');
  const [name, setName] = useState('');
  const target = selected && selected.kind !== 'media' ? selected : null;
  const dressable = widgets.filter((w) => w.kind !== 'media' && (w.kind !== 'tip_alert' || w.settings?.style === 'banner'));
  const worn = target ? packOf(target.settings) : dressable.length && dressable.every((w) => packOf(w.settings) === packOf(dressable[0].settings)) ? packOf(dressable[0].settings) : undefined;
  const wear = (pack: string | null) => onChange({ widgets: widgets.map((w) => (target ? (w.id === target.id ? dress(w, pack, true) : w) : dress(w, pack, false))) });

  const base = target ? packOf(target.settings) : null;
  const canSave = !!base && !!name.trim() && fx.packs.length < MAX.packs;
  const save = () => {
    if (!target || !base) return;
    const from = base.startsWith('my:') ? fx.packs.find((p) => `my:${p.id}` === base) : undefined;
    const root = from?.base ?? base;
    if (!isPack(root)) return;
    const own: CreatorPack = { id: newId(), name: name.trim().slice(0, 40), base: root, look: { ...from?.look, ...lookOf(target.settings) } };
    onChange({
      fx: { ...fx, packs: [...fx.packs, own] },
      // The changes live in the pack now, so the widget no longer repeats them.
      widgets: widgets.map((w) => (w.id === target.id ? { ...w, settings: withPack(withLook(w.settings, {}), `my:${own.id}`) } : w)),
    });
    setName('');
    setTab('mine');
  };
  /** The pack the selected widget wears, when the widget has changes the pack does not. */
  const changed = base?.startsWith('my:') && target && Object.keys(lookOf(target.settings)).length ? fx.packs.find((p) => `my:${p.id}` === base) : undefined;
  const keep = (pack: CreatorPack) => {
    // Changed by this creator, it is theirs: it no longer follows the one it was added from.
    const { from: _, ...own } = pack;
    onChange({
      fx: { ...fx, packs: fx.packs.map((p) => (p.id === pack.id ? { ...own, look: { ...pack.look, ...lookOf(target!.settings) } } : p)) },
      widgets: widgets.map((w) => (w.id === target!.id ? { ...w, settings: withLook(w.settings, {}) } : w)),
    });
  };
  const remove = (pack: CreatorPack) => {
    // Widgets that wore it keep the look it came from.
    onChange({
      widgets: widgets.map((w) => (packOf(w.settings) === `my:${pack.id}` ? { ...w, settings: withPack(withLook(w.settings, { ...pack.look, ...lookOf(w.settings) }), pack.base) } : w)),
      fx: { ...fx, packs: fx.packs.filter((p) => p.id !== pack.id) },
    });
  };
  const bring = async (file: File | undefined) => {
    if (!file) return;
    if (fx.packs.length >= MAX.packs) return void toast.error(t('liveStudio.fx.packs.limit', { count: MAX.packs }));
    const got = file.size > 20_000 ? 'size' : importPack(await file.text(), newId());
    if (typeof got === 'string') return void toast.error(t(`liveStudio.fx.packs.problems.${got}`));
    onChange({ fx: { ...fx, packs: [...fx.packs, got] } });
    setTab('mine');
  };

  // ── Shared looks ──────────────────────────────────────────────────────────
  const { data: shared } = useQuery<MySharedPack[]>({ queryKey: mySharedKey, queryFn: myShared, enabled: !!wallet, staleTime: 60_000, retry: (n, err) => !isMissing(err) && n < 2 });
  const followed = fx.packs.flatMap((p) => (p.from ? [p.from.id] : []));
  const { data: newest } = useQuery({ queryKey: ['overlay-pack-versions', ...followed], queryFn: () => packVersions(followed), enabled: followed.length > 0, staleTime: 5 * 60_000, retry: false });
  const settle = () => {
    void queryClient.invalidateQueries({ queryKey: mySharedKey });
    void queryClient.invalidateQueries({ queryKey: galleryKey });
  };
  const refused = (err: unknown) => {
    toast.error(t(`liveStudio.fx.gallery.refused.${REFUSED[errorCode(err)] ?? 'other'}`));
    settle();
  };
  const share = useMutation({
    mutationFn: sharePack,
    onSuccess: () => {
      settle();
      toast.success(t('liveStudio.fx.gallery.shared'));
    },
    onError: refused,
  });
  const unshare = useMutation({ mutationFn: stopSharing, onSuccess: settle, onError: refused });
  /** A shared look put among the creator's own, bringing its typeface. Takes the place of `over` when it is an update. */
  const take = (got: SharedPack, over?: CreatorPack) => {
    if (!over && fx.packs.length >= MAX.packs) return void toast.error(t('liveStudio.fx.packs.limit', { count: MAX.packs }));
    const room = got.font ? withFont(fx, widgets, got.font) : fx;
    if (!room) return void toast.error(t('liveStudio.fx.font.limit', { count: MAX.fonts }));
    const pack = { ...got.pack, id: over?.id ?? newId() };
    onChange({ fx: { ...room, packs: over ? room.packs.map((p) => (p.id === over.id ? pack : p)) : [...room.packs, pack] } });
    toast.success(t(over ? 'liveStudio.fx.gallery.updated' : 'liveStudio.fx.gallery.taken', { name: pack.name }));
  };
  const refresh = useMutation({
    mutationFn: async (pack: CreatorPack) => ({ pack, got: await takePack(pack.from!.id) }),
    onSuccess: ({ pack, got }) => take(got, pack),
    onError: () => toast.error(t('liveStudio.fx.gallery.failed')),
  });
  const sharing = (p: CreatorPack) => {
    if (p.from) {
      const fresh = (newest?.get(p.from.id) ?? 0) > p.from.v;
      return fresh && <TextButton disabled={refresh.isPending} label={`${t('liveStudio.fx.gallery.update')}: ${p.name}`} onClick={() => refresh.mutate(p)}>{t('liveStudio.fx.gallery.update')}</TextButton>;
    }
    if (!shared) return null;
    const mine = shared.find((x) => x.sourceId === p.id);
    if (mine?.status === 'held' || mine?.status === 'removed') return <span className="flex min-h-11 items-center px-2 text-sm text-zinc-300">{t(`liveStudio.fx.gallery.is.${mine.status}`)}</span>;
    const up = mine?.status === 'published';
    return (
      <>
        {(!up || !sameLook(mine.pack, p)) && (
          <TextButton disabled={share.isPending} label={`${t(up ? 'liveStudio.fx.gallery.reshare' : 'liveStudio.fx.gallery.share')}: ${p.name}`} onClick={() => share.mutate(p)}>
            {t(up ? 'liveStudio.fx.gallery.reshare' : 'liveStudio.fx.gallery.share')}
          </TextButton>
        )}
        {up && <TextButton disabled={unshare.isPending} label={`${t('liveStudio.fx.gallery.stop')}: ${p.name}`} onClick={() => unshare.mutate(mine.id)}>{t('liveStudio.fx.gallery.stop')}</TextButton>}
      </>
    );
  };
  const send = (pack: CreatorPack) => {
    const url = URL.createObjectURL(new Blob([exportPack(pack)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${pack.name.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase() || 'pack'}.riftnpack.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const card = (id: string, title: string, pack: CreatorPack['base'], own?: CreatorPack) => (
    <button
      key={id}
      type="button"
      data-pack={id}
      aria-pressed={worn === id}
      onClick={() => wear(id)}
      className="rounded-xl border border-white/10 p-1.5 text-left aria-pressed:border-white aria-pressed:bg-white/10 [@media(hover:hover)]:hover:bg-white/5"
    >
      <PackPreview {...preview} pack={pack} own={own} fonts={fx.fonts} />
      <span className="block truncate px-1 pb-0.5 pt-1.5 text-sm font-medium text-white">{title}</span>
    </button>
  );

  const hint = target ? t('liveStudio.fx.packs.forOne', { widget: t(`liveStudio.kinds.${target.kind}`) }) : t('liveStudio.fx.packs.forAll');
  return (
    <PageSection title={t('liveStudio.fx.packs.title')}>
      <PageTabs size="sm" value={tab} onChange={setTab} tabs={TABS.map((id) => ({ id, label: t(`liveStudio.fx.packs.tabs.${id}`) }))} />
      <div data-packs={tab} className="mt-4">
        {tab === 'riftn' && (
          <>
            <p className="mb-3 text-sm text-zinc-300">{hint}</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{PACK_IDS.map((id) => card(id, PACK_NAMES[id], id))}</div>
          </>
        )}
        {tab === 'mine' && (
          <>
            {fx.packs.length > 0 ? (
              <>
                <p className="mb-3 text-sm text-zinc-300">{hint}</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {fx.packs.map((p) => (
                    <div key={p.id} className="min-w-0">
                      {card(`my:${p.id}`, p.name, p.base, p)}
                      <div className="flex flex-wrap px-2">
                        {sharing(p)}
                        <TextButton label={`${t('liveStudio.fx.packs.export')}: ${p.name}`} onClick={() => send(p)}>{t('liveStudio.fx.packs.export')}</TextButton>
                        <TextButton label={`${t('common.delete')}: ${p.name}`} onClick={() => remove(p)}>{t('common.delete')}</TextButton>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-sm text-zinc-300">{t('liveStudio.fx.packs.noneYet')}</p>
            )}
            <div className="mt-4">
              <FilePick label={t('liveStudio.fx.packs.import')} accept="application/json,.json" onPick={(f) => void bring(f)} />
            </div>
          </>
        )}
        {tab === 'community' && <PackGallery fx={fx} moderator={isContentModerator(wallet)} onAdd={(got) => take(got)} />}
      </div>
      {tab !== 'community' && (
        <div className="mt-4 space-y-2">
          {worn && <TextButton onClick={() => wear(null)}>{t('liveStudio.fx.packs.none')}</TextButton>}
          {changed && (
            <Button variant="outline" onClick={() => keep(changed)}>
              {t('liveStudio.fx.packs.keep', { name: changed.name })}
            </Button>
          )}
          {base && fx.packs.length < MAX.packs && (
            <div className="flex gap-2">
              <Input value={name} maxLength={40} aria-label={t('liveStudio.fx.packs.name')} placeholder={t('liveStudio.fx.packs.name')} onChange={(e) => setName(e.target.value)} className={`${SETTINGS_FIELD_CLASS} min-w-0 flex-1`} />
              <Button variant="outline" disabled={!canSave} onClick={save}>
                {t('liveStudio.fx.packs.save')}
              </Button>
            </div>
          )}
        </div>
      )}
    </PageSection>
  );
}
