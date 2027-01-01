/**
 * What the whole overlay does, rather than one widget: scenes, effects,
 * entrances and linked steps.
 *
 * Everything here edits the draft and is played on the preview only. The two
 * buttons marked as live are the exception: a scene is switched and an effect
 * is fired on the stream, on top of what is saved, never the draft with it.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { PageSection, PageTabs } from '@/components/app/page-kit/PageKit';
import { SETTINGS_FIELD_CLASS } from '@/components/app/settings/SettingsRow';
import { formatCount } from '@/lib/format-count';
import type { LiveRule } from '@/lib/live-overlay/rules';
import {
  EFFECTS, LEVEL_STEPS, MAX, MOMENTS, SCENE_IDS, SCENE_MOVES, STEPS, TIERS, defaultSetup,
  type EffectId, type EffectTrigger, type Moment, type SceneId, type SceneSetup, type Sequence, type Step, type StepKind, type StudioFx,
} from '@/lib/live-overlay/fx/config';
import { PACK_IDS, PACK_NAMES } from '@/lib/live-overlay/fx/packs';
import type { OverlayWidget } from '@/lib/live-overlay/types';
import { NumberInput } from '../NumberInput';
import { Field, Toggle } from '../WidgetSettings';
import { Pick, Range, SoundField, TextButton, newId, percent } from './controls';

export interface ShowProps {
  fx: StudioFx;
  widgets: OverlayWidget[];
  rules: readonly LiveRule[];
  wallet?: string | null;
  onFx: (next: StudioFx) => void;
  /** Shown on the preview, and nowhere else. */
  onTryEffect: (effect: EffectId) => void;
  onTrySequence: (s: Sequence) => void;
  onTryArrival: () => void;
  onTryScene: (id: SceneId | null) => void;
  tryingScene: SceneId | null;
  /** Changes what is on the stream now. */
  onLive: (change: (fx: StudioFx) => StudioFx) => void;
  /** The scene viewers have now. */
  liveScene: SceneId | null;
  busy: boolean;
}

const TABS = ['scenes', 'effects', 'entrances', 'sequences'] as const;
type Tab = (typeof TABS)[number];
const packs = PACK_IDS.map((p) => [p, PACK_NAMES[p]] as const);

export function ShowPanel(props: ShowProps) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('scenes');
  return (
    <PageSection title={t('liveStudio.fx.show.title')}>
      <PageTabs size="sm" value={tab} onChange={setTab} tabs={TABS.map((id) => ({ id, label: t(`liveStudio.fx.show.${id}`) }))} />
      <div data-show={tab} className="mt-4">
        {tab === 'scenes' && <Scenes {...props} />}
        {tab === 'effects' && <Effects {...props} />}
        {tab === 'entrances' && <Entrances {...props} />}
        {tab === 'sequences' && <Sequences {...props} />}
      </div>
    </PageSection>
  );
}

const card = 'min-h-11 rounded-xl border border-white/10 px-3 text-left text-sm font-medium text-white aria-pressed:border-white aria-pressed:bg-white/15 [@media(hover:hover)]:hover:bg-white/5';

