/** The pack library: every look, moving, and the creator's own. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FilePick } from '@/components/app/FilePick';
import { PageSection } from '@/components/app/page-kit/PageKit';
import { SETTINGS_FIELD_CLASS } from '@/components/app/settings/SettingsRow';
import { FrameClock, PictureStore, loadOverlayFonts, prefersReduced, webHost } from '@/lib/live-overlay/fx-web';
import { paintNotice } from '@/lib/live-overlay/fx/alerts';
import { MAX, dress, exportPack, importPack, lookOf, packOf, resolve, withLook, withPack, type CreatorPack, type StudioFx } from '@/lib/live-overlay/fx/config';
import { Kit } from '@/lib/live-overlay/fx/kit';
import { PACKS, PACK_IDS, PACK_NAMES, isPack } from '@/lib/live-overlay/fx/packs';
import { paintGoal } from '@/lib/live-overlay/fx/widgets';
import { clamp01 } from '@/lib/live-overlay/fx/pen';
import type { OverlayWidget } from '@/lib/live-overlay/types';
import { Surface } from '../../overlay/fx/Surface';
import { TextButton, newId } from './controls';

const LOOP_MS = 5200;
const HOLD_MS = 3300;

/** A follow and a goal, wearing the pack, coming and going the way it does. */
function PackPreview({ clock, kit, pack, own }: { clock: FrameClock; kit: Kit; pack: CreatorPack['base']; own?: CreatorPack }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const o = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const style = useMemo(() => resolve(PACKS[pack], own?.look ?? {}), [pack, own]);
  useEffect(() => loadOverlayFonts([style.skin.display]), [style]);
  const start = useRef(performance.now() - PACK_IDS.indexOf(pack) * 170);
  return (
    <div ref={ref} className="aspect-[2/1] w-full overflow-hidden rounded-[10px] bg-[linear-gradient(135deg,#43525c,#4c4038)]">
      {size.w > 0 && (
        <Surface
          clock={clock}
          kind="pack"
          width={size.w}
          height={size.h}
          draw={(p, now) => {
            const { w, h } = size;
            kit.p = p;
            kit.now = now;
            kit.wall = Date.now();
            kit.reduced = prefersReduced();
            const round = kit.reduced ? HOLD_MS * 0.6 : (now - start.current) % LOOP_MS;
            const began = now - round;
            const leaving = round > HOLD_MS;
            const at = leaving ? 1 - clamp01((round - HOLD_MS) / style.exitMs) : clamp01(round / style.enterMs);
            const notice = { key: 'x', moment: 'follow' as const, users: [{ displayName: t('liveStudio.fx.sample.a') }], count: 1, holdMs: HOLD_MS };
            if (!leaving || at > 0) paintNotice(kit, style, { x: w * 0.09, y: h * 0.13, w: w * 0.82, h: h * 0.4 }, notice, at, leaving, began);
            paintGoal(kit, style, { x: w * 0.09, y: h * 0.62, w: w * 0.82, h: h * 0.27 }, { title: t('liveStudio.kinds.goal_bar'), value: 640, target: 1000, unit: '', reachedAge: 1e9 });
          }}
        />
      )}
    </div>
  );
}

interface Props {
  widgets: OverlayWidget[];
  fx: StudioFx;
  selected: OverlayWidget | null;
  onWidgets: (next: OverlayWidget[]) => void;
  onFx: (next: StudioFx) => void;
}

