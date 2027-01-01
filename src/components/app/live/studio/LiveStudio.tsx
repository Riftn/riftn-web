/**
 * Live Studio: where a creator builds the overlay every viewer sees over their
 * streams.
 *
 * Edits are a local draft until Save; a save goes to the stream API, which
 * tells any stream the creator is live on to redraw. Test alerts go through the
 * API too, into the creator's private control room, so a test proves the whole
 * path and still never reaches a viewer.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { ChevronDown, ChevronUp, Trash2 } from 'lucide-react';
import Plus from "@/components/ui/cut-icons/add";
import Redo from "@/components/ui/cut-icons/redo";
import Undo from "@/components/ui/cut-icons/undo";
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PageSection, PageTabs } from '@/components/app/page-kit/PageKit';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { StudioGroup } from './studio-groups';
import { cn } from '@/lib/utils';
import { getMyOverlay, getMyRules, saveMyOverlay, type MyRules, sendOverlayTest, type OverlayTestKind } from '@/lib/api/dehub/live-overlay';
import { drawOrder, tipGoalSizes } from '@/lib/live-overlay/layout';
import { MAX_WIDGETS, OVERLAY_KINDS, isKnownKind, newWidget, type OverlayKind } from '@/lib/live-overlay/registry';
import type { CreatorOverlay, OverlayRect, OverlayRenderIn, OverlayWidget } from '@/lib/live-overlay/types';
import { ObsPanel, WidgetLink } from './ObsPanel';
import { createOverlayEventBus, OverlayEventContext } from '../overlay/overlay-events';
import { createRuleBus, RuleAudio, RuleBusContext } from '../overlay/rule-bus';
import { RulesPanel, myRulesKey } from './RulesPanel';
import { ModerationPanel } from './ModerationPanel';
import { StreamBotPanel } from './StreamBotPanel';
import { PollPanel } from './PollPanel';
import { RecapPanel } from './RecapPanel';
import { HighlightsPanel } from './HighlightsPanel';
import { RunningStream } from './RunningStream';
import { QuickControls } from './QuickControls';
import { SubathonPanel } from './SubathonPanel';
import { PointsPanel } from './PointsPanel';
import { RewardsPanel } from './RewardsPanel';
import { PetPanel } from './PetPanel';
import { OverlayCreatorContext, SubathonContext } from '../overlay/subathon';
import { HypeContext } from '../overlay/hype-train';
import { BadgesPanel } from './BadgesPanel';
import { DestinationsPanel } from './DestinationsPanel';
import type { HypeTrain } from '@/lib/api/dehub/live-hype';
import { getMySubathon, type MySubathon } from '@/lib/api/dehub/live-subathon';
import { PollContext } from '../overlay/poll';
import { getMyPoll } from '@/lib/api/dehub/live-polls';
import { samplePoll, type LivePoll } from '@/lib/live-overlay/polls';
import { StudioStage } from './StudioStage';
import { WidgetSettings } from './WidgetSettings';
import { History, inSafeZone, reorder } from '@/lib/live-overlay/fx/canvas';
import { FX_KIND, MAX, checkSave, emptyFx, packFx, survived, unpackFx, withFont, withLive, type LayoutPreset, type SceneId, type StudioFx } from '@/lib/live-overlay/fx/config';
import { inTurns } from '@/lib/live-overlay/fx/turns';
import type { Stage } from '@/lib/live-overlay/fx/stage';
import type { FxSamples } from '../overlay/fx/FxLayer';
import { PackPanel } from './fx/PackPanel';
import { LookEditor } from './fx/LookEditor';
import { ShowPanel } from './fx/ShowPanel';
import { GamePanel } from './fx/GamePanel';
import { PresetPanel } from './fx/PresetPanel';
import { TextButton } from './fx/controls';
import { playSample } from './fx/play-sample';
import { VerticalCropPanel } from './VerticalCropPanel';
import type { VerticalCrop } from '@/lib/live-overlay/vertical-crop';
import { LoadFailed } from '@/components/app/LoadFailed';
import { pollLoaded } from '@/lib/poll-loaded';

export const myOverlayKey = ['my-overlay'] as const;

const TESTS: OverlayTestKind[] = ['tip', 'follow', 'subscribe', 'share', 'join'];
const PREVIEW_STATS = { totalTips: 0, followers: 0 };

/** More than one overlay holds. The message says what to take out. */
class NoRoom extends Error {}

