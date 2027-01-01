/**
 * The dressed part of a creator's overlay: widgets wearing a pack, the scene
 * behind them, and the effects, entrances and titles in front.
 *
 * The player, the replay, the OBS page and Live Studio's preview all mount
 * this inside their own overlay layer. It hears the same buses as the plain
 * widgets and draws every dressed widget on its own canvas, so the two kinds
 * can sit above and below one another in the order the creator chose.
 *
 * Loaded only when an overlay has something on it that needs it (useFxLayer).
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { useLiveAudience } from '@/hooks/use-live-audience';
import { getStreamPoll } from '@/lib/api/dehub/live-polls';
import { getPointsBoard, type PointsRow } from '@/lib/api/dehub/live-subathon';
import { getStreamerProgress } from '@/lib/api/dehub/livestream';
import type { HypeTrain } from '@/lib/api/dehub/live-hype';
import { drawOrder, type PictureRect } from '@/lib/live-overlay/layout';
import type { LivePoll } from '@/lib/live-overlay/polls';
import type { OverlayWidget } from '@/lib/live-overlay/types';
import { FrameClock, PictureStore, loadOverlayFonts, playOverlaySound, webHost } from '@/lib/live-overlay/fx-web';
import type { RoomUser } from '@/lib/live-overlay/fx/feed';
import { KING_ID, POLL_ID, Stage, bleedOf, type StageOverlay } from '@/lib/live-overlay/fx/stage';
import { newWidget } from '@/lib/live-overlay/registry';
import { Surface } from './Surface';
import { useOverlayEvent } from '../overlay-events';
import { useRuleFired } from '../rule-bus';
import type { PainterSubathon } from '@/lib/studio/overlay-paint/widgets';

/** What the stage has taken over, so the surface leaves those widgets to it. */
export interface FxState {
  stage: Stage;
  draws: (w: OverlayWidget) => boolean;
  hides: (w: { kind: string }) => boolean;
  wantsChat: boolean;
  wantsTrain: boolean;
  sig: string;
}

export interface FxSamples {
  supporters: ReadonlyArray<RoomUser & { total: number }>;
  points: ReadonlyArray<RoomUser & { points: number }>;
  level: { level: number; progressToNext: number; currentStreakWeeks: number };
}

export interface FxLayerProps {
  overlay: StageOverlay;
  /** Where the picture is, in the layer's own pixels. */
  picture: PictureRect;
  place: (w: OverlayWidget) => PictureRect;
  /** Which widgets this surface is the one to draw. */
  shows: (w: OverlayWidget) => boolean;
  /** Whether scenes, effects, entrances and titles are this surface's to draw. */
  full: boolean;
  streamId: string;
  creator: string;
  poll: LivePoll | null;
  myVote?: number | null;
  subathon: PainterSubathon | null;
  hype: HypeTrain | null;
  viewers: number;
  /** 0 to 1. Left out, the surface makes no sound. */
  sound?: () => number;
  /** The viewer's own switch for effects over the picture. */
  effects?: boolean;
  replay?: boolean;
  /** One widget in a source of its own. */
  alone?: boolean;
  samples?: FxSamples;
  /** Shaken along with a shake effect. */
  shakes?: RefObject<HTMLElement | null>;
  onState: (state: FxState | null) => void;
}

const at = (box: PictureRect, zIndex: number) => ({ position: 'absolute' as const, left: box.left, top: box.top, zIndex });