export function PackPanel({ widgets, fx, selected, onWidgets, onFx }: Props) {
  const { t } = useTranslation();
  const [clock] = useState(() => new FrameClock());
  const [kit, setKit] = useState<Kit | null>(null);
  const [name, setName] = useState('');
  useEffect(() => {
    const pictures = new PictureStore();
    setKit(new Kit(webHost({ t: (k, o) => String(t(k, o as never)), pictures })));
    return () => pictures.close();
  }, [t]);

  const target = selected && selected.kind !== 'media' ? selected : null;
  const dressable = widgets.filter((w) => w.kind !== 'media' && (w.kind !== 'tip_alert' || w.settings?.style === 'banner'));
  const worn = target ? packOf(target.settings) : dressable.length && dressable.every((w) => packOf(w.settings) === packOf(dressable[0].settings)) ? packOf(dressable[0].settings) : undefined;
  const wear = (pack: string | null) => onWidgets(widgets.map((w) => (target ? (w.id === target.id ? dress(w, pack, true) : w) : dress(w, pack, false))));

  const base = target ? packOf(target.settings) : null;
  const canSave = !!base && !!name.trim() && fx.packs.length < MAX.packs;
  const save = () => {
    if (!target || !base) return;
    const from = base.startsWith('my:') ? fx.packs.find((p) => `my:${p.id}` === base) : undefined;
    const root = from?.base ?? base;
    if (!isPack(root)) return;
    const own: CreatorPack = { id: newId(), name: name.trim().slice(0, 40), base: root, look: { ...from?.look, ...lookOf(target.settings) } };
    onFx({ ...fx, packs: [...fx.packs, own] });
    // The changes live in the pack now, so the widget no longer repeats them.
    onWidgets(widgets.map((w) => (w.id === target.id ? { ...w, settings: withPack(withLook(w.settings, {}), `my:${own.id}`) } : w)));
    setName('');
  };
  const remove = (pack: CreatorPack) => {
    // Widgets that wore it keep the look it came from.
    onWidgets(widgets.map((w) => (packOf(w.settings) === `my:${pack.id}` ? { ...w, settings: withPack(withLook(w.settings, { ...pack.look, ...lookOf(w.settings) }), pack.base) } : w)));
    onFx({ ...fx, packs: fx.packs.filter((p) => p.id !== pack.id) });
  };
  const bring = async (file: File | undefined) => {
    if (!file) return;
    if (fx.packs.length >= MAX.packs) return void toast.error(t('liveStudio.fx.packs.limit', { count: MAX.packs }));
    const got = file.size > 20_000 ? 'size' : importPack(await file.text(), newId());
    if (typeof got === 'string') return void toast.error(t(`liveStudio.fx.packs.problems.${got}`));
    onFx({ ...fx, packs: [...fx.packs, got] });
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
      {kit && <PackPreview clock={clock} kit={kit} pack={pack} own={own} />}
      <span className="block truncate px-1 pb-0.5 pt-1.5 text-sm font-medium text-white">{title}</span>
    </button>
  );

  return (
    <PageSection title={t('liveStudio.fx.packs.title')}>
      <p className="mb-3 text-sm text-zinc-300">{target ? t('liveStudio.fx.packs.forOne', { widget: t(`liveStudio.kinds.${target.kind}`) }) : t('liveStudio.fx.packs.forAll')}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{PACK_IDS.map((id) => card(id, PACK_NAMES[id], id))}</div>
      {worn && (
        <TextButton onClick={() => wear(null)}>{t('liveStudio.fx.packs.none')}</TextButton>
      )}

      {fx.packs.length > 0 && (
        <>
          <h3 className="mb-2 mt-5 text-sm font-semibold text-white">{t('liveStudio.fx.packs.mine')}</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {fx.packs.map((p) => (
              <div key={p.id}>
                {card(`my:${p.id}`, p.name, p.base, p)}
                <div className="flex flex-wrap">
                  <TextButton label={`${t('liveStudio.fx.packs.export')}: ${p.name}`} onClick={() => send(p)}>{t('liveStudio.fx.packs.export')}</TextButton>
                  <TextButton label={`${t('common.delete')}: ${p.name}`} onClick={() => remove(p)}>{t('common.delete')}</TextButton>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      <div className="mt-4 space-y-2">
        {base && fx.packs.length < MAX.packs && (
          <div className="flex gap-2">
            <Input value={name} maxLength={40} aria-label={t('liveStudio.fx.packs.name')} placeholder={t('liveStudio.fx.packs.name')} onChange={(e) => setName(e.target.value)} className={`${SETTINGS_FIELD_CLASS} min-w-0 flex-1`} />
            <Button variant="outline" disabled={!canSave} onClick={save}>
              {t('liveStudio.fx.packs.save')}
            </Button>
          </div>
        )}
        <FilePick label={t('liveStudio.fx.packs.import')} accept="application/json,.json" onPick={(f) => void bring(f)} />
      </div>
    </PageSection>
  );
}