function Scenes({ fx, onFx, onTryScene, tryingScene, onLive, liveScene, busy }: ShowProps) {
  const { t } = useTranslation();
  const [id, setId] = useState<SceneId>(liveScene ?? 'starting');
  const setup = fx.scenes.setups[id] ?? defaultSetup();
  const set = (change: Partial<SceneSetup>) => onFx({ ...fx, scenes: { ...fx.scenes, setups: { ...fx.scenes.setups, [id]: { ...setup, ...change } } } });
  const timed = id === 'starting' || id === 'intermission' || id === 'brb';
  const named = id === 'interview' || id === 'intermission';
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {SCENE_IDS.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={id === s}
            className={card}
            onClick={() => {
              setId(s);
              if (tryingScene) onTryScene(s);
            }}
          >
            {t(`liveStudio.fx.scenes.${s}`)}
            {liveScene === s && <span className="block text-xs font-semibold text-zinc-300">{t('liveStudio.fx.scenes.onAir')}</span>}
          </button>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('liveStudio.fields.title')}>
          {(f) => <Input id={f} value={setup.title} maxLength={60} onChange={(e) => set({ title: e.target.value })} className={SETTINGS_FIELD_CLASS} />}
        </Field>
        <Field label={t('liveStudio.fields.subtext')}>
          {(f) => <Input id={f} value={setup.subtitle} maxLength={120} onChange={(e) => set({ subtitle: e.target.value })} className={SETTINGS_FIELD_CLASS} />}
        </Field>
        {timed && (
          <Field label={t('liveStudio.fx.scenes.minutes')}>
            {(f) => <NumberInput id={f} min={0} max={120} value={setup.minutes} onValue={(minutes) => set({ minutes })} className={SETTINGS_FIELD_CLASS} />}
          </Field>
        )}
        <Pick label={t('liveStudio.fx.scenes.move')} value={setup.move} options={SCENE_MOVES.map((m) => [m, t(`liveStudio.fx.sceneMoves.${m}`)] as const)} onChange={(move) => set({ move })} />
        <Pick label={t('liveStudio.fx.packs.one')} value={fx.scenes.pack} options={packs} onChange={(pack) => onFx({ ...fx, scenes: { ...fx.scenes, pack } })} />
      </div>
      {named && <Lines label={t(id === 'interview' ? 'liveStudio.fx.scenes.guests' : 'liveStudio.fx.scenes.schedule')} value={setup.names} max={MAX.names} length={40} onChange={(names) => set({ names })} />}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" aria-pressed={tryingScene === id} onClick={() => onTryScene(tryingScene === id ? null : id)}>
          {t(tryingScene === id ? 'liveStudio.fx.stopPreview' : 'liveStudio.fx.tryIt')}
        </Button>
        <Button
          disabled={busy}
          onClick={() => {
            const scenes = fx.scenes;
            onLive((live) => ({ ...live, scenes: { ...scenes, active: liveScene === id ? null : id, since: Date.now() } }));
          }}
        >
          {t(liveScene === id ? 'liveStudio.fx.scenes.takeOff' : 'liveStudio.fx.scenes.putOn')}
        </Button>
      </div>
    </div>
  );
}

/** A short list, one to a line. What is typed stays as typed; only finished lines are kept. */
function Lines({ label, value, max, length, onChange }: { label: string; value: readonly string[]; max: number; length: number; onChange: (v: string[]) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <Field label={label}>
      {(id) => (
        <Textarea
          id={id}
          rows={3}
          value={draft ?? value.join('\n')}
          onChange={(e) => {
            setDraft(e.target.value);
            onChange(e.target.value.split('\n').map((l) => Array.from(l.trim()).slice(0, length).join('')).filter(Boolean).slice(0, max));
          }}
          onBlur={() => setDraft(null)}
          className="rounded-xl border-white/10 bg-white/5 text-white"
        />
      )}
    </Field>
  );
}

/** What sets something off, and from how much. */
function When<T extends { on: Moment; min: number; rule: string }>({ value, rules, onChange }: { value: T; rules: readonly LiveRule[]; onChange: (change: Partial<T>) => void }) {
  const { t } = useTranslation();
  const set = (c: { on?: Moment; min?: number; rule?: string }) => onChange(c as Partial<T>);
  return (
    <>
      <Pick label={t('liveStudio.rules.when')} value={value.on} options={MOMENTS.map((m) => [m, t(`liveStudio.fx.moments.${m}`)] as const)} onChange={(on) => set({ on, min: on === 'goal' ? 100 : on === 'hype' ? 1 : 0, rule: '' })} />
      {(value.on === 'tip' || value.on === 'goal' || value.on === 'hype') && (
        <Field label={t(`liveStudio.fx.min.${value.on}`)}>
          {(id) => <NumberInput id={id} min={value.on === 'tip' ? 0 : 1} max={value.on === 'tip' ? 1_000_000_000 : value.on === 'goal' ? 1000 : 100} value={value.min} onValue={(min) => set({ min })} className={SETTINGS_FIELD_CLASS} />}
        </Field>
      )}
      {value.on === 'rule' && <Pick label={t('liveStudio.fx.whichRule')} value={value.rule} options={[['', t('liveStudio.fx.anyRule')] as const, ...rules.map((r) => [r.id, r.name || t(`liveStudio.rules.triggers.${r.trigger.type}`)] as const)]} onChange={(rule) => set({ rule })} />}
    </>
  );
}

const RemoveButton = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button type="button" aria-label={label} onClick={onClick} className="flex h-11 w-11 flex-none items-center justify-center rounded-lg text-zinc-400 [@media(hover:hover)]:hover:text-white">
    <Trash2 className="h-4 w-4" />
  </button>
);