export function LiveStudio() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { walletAddress } = useAuth();
  // Go Live sends a creator here with ?recap=<streamId> when they end a stream.
  const [params] = useSearchParams();
  const justEnded = params.get('recap');
  const { data, isLoading, refetch } = useQuery<CreatorOverlay>({
    queryKey: myOverlayKey,
    queryFn: getMyOverlay,
    staleTime: 15_000,
    // Keeps "OBS connected" honest while the page is open: an OBS page checks
    // in every minute and the server forgets it after ninety seconds.
    refetchInterval: pollLoaded(30_000),
  });

  const [widgets, setWidgets] = useState<OverlayWidget[]>([]);
  const [fx, setFx] = useState<StudioFx>(emptyFx);
  // Extras this page cannot read: saved by a newer Riftn, or not whole. They are saved back exactly as they came.
  const [held, setHeld] = useState<{ why: 'newer' | 'damaged'; carriers: OverlayWidget[] } | null>(null);
  const [renderIn, setRenderIn] = useState<OverlayRenderIn>('app');
  const [verticalCrop, setVerticalCrop] = useState<VerticalCrop | null>(null);
  const [dirty, setDirty] = useState(false);
  // How many changes there have been, so a save knows whether more came after it.
  const changes = useRef(0);
  const asOf = changes.current;
  const touched = () => {
    changes.current += 1;
    setDirty(true);
  };
  const [turn] = useState(inTurns);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [portrait, setPortrait] = useState(false);
  const loadedVersion = useRef<number | null>(null);
  const [history] = useState(() => new History<{ widgets: OverlayWidget[]; fx: StudioFx }>());
  const [safe, setSafe] = useState(false);
  const [trying, setTrying] = useState<{ id: SceneId; since: number } | null>(null);
  const stage = useRef<Stage | null>(null);

  // Take the saved overlay as the draft — once, and again whenever a newer
  // version arrives while there is nothing unsaved to lose.
  useEffect(() => {
    if (!data) return;
    if (loadedVersion.current === data.version) return;
    if (dirty && loadedVersion.current !== null) return;
    loadedVersion.current = data.version;
    const read = unpackFx(data.widgets);
    setWidgets(data.widgets.filter((w) => w.kind !== FX_KIND));
    setFx(read.fx);
    setHeld(read.state === 'newer' || read.state === 'damaged' ? { why: read.state, carriers: data.widgets.filter((w) => w.kind === FX_KIND) } : null);
    setRenderIn(data.renderIn);
    setVerticalCrop(data.verticalCrop ?? null);
  }, [data, dirty]);

  const chooseVerticalCrop = (next: VerticalCrop) => {
    setVerticalCrop(next);
    touched();
  };

  const chooseRenderIn = (next: OverlayRenderIn) => {
    setRenderIn(next);
    touched();
  };

  // Every change goes through here, so every change can be undone. One drag, or
  // one slider being pulled, is one step. Read from a ref: a panel may change
  // the widgets and the extras in the same tap.
  const draft = useRef({ widgets, fx });
  draft.current = { widgets, fx };
  const change = (next: Partial<{ widgets: OverlayWidget[]; fx: StudioFx }>, tag = '') => {
    history.note(draft.current, tag);
    draft.current = { ...draft.current, ...next };
    setWidgets(draft.current.widgets);
    setFx(draft.current.fx);
    touched();
  };
  const edit = (next: OverlayWidget[], tag?: string) => change({ widgets: next }, tag);
  const editFx = (next: StudioFx) => change({ fx: next }, 'fx');
  const step = (way: 'undo' | 'redo') => {
    const to = history[way](draft.current);
    if (!to) return;
    draft.current = to;
    setWidgets(to.widgets);
    setFx(to.fx);
    touched();
  };
  const update = (id: string, patch: Partial<OverlayWidget>, tag?: string) =>
    edit(draft.current.widgets.map((w) => (w.id === id ? { ...w, ...patch } : w)), tag);

  const selected = widgets.find((w) => w.id === selectedId) ?? null;
  const sizes = tipGoalSizes(selected, portrait);

  /** What a save sends: the widgets, with the extras riding along. */
  const sending = (list: OverlayWidget[], extras = fx) => (held ? [...list, ...held.carriers] : packFx(list, extras));

  /** Why this cannot be saved, and what to take out. Null when it can. */
  const problem = (list: OverlayWidget[], extras: StudioFx): string | null => {
    const full = checkSave(list, extras);
    if (!full) return null;
    if (full.why === 'widget') return t('liveStudio.fx.full.widget', { widget: isKnownKind(full.kind) ? t(`liveStudio.kinds.${full.kind}`) : full.kind });
    const what = t(`liveStudio.fx.full.parts.${full.heavy}`);
    if (full.why === 'widgets') return t('liveStudio.fx.full.widgets', { count: full.over, what });
    return t('liveStudio.fx.full.total', { percent: Math.max(1, Math.ceil(full.share * 100)), what });
  };

  const add = (kind: OverlayKind) => {
    if (sending([...widgets, newWidget(kind, widgets)]).length > MAX_WIDGETS) {
      toast.error(t('liveStudio.limit'));
      return;
    }
    const widget = newWidget(kind, widgets);
    edit([...widgets, widget]);
    setSelectedId(widget.id);
  };

  const remove = (id: string) => {
    edit(widgets.filter((w) => w.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  const move = (id: string, rect: OverlayRect) => update(id, portrait ? { portrait: rect } : { landscape: rect }, `move:${id}`);

  const save = useMutation({
    mutationFn: () => turn(async () => {
      const now = unpackFx(queryClient.getQueryData<CreatorOverlay>(myOverlayKey)?.widgets);
      const sent = sending(widgets, now.state === 'ok' ? withLive(fx, now.fx) : fx);
      // The server takes all of it or none, so what will not fit is never sent.
      const full = problem(sent, fx);
      if (full) throw new NoRoom(full);
      const saved = await saveMyOverlay({ renderIn, widgets: sent, verticalCrop });
      loadedVersion.current = saved.version;
      queryClient.setQueryData(myOverlayKey, saved);
      return { kept: survived(sent, saved.widgets), asOf };
    }),
    onSuccess: ({ kept, asOf }) => {
      // Changed while it was on its way, or not all kept: there is still something to save.
      if (kept && asOf === changes.current) setDirty(false);
      if (kept) toast.success(t('liveStudio.saved'));
      else toast.error(t('liveStudio.fx.notKept'));
    },
    onError: (err) => toast.error(err instanceof NoRoom ? err.message : t('liveStudio.saveFailed')),
  });

  // Switching a scene, firing an effect or starting a game happens now, on top
  // of the overlay the stream has. The draft is not sent with it.
  const onAir = useMutation({
    mutationFn: (alter: (fx: StudioFx) => StudioFx) => turn(async () => {
      const base = await getMyOverlay();
      const read = unpackFx(base.widgets);
      if (read.state === 'newer' || read.state === 'damaged') throw new Error(read.state);
      const next = alter(read.fx);
      const sent = packFx(base.widgets, next);
      const full = problem(sent, next);
      if (full) throw new NoRoom(full);
      const saved = await saveMyOverlay({ renderIn: base.renderIn, widgets: sent, verticalCrop: base.verticalCrop ?? null });
      if (!survived(sent, saved.widgets)) throw new Error('not kept');
      loadedVersion.current = saved.version;
      queryClient.setQueryData(myOverlayKey, saved);
      return next;
    }),
    onSuccess: (next) => {
      // With nothing unsaved the draft is simply what was saved.
      setFx((mine) => (dirty ? withLive(mine, next) : next));
    },
    onError: (err) => {
      const why = err instanceof Error ? err.message : '';
      toast.error(err instanceof NoRoom ? why : t(why === 'not kept' ? 'liveStudio.fx.notKept' : why === 'newer' || why === 'damaged' ? `liveStudio.fx.${why}` : 'liveStudio.saveFailed'));
    },
  });
  const liveNow = useMemo(() => unpackFx(data?.widgets).fx, [data]);
  const goLive = (alter: (fx: StudioFx) => StudioFx) => onAir.mutateAsync(alter).then(() => true, () => false);
  const { data: myRules } = useQuery<MyRules>({ queryKey: myRulesKey, queryFn: getMyRules, staleTime: 15_000 });

  // The preview shows a scene only while the creator is trying it: one that is
  // on air would otherwise sit over the layout being arranged.
  const previewFx = useMemo<StudioFx>(
    () => ({ ...fx, scenes: { ...fx.scenes, active: trying?.id ?? null, since: trying?.since ?? 0 } }),
    [fx, trying],
  );
  const samples = useMemo<FxSamples>(() => {
    const people = ['a', 'b', 'c'].map((k, i) => ({ address: `sample-${i}`, displayName: t(`liveStudio.fx.sample.${k}`) }));
    return {
      supporters: people.map((p, i) => ({ ...p, total: [48_000, 21_500, 9_000][i] })),
      points: people.map((p, i) => ({ ...p, points: [1_240, 860, 410][i] })),
      level: { level: 7, progressToNext: 0.62, currentStreakWeeks: 3 },
    };
  }, [t]);
  const applyLayout = (p: LayoutPreset) => {
    change({ widgets: p.widgets.map((w) => ({ ...w })) });
    setSelectedId(null);
  };

  // The creator's live poll, kept current by the control room below. The
  // preview shows it, or a stand-in so the poll widget can be placed offline.
  const [poll, setPoll] = useState<LivePoll | null>(null);
  const pollRef = useRef<LivePoll | null>(null);
  pollRef.current = poll;
  useEffect(() => {
    let cancelled = false;
    getMyPoll()
      .then((p) => !cancelled && setPoll(p))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  // The creator's subathon, kept current by the control room below. The
  // preview runs a stand-in countdown so the timer can be placed offline.
  const [subathon, setSubathon] = useState<MySubathon | null>(null);
  useEffect(() => {
    let cancelled = false;
    getMySubathon()
      .then((s) => !cancelled && setSubathon(s))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  const previewSubathon = useMemo(
    () =>
      subathon?.running && subathon.endsAt
        ? { running: true, endsAt: subathon.endsAt, lastAdd: null }
        : { running: true, endsAt: new Date(Date.now() + 3_600_000).toISOString(), lastAdd: null },
    [subathon],
  );

  // A train two-thirds into level 2, so the widget has something to show while it is placed.
  const previewHype = useMemo<HypeTrain>(
    () => ({
      streamId: 'preview', active: true, points: 2300, level: 2, completed: 1, into: 1300, need: 2000,
      startedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 4 * 60_000).toISOString(),
      contributors: 6, top: [],
    }),
    [],
  );

  const previewPoll = useMemo(
    () =>
      poll ??
      samplePoll(t('liveStudio.polls.questionPlaceholder'), [
        t('liveStudio.polls.sample.a'),
        t('liveStudio.polls.sample.b'),
        t('liveStudio.polls.sample.c'),
      ]),
    [poll, t],
  );

  // Test alerts come back through the control room and play on the preview.
  const bus = useMemo(() => createOverlayEventBus(), []);
  const ruleBus = useMemo(() => createRuleBus(), []);
  const token = data?.token;
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    let sub: { leave: () => void } | null = null;
    import('@/lib/api/dehub/overlay-control')
      .then(({ watchOverlayControl }) => {
        if (cancelled) return;
        sub = watchOverlayControl(token, 'studio', {
          onTest: (events) => events.forEach((event) => bus.publish(event)),
          onRule: (fired) => ruleBus.publish(fired),
          // The socket is shared with any live card still mounted, so a poll
          // from someone else's stream can arrive here too: only ours counts.
          onSubathon: (update) => setSubathon((prev) => (prev ? { ...prev, running: update.running, endsAt: update.endsAt } : prev)),
          onPoll: (incoming) =>
            pollRef.current?.id === incoming.id
              ? setPoll(incoming)
              : void getMyPoll()
                  .then(setPoll)
                  .catch(() => undefined),
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      sub?.leave();
    };
  }, [token, bus, ruleBus]);

  const covered = !!selected?.enabled && inSafeZone(portrait ? selected.portrait : selected.landscape, portrait);

  const test = useMutation({
    mutationFn: (kind: OverlayTestKind) =>
      sendOverlayTest(kind, kind === 'tip' ? { amount: 250_000, message: t('liveStudio.testMessage') } : {}),
    onError: () => toast.error(t('liveStudio.testFailed')),
  });

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-3">
        <PageSection title={t('liveStudio.controls.title')}><PageRowsLoading rows={3} bare oneLine label={t('common.loading')} /></PageSection>
        <PageSection title={t('liveStudio.destinations.title')}><PageRowsLoading rows={2} /></PageSection>
      </div>
    );
  }
  if (!data) {
    return <LoadFailed icon="live" size="section" onRetry={refetch} />;
  }

  // The one in front comes first, as it does on the picture.
  const layers = drawOrder(widgets).slice().reverse();

  const previewTabs = (
    <PageTabs
      size="sm"
      value={portrait ? 'portrait' : 'landscape'}
      onChange={(id) => setPortrait(id === 'portrait')}
      tabs={[
        { id: 'landscape', label: t('liveStudio.landscape') },
        { id: 'portrait', label: t('liveStudio.portrait') },
      ]}
    />
  );

  return (
    <div data-live-studio className="mx-auto w-full max-w-3xl space-y-10 pb-24">
      {justEnded && <RecapPanel address={walletAddress} streamId={justEnded} />}

      <StudioGroup id="stream" title={t('liveStudio.groups.stream')}>
        <RunningStream address={walletAddress} />
        <QuickControls overlay={data} queryKey={myOverlayKey} />
        <DestinationsPanel address={walletAddress} />
        <ObsPanel
          token={data.token}
          renderIn={renderIn}
          obsConnected={data.obsConnected}
          onRenderIn={chooseRenderIn}
        />
      </StudioGroup>

      <StudioGroup id="overlay" title={t('liveStudio.groups.overlay')}>
        <PageSection
          title={t('liveStudio.widgets')}
          action={
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline">
                  <Plus className="mr-1 h-4 w-4" />
                  {t('liveStudio.addWidget')}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                {OVERLAY_KINDS.map((kind) => (
                  <DropdownMenuItem key={kind} onSelect={() => add(kind)} className="text-sm font-medium">
                    {t(`liveStudio.kinds.${kind}`)}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          }
        >
          {widgets.length === 0 ? (
            <p className="text-sm text-zinc-400">{t('liveStudio.empty')}</p>
          ) : (
            <ul className="-mx-2 space-y-1">
              {layers.map((w, i) => (
                <li
                  key={w.id}
                  data-active={w.id === selectedId ? 'true' : undefined}
                  className={cn(
                    'flex items-center gap-3 rounded-lg px-2 py-1.5',
                    w.id === selectedId ? 'bg-white/10' : '[@media(hover:hover)]:hover:bg-white/5',
                  )}
                >
                  <button type="button" aria-pressed={w.id === selectedId} onClick={() => setSelectedId(w.id)} className="min-h-11 min-w-0 flex-1 truncate py-1 text-left text-sm text-white">
                    {isKnownKind(w.kind) ? t(`liveStudio.kinds.${w.kind}`) : w.kind}
                  </button>
                  {w.id === selectedId && layers.length > 1 && (
                    <span className="flex flex-none">
                      <button type="button" disabled={i === 0} aria-label={t('liveStudio.fx.forward')} title={t('liveStudio.fx.forward')} onClick={() => edit(reorder(widgets, w.id, 1))} className="flex h-11 w-11 items-center justify-center rounded-md text-zinc-300 disabled:opacity-45 [@media(hover:hover)]:hover:text-white">
                        <ChevronUp className="h-4 w-4" />
                      </button>
                      <button type="button" disabled={i === layers.length - 1} aria-label={t('liveStudio.fx.back')} title={t('liveStudio.fx.back')} onClick={() => edit(reorder(widgets, w.id, -1))} className="flex h-11 w-11 items-center justify-center rounded-md text-zinc-300 disabled:opacity-45 [@media(hover:hover)]:hover:text-white">
                        <ChevronDown className="h-4 w-4" />
                      </button>
                    </span>
                  )}
                  <Switch
                    checked={w.enabled}
                    onCheckedChange={(v) => update(w.id, { enabled: v })}
                    aria-label={t('liveStudio.visible')}
                  />
                  <button
                    onClick={() => remove(w.id)}
                    aria-label={t('liveStudio.remove')}
                    className="flex h-11 w-11 flex-none items-center justify-center rounded-md text-zinc-400 [@media(hover:hover)]:hover:bg-white/10 [@media(hover:hover)]:hover:text-white"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {selected && (
            <div className="mt-4 border-t border-white/10 pt-4">
                <h3 className="mb-3 text-sm font-semibold text-white">{t(`liveStudio.kinds.${selected.kind}`)}</h3>
                <WidgetLink token={data.token} widgetId={selected.id} />
                {sizes.length > 0 && (
                  <fieldset className="mb-4">
                    <legend className="mb-1.5 text-sm font-medium text-white">{t('editor.motion.size')}</legend>
                    <div className="grid grid-cols-5 gap-2">
                      {sizes.map(({ label, selected: active, rect }) => (
                        <button
                          key={label}
                          type="button"
                          aria-pressed={active}
                          onClick={() => move(selected.id, rect)}
                          className="rounded-xl border border-white/10 py-2 text-sm font-medium text-white aria-pressed:border-white aria-pressed:bg-white/15"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                )}
                <WidgetSettings widget={selected} onChange={(settings) => update(selected.id, { settings }, `set:${selected.id}`)} />
                {!held && (
                  <LookEditor
                    key={selected.id}
                    widget={selected}
                    packs={fx.packs}
                    fonts={fx.fonts}
                    wallet={walletAddress}
                    onChange={(settings) => update(selected.id, { settings }, `look:${selected.id}`)}
                    onFont={(font, settings) => {
                      const next = withFont(draft.current.fx, draft.current.widgets, font);
                      if (!next) return void toast.error(t('liveStudio.fx.font.limit', { count: MAX.fonts }));
                      change({ fx: next, widgets: draft.current.widgets.map((w) => (w.id === selected.id ? { ...w, settings } : w)) });
                    }}
                    onPlay={() => playSample(selected, { bus, ruleBus, stage: stage.current, t })}
                  />
                )}
            </div>
          )}
        </PageSection>

        <PageSection title={t('liveStudio.preview')} action={previewTabs}>
          <OverlayEventContext.Provider value={bus}>
            <RuleBusContext.Provider value={ruleBus}>
              <RuleAudio playLive={false} />
              <PollContext.Provider value={{ poll: previewPoll, myVote: null, interactive: false }}>
              <SubathonContext.Provider value={previewSubathon}>
              <HypeContext.Provider value={previewHype}>
              <OverlayCreatorContext.Provider value={walletAddress ?? ''}>
                <StudioStage
                  widgets={widgets}
                  fx={previewFx}
                  portrait={portrait}
                  selectedId={selectedId}
                  stats={PREVIEW_STATS}
                  poll={previewPoll}
                  subathon={previewSubathon}
                  hype={previewHype}
                  samples={samples}
                  creator={walletAddress ?? ''}
                  safe={safe}
                  onSelect={setSelectedId}
                  onMove={move}
                  onProtect={(rect) => change({ fx: { ...draft.current.fx, protect: { ...draft.current.fx.protect, [portrait ? 'portrait' : 'landscape']: rect } } }, 'protect')}
                  onStage={(s) => (stage.current = s)}
                />
              </OverlayCreatorContext.Provider>
              </HypeContext.Provider>
              </SubathonContext.Provider>
              </PollContext.Provider>
            </RuleBusContext.Provider>
          </OverlayEventContext.Provider>
          <div data-studio-tools className="mt-3 flex items-center gap-1">
            {(['undo', 'redo'] as const).map((way) => {
              const Icon = way === 'undo' ? Undo : Redo;
              return (
                <button
                  key={way}
                  type="button"
                  aria-label={t(`liveStudio.fx.${way}`)}
                  title={t(`liveStudio.fx.${way}`)}
                  disabled={way === 'undo' ? !history.canUndo : !history.canRedo}
                  onClick={() => step(way)}
                  className="flex h-11 w-11 items-center justify-center rounded-lg text-white disabled:opacity-45 [@media(hover:hover)]:hover:bg-white/10"
                >
                  <Icon className="h-4 w-4" />
                </button>
              );
            })}
            <button
              type="button"
              aria-pressed={safe}
              onClick={() => setSafe((v) => !v)}
              className="min-h-11 rounded-lg px-3 text-sm font-medium text-white aria-pressed:bg-white/15 [@media(hover:hover)]:hover:bg-white/10"
            >
              {t('liveStudio.fx.safeAreas')}
            </button>
          </div>
          {covered && <p role="status" className="mt-1 text-sm text-zinc-300">{t('liveStudio.fx.covered')}</p>}
          {held && <p role="status" className="mt-1 text-sm text-zinc-300">{t(`liveStudio.fx.${held.why}`)}</p>}
          {held?.why === 'damaged' && (
            <TextButton
              onClick={() => {
                setHeld(null);
                touched();
              }}
            >
              {t('liveStudio.fx.startAgain')}
            </TextButton>
          )}
        </PageSection>

        {!held && (
          <>
            <PackPanel widgets={widgets} fx={fx} selected={selected} wallet={walletAddress} onChange={(next) => change(next)} />
            <ShowPanel
              fx={fx}
              widgets={widgets}
              rules={myRules?.rules ?? []}
              wallet={walletAddress}
              onFx={editFx}
              onTryEffect={(effect) => stage.current?.effect(effect, `try-${Date.now()}`)}
              onTrySequence={(s) => stage.current?.playSequence(s)}
              onTryArrival={() => stage.current?.arrive(samples.supporters.slice(), 'vip')}
              onTryScene={(id) => setTrying(id && { id, since: Date.now() })}
              tryingScene={trying?.id ?? null}
              onLive={(alter) => void goLive(alter)}
              liveScene={liveNow.scenes.active}
              busy={onAir.isPending}
            />
            <PresetPanel fx={fx} widgets={widgets} problem={(next) => problem(packFx(widgets, next), next)} onFx={(next) => change({ fx: next })} onUse={applyLayout} />
          </>
        )}

        <PageSection title={t('liveStudio.test')}>
          <p className="mb-3 text-xs text-zinc-400">{t('liveStudio.testHint')}</p>
          <div className="flex flex-wrap gap-2">
            {TESTS.map((kind) => (
              <Button
                key={kind}
                variant="outline"
                size="sm"
                disabled={test.isPending}
                onClick={() => test.mutate(kind)}
              >
                {t(`liveStudio.tests.${kind}`)}
              </Button>
            ))}
          </div>
        </PageSection>

        <VerticalCropPanel crop={verticalCrop} onChange={chooseVerticalCrop} />

        <RulesPanel hasAlertWidget={widgets.some((w) => w.kind === 'rule_alert' && w.enabled)} />
      </StudioGroup>

      <StudioGroup id="viewers" title={t('liveStudio.groups.viewers')}>
        <PollPanel poll={poll} onPoll={setPoll} />
        {!held && <GamePanel poll={poll} onPoll={setPoll} game={liveNow.game} onLive={goLive} />}
        <SubathonPanel subathon={subathon} onChange={setSubathon} />
        <RewardsPanel />
        <PointsPanel address={walletAddress} />
        <PetPanel />
        <BadgesPanel />
      </StudioGroup>

      <StudioGroup id="chat" title={t('liveStudio.groups.chat')}>
        <StreamBotPanel />
        <ModerationPanel />
      </StudioGroup>

      <StudioGroup id="replays" title={t('liveStudio.groups.replays')}>
        {!justEnded && <RecapPanel address={walletAddress} />}
        <HighlightsPanel address={walletAddress} />
      </StudioGroup>

      {/* Only overlay edits need saving (everything else saves on its own),
          so the bar slides up when there is something to save. */}
      <div
        data-studio-save
        aria-hidden={!dirty && !save.isPending}
        className={cn(
          // Clear of the dock on phones, which would lie over the button.
          'sticky bottom-24 z-10 flex justify-end lg:bottom-4 transition-[transform,visibility] duration-300 ease-[cubic-bezier(0.25,0.8,0.25,1)] motion-reduce:transition-none',
          dirty || save.isPending ? 'translate-y-0' : 'invisible translate-y-[calc(100%+2rem)]',
        )}
      >
        <div data-glass-menu data-studio-save className="flex items-center gap-3 rounded-xl border border-white/10 px-3 py-2">
          <span className="text-xs text-zinc-300">{t('liveStudio.unsaved')}</span>
          <Button size="sm" disabled={!dirty || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? t('liveStudio.saving') : t('liveStudio.save')}
          </Button>
        </div>
      </div>
    </div>
  );
}