export default function FxLayer(props: FxLayerProps) {
  const { overlay, picture, place, shows, full, streamId, creator, poll, myVote = null, subathon, hype, viewers, effects = true, alone = false, samples, shakes, onState } = props;
  const { t } = useTranslation();
  const tRef = useRef(t);
  tRef.current = t;
  const soundRef = useRef(props.sound);
  soundRef.current = props.sound;
  const [clock] = useState(() => new FrameClock());
  const [stage, setStage] = useState<Stage | null>(null);
  const [, redraw] = useState('');
  const onStateRef = useRef(onState);
  onStateRef.current = onState;
  const replay = props.replay;

  useEffect(() => {
    const pictures = new PictureStore();
    const next = new Stage(
      webHost({
        t: (key, o) => String(tRef.current(key, o as never)),
        pictures,
        play: (name, volume) => playOverlaySound(name, volume * (soundRef.current?.() ?? 0)),
      }),
      { replay },
    );
    setStage(next);
    return () => {
      next.dispose();
      pictures.close();
      onStateRef.current(null);
    };
  }, [replay]);

  // Fed in the order things depend on one another: the overlay says what is wanted.
  useEffect(() => {
    if (!stage) return;
    stage.alone = alone;
    stage.setOverlay(overlay);
    loadOverlayFonts(stage.fonts, stage.ownFonts);
  }, [stage, overlay, alone]);
  useEffect(() => stage?.setPoll(poll, myVote), [stage, poll, myVote]);
  // Someone who comes in while a prediction waits for its answer has never heard of its poll.
  const missing = (!replay && !samples && stage?.missingPoll) || null;
  useEffect(() => {
    if (!stage || !missing || !streamId) return;
    getStreamPoll(streamId, true).then((p) => stage.recall(p)).catch(() => undefined);
  }, [stage, missing, streamId]);
  useEffect(() => stage?.setSubathon(subathon), [stage, subathon]);
  useEffect(() => stage?.setHype(hype), [stage, hype]);
  useEffect(() => stage?.setViewerCount(viewers), [stage, viewers]);
  useEffect(() => {
    if (stage) stage.effectsOn = effects;
  }, [stage, effects]);
  useOverlayEvent((event) => stage?.publish(event));
  useRuleFired((fired) => stage?.fireRule(fired));

  const wants = stage?.wants;
  const { data: audience } = useLiveAudience(streamId, { enabled: !!streamId && !!wants?.supporters && !samples });
  const { data: points } = useQuery<PointsRow[]>({
    queryKey: ['points-board', creator, 10],
    queryFn: () => getPointsBoard(creator, 10),
    enabled: !!creator && !!wants?.points && !samples,
    staleTime: 60_000,
    // A crown that can be taken has to be followed more closely than a table.
    refetchInterval: overlay.widgets.length && stage?.config.game?.id === 'king' ? 30_000 : 5 * 60_000,
  });
  const { data: progress } = useQuery({
    queryKey: ['streamer-progress', creator],
    queryFn: () => getStreamerProgress(creator),
    enabled: !!creator && !samples && overlay.widgets.some((w) => w.enabled && w.kind === 'streamer_level'),
    staleTime: 5 * 60_000,
    refetchInterval: 10 * 60_000,
  });
  const supporters = samples?.supporters ?? audience?.topTippers;
  const board = samples?.points ?? points;
  const level = samples?.level ?? progress;
  useEffect(() => {
    if (stage && supporters) stage.setTopSupporters(supporters as ReadonlyArray<RoomUser & { total: number }>);
  }, [stage, supporters]);
  useEffect(() => {
    if (stage && board) stage.setPointsBoard(board as ReadonlyArray<RoomUser & { points: number }>);
  }, [stage, board]);
  useEffect(() => {
    if (stage) stage.setStreamerLevel(level ? { level: level.level, progressToNext: Number(level.progressToNext) || 0, currentStreakWeeks: level.currentStreakWeeks } : null);
  }, [stage, level]);

  // Some of what is drawn follows the clock (a poll ending, an effect starting),
  // so the surfaces needed are worked out again a few times a second.
  useEffect(() => {
    if (!stage) return;
    let last = '';
    let at = -1e9;
    const look = (now: number) => {
      if (now - at < 120) return;
      at = now;
      const sig = [stage.activeScene ?? '', stage.livePoll?.id ?? '', stage.needsKing, stage.config.game?.id ?? '', stage.missingPoll ?? '', full && stage.frontBusy(now), full && stage.backBusy(now), overlay.widgets.map((w) => (stage.draws(w) ? 1 : 0)).join('')].join('|');
      if (shakes?.current) {
        const s = full ? stage.shake(now) : { dx: 0, dy: 0 };
        if (s.dx || s.dy) at = -1e9;
        shakes.current.style.transform = s.dx || s.dy ? `translate(${(s.dx * 100).toFixed(3)}%, ${(s.dy * 100).toFixed(3)}%)` : '';
      }
      if (sig === last) return;
      last = sig;
      redraw(sig);
      const w = stage.wants;
      onStateRef.current({ stage, draws: (x) => stage.draws(x), hides: (x) => stage.hidden(x), wantsChat: w.chat, wantsTrain: w.train, sig });
    };
    look(performance.now());
    return clock.add(look);
  }, [stage, clock, overlay, full, shakes]);

  if (!stage || !(picture.width > 0)) return null;
  const now = performance.now();
  const ordered = drawOrder(overlay.widgets);
  const drawn = ordered.filter((w) => w.enabled && shows(w) && stage.draws(w) && !stage.hidden(w));
  const made: OverlayWidget[] = [];
  // A game is started to be seen, wherever the creator did or did not leave room for it.
  if (stage.livePoll && stage.config.game && !ordered.some((w) => w.enabled && w.kind === 'poll')) {
    const w = { ...newWidget('poll', []), id: POLL_ID };
    if (stage.draws(w) && shows(w) && !stage.hidden(w)) made.push(w);
  }
  if (full && stage.needsKing) made.push({ ...newWidget('points_board', []), id: KING_ID });

  return (
    <>
      {full && stage.backBusy(now) && <Surface clock={clock} kind="scene" width={picture.width} height={picture.height} style={at(picture, 0)} draw={(p, ms) => stage.paintBack(p, picture.width, picture.height, ms)} />}
      {[...drawn, ...made].map((w) => {
        const box = place(w);
        const bleed = w.kind === 'frame' ? 0 : bleedOf(box.width, box.height);
        return (
          <Surface
            key={w.id}
            clock={clock}
            kind={w.kind}
            width={box.width + bleed * 2}
            height={box.height + bleed * 2}
            style={at({ ...box, left: box.left - bleed, top: box.top - bleed }, 1 + (ordered.indexOf(w) < 0 ? ordered.length : ordered.indexOf(w)))}
            draw={(p, ms) => void stage.paintWidget(w, p, { x: bleed, y: bleed, w: box.width, h: box.height }, ms)}
          />
        );
      })}
      {full && stage.frontBusy(now) && <Surface clock={clock} kind="front" width={picture.width} height={picture.height} style={at(picture, ordered.length + 2)} draw={(p, ms) => stage.paintFront(p, picture.width, picture.height, ms)} />}
    </>
  );
}