function Effects({ fx, onFx, rules, onTryEffect, onLive, busy }: ShowProps) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<EffectId>('fireworks');
  const e = fx.effects;
  const set = (change: Partial<StudioFx['effects']>) => onFx({ ...fx, effects: { ...e, ...change } });
  const names = EFFECTS.map((id) => [id, t(`liveStudio.fx.effects.${id}`)] as const);
  const change = (id: string, c: Partial<EffectTrigger>) => set({ triggers: e.triggers.map((x) => (x.id === id ? { ...x, ...c } : x)) });
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {names.map(([id, name]) => (
          <button
            key={id}
            type="button"
            aria-pressed={picked === id}
            className={card}
            onClick={() => {
              setPicked(id);
              onTryEffect(id);
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <Button disabled={busy || !e.on} onClick={() => onLive((live) => ({ ...live, effects: { ...live.effects, fire: { id: newId(), effect: picked, at: Date.now() } } }))}>
        {t('liveStudio.fx.effects.fire', { name: t(`liveStudio.fx.effects.${picked}`) })}
      </Button>
      <Toggle label={t('liveStudio.fx.effects.on')} checked={e.on} onChange={(on) => set({ on })} />
      <Range label={t('liveStudio.fx.look.power')} value={e.power} min={0.2} max={1} step={0.05} show={percent} onChange={(power) => set({ power })} />
      <Toggle label={t('liveStudio.fx.effects.protect')} checked={fx.protect.on} onChange={(on) => onFx({ ...fx, protect: { ...fx.protect, on } })} />
      <ul className="divide-y divide-white/10">
        {e.triggers.map((x) => (
          <li key={x.id} className="flex items-end gap-2 py-3">
            <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-3">
              <When value={x} rules={rules} onChange={(c) => change(x.id, c)} />
              <Pick label={t('liveStudio.fx.effects.play')} value={x.effect} options={names} onChange={(effect) => change(x.id, { effect })} />
            </div>
            <RemoveButton label={t('liveStudio.fx.effects.remove')} onClick={() => set({ triggers: e.triggers.filter((y) => y.id !== x.id) })} />
          </li>
        ))}
      </ul>
      {e.triggers.length < MAX.triggers && (
        <Button variant="outline" onClick={() => set({ triggers: [...e.triggers, { id: newId(), on: 'tip', min: 1000, rule: '', effect: picked }] })}>
          {t('liveStudio.fx.effects.add')}
        </Button>
      )}
    </div>
  );
}

function Entrances({ fx, onFx, onTryArrival }: ShowProps) {
  const { t } = useTranslation();
  const a = fx.arrivals;
  const set = (change: Partial<StudioFx['arrivals']>) => onFx({ ...fx, arrivals: { ...a, ...change } });
  return (
    <div className="space-y-4">
      <Toggle label={t('liveStudio.fx.arrivals.on')} checked={a.on} onChange={(on) => set({ on })} />
      {a.on && (
        <>
          <p className="text-sm text-zinc-300">{t('liveStudio.fx.arrivals.consent')}</p>
          {TIERS.map((tier) => (
            <Toggle key={tier} label={t(`liveStudio.fx.arrivals.${tier}`)} checked={a.tiers[tier]} onChange={(v) => set({ tiers: { ...a.tiers, [tier]: v } })} />
          ))}
          {a.tiers.vip && <Lines label={t('liveStudio.fx.arrivals.vips')} value={a.vips} max={MAX.vips} length={40} onChange={(vips) => set({ vips })} />}
          <div className="grid gap-4 sm:grid-cols-2">
            {a.tiers.level && (
              <Pick label={t('liveStudio.fx.arrivals.minPoints')} value={String(a.minPoints)} options={LEVEL_STEPS.map((n) => [String(n), formatCount(n)] as const)} onChange={(n) => set({ minPoints: Number(n) })} />
            )}
            <Field label={t('liveStudio.fx.arrivals.cooldown')}>
              {(id) => <NumberInput id={id} min={0} max={1440} value={a.cooldownMin} onValue={(cooldownMin) => set({ cooldownMin })} className={SETTINGS_FIELD_CLASS} />}
            </Field>
            <Field label={t('liveStudio.fx.arrivals.group')}>
              {(id) => <NumberInput id={id} min={1} max={20} value={a.groupSec} onValue={(groupSec) => set({ groupSec })} className={SETTINGS_FIELD_CLASS} />}
            </Field>
            <Pick label={t('liveStudio.fx.packs.one')} value={a.pack} options={packs} onChange={(pack) => set({ pack })} />
          </div>
          <Button variant="outline" onClick={onTryArrival}>
            {t('liveStudio.fx.tryIt')}
          </Button>
        </>
      )}
    </div>
  );
}

function Sequences({ fx, onFx, rules, widgets, wallet, onTrySequence }: ShowProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<string | null>(null);
  const all = fx.sequences;
  const set = (sequences: Sequence[]) => onFx({ ...fx, sequences });
  const change = (id: string, c: Partial<Sequence>) => set(all.map((s) => (s.id === id ? { ...s, ...c } : s)));
  const add = () => {
    const id = newId();
    set([...all, { id, on: 'goal', min: 100, rule: '', cooldownSec: 30, enabled: true, steps: [{ kind: 'title', delayMs: 0, value: t('liveOverlay.goalReached') }, { kind: 'effect', delayMs: 800, value: 'fireworks' }] }]);
    setOpen(id);
  };
  const fresh = (kind: StepKind): string => (kind === 'effect' ? 'fireworks' : kind === 'sound' ? 'applause' : kind === 'spotlight' ? widgets[0]?.id ?? '' : '');
  return (
    <div className="space-y-3">
      <ul className="divide-y divide-white/10">
        {all.map((s) => (
          <li key={s.id} className="py-2">
            <div className="flex items-center gap-2">
              <button type="button" aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? null : s.id)} className="min-h-11 min-w-0 flex-1 truncate text-left text-sm font-medium text-white">
                {t(`liveStudio.fx.moments.${s.on}`)}
              </button>
              <Button size="sm" variant="outline" disabled={!s.steps.length} onClick={() => onTrySequence(s)}>
                {t('liveStudio.fx.tryIt')}
              </Button>
              <RemoveButton label={t('liveStudio.fx.sequences.remove')} onClick={() => set(all.filter((x) => x.id !== s.id))} />
            </div>
            {open === s.id && (
              <div className="space-y-4 pb-3 pt-2">
                <Toggle label={t('liveStudio.fx.sequences.on')} checked={s.enabled} onChange={(enabled) => change(s.id, { enabled })} />
                <div className="grid gap-3 sm:grid-cols-3">
                  <When value={s} rules={rules} onChange={(c) => change(s.id, c)} />
                  <Field label={t('liveStudio.rules.cooldown')}>
                    {(id) => <NumberInput id={id} min={0} max={3600} value={s.cooldownSec} onValue={(cooldownSec) => change(s.id, { cooldownSec })} className={SETTINGS_FIELD_CLASS} />}
                  </Field>
                </div>
                <ol className="space-y-3">
                  {s.steps.map((step, i) => {
                    const edit = (c: Partial<Step>) => change(s.id, { steps: s.steps.map((x, j) => (j === i ? { ...x, ...c } : x)) });
                    return (
                      <li key={i} className="flex items-end gap-2">
                        <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-3">
                          <Pick label={t('liveStudio.fx.sequences.step', { n: i + 1 })} value={step.kind} options={STEPS.map((k) => [k, t(`liveStudio.fx.steps.${k}`)] as const)} onChange={(kind) => edit({ kind, value: fresh(kind) })} />
                          {step.kind === 'title' && (
                            <Field label={t('liveStudio.fields.text')}>{(id) => <Input id={id} value={step.value} maxLength={80} onChange={(e) => edit({ value: e.target.value })} className={SETTINGS_FIELD_CLASS} />}</Field>
                          )}
                          {step.kind === 'effect' && <Pick label={t('liveStudio.fx.whichEffect')} value={step.value as EffectId} options={EFFECTS.map((id) => [id, t(`liveStudio.fx.effects.${id}`)] as const)} onChange={(value) => edit({ value })} />}
                          {step.kind === 'sound' && <SoundField wallet={wallet} value={step.value} onChange={(value) => edit({ value: value ?? 'applause' })} />}
                          {step.kind === 'spotlight' && <Pick label={t('liveStudio.widgets')} value={step.value} options={widgets.map((w) => [w.id, t(`liveStudio.kinds.${w.kind}`)] as const)} onChange={(value) => edit({ value })} />}
                          <Field label={t('liveStudio.fx.sequences.wait')}>
                            {(id) => <NumberInput id={id} min={0} max={60} value={Math.round(step.delayMs / 1000)} onValue={(sec) => edit({ delayMs: sec * 1000 })} className={SETTINGS_FIELD_CLASS} />}
                          </Field>
                        </div>
                        <RemoveButton label={t('liveStudio.fx.sequences.removeStep', { n: i + 1 })} onClick={() => change(s.id, { steps: s.steps.filter((_, j) => j !== i) })} />
                      </li>
                    );
                  })}
                </ol>
                {s.steps.length < MAX.steps && <TextButton onClick={() => change(s.id, { steps: [...s.steps, { kind: 'title', delayMs: 1000, value: '' }] })}>{t('liveStudio.fx.sequences.addStep')}</TextButton>}
              </div>
            )}
          </li>
        ))}
      </ul>
      {all.length < MAX.sequences && (
        <Button variant="outline" onClick={add}>
          {t('liveStudio.fx.sequences.add')}
        </Button>
      )}
    </div>
  );
}
