/**
 * Live Studio's canvas: the creator's widgets over a stand-in picture, moved
 * by dragging, resized from any corner, and pulled into line with the frame
 * and with one another.
 *
 * Every widget is the real one, plain or dressed, so what is placed here is
 * exactly what viewers get — the canvas only adds the handles. Positions are
 * fractions of the picture, edited for whichever shape is showing: a landscape
 * and a portrait stream keep separate layouts.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import '@/styles/live-overlay.css';
import { drawOrder } from '@/lib/live-overlay/layout';
import { isKnownKind, type OverlayKind } from '@/lib/live-overlay/registry';
import type { OverlayRect, OverlayStats, OverlayWidget } from '@/lib/live-overlay/types';
import type { LivePoll } from '@/lib/live-overlay/polls';
import type { HypeTrain } from '@/lib/api/dehub/live-hype';
import { packFx, type StudioFx } from '@/lib/live-overlay/fx/config';
import { MIN_SIDE, resizeFrom, safeZones, snapMove, type Corner, type Guide } from '@/lib/live-overlay/fx/canvas';
import type { PainterSubathon } from '@/lib/studio/overlay-paint/widgets';
import { OverlayWidgetView } from '../overlay/overlay-widgets';
import { useFxLayer } from '../overlay/fx/use-fx-layer';
import type { FxSamples, FxState } from '../overlay/fx/FxLayer';

/** How close, in pixels, an edge has to come to a line before it is pulled onto it. */
const REACH = 6;
const CORNERS: Corner[] = ['nw', 'ne', 'sw', 'se'];
const PROTECT = '#protect';

interface Props {
  widgets: OverlayWidget[];
  fx: StudioFx;
  portrait: boolean;
  selectedId: string | null;
  stats: OverlayStats;
  poll: LivePoll;
  subathon: PainterSubathon;
  hype: HypeTrain;
  samples: FxSamples;
  creator: string;
  safe: boolean;
  onSelect: (id: string | null) => void;
  onMove: (id: string, rect: OverlayRect) => void;
  onProtect: (rect: OverlayRect) => void;
  /** The engine behind the preview, for playing something on it. */
  onStage?: (stage: FxState['stage'] | null) => void;
}

type Drag = { id: string; corner: Corner | null; startX: number; startY: number; start: OverlayRect };

function clampRect(rect: OverlayRect): OverlayRect {
  const w = Math.min(1, Math.max(MIN_SIDE, rect.w));
  const h = Math.min(1, Math.max(MIN_SIDE, rect.h));
  return { w, h, x: Math.min(1 - w, Math.max(0, rect.x)), y: Math.min(1 - h, Math.max(0, rect.y)) };
}

export function StudioStage({ widgets, fx: config, portrait, selectedId, stats, poll, subathon, hype, samples, creator, safe, onSelect, onMove, onProtect, onStage }: Props) {
  const { t } = useTranslation();
  const stageRef = useRef<HTMLDivElement>(null);
  const shakeRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [guides, setGuides] = useState<Guide[]>([]);
  const drag = useRef<Drag | null>(null);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }));
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  const all = useMemo(() => packFx(widgets, config), [widgets, config]);
  const overlay = useMemo(() => ({ widgets: all, stats, controls: null }), [all, stats]);
  const fx = useFxLayer(all);
  const stage = fx.state?.stage ?? null;
  const tell = useRef(onStage);
  tell.current = onStage;
  useEffect(() => void tell.current?.(stage), [stage]);
  const picture = useMemo(() => ({ left: 0, top: 0, width: size.w, height: size.h, portrait }), [size, portrait]);
  const rectOf = useCallback((w: OverlayWidget) => (portrait ? w.portrait : w.landscape), [portrait]);
  const place = useCallback(
    (w: OverlayWidget) => {
      const r = rectOf(w);
      return { left: r.x * size.w, top: r.y * size.h, width: r.w * size.w, height: r.h * size.h, portrait };
    },
    [rectOf, size, portrait],
  );
  const shows = useCallback(() => true, []);

  const protect = portrait ? config.protect.portrait : config.protect.landscape;

  const begin = (e: PointerEvent, id: string, start: OverlayRect, corner: Corner | null) => {
    e.stopPropagation();
    e.preventDefault();
    if (id !== PROTECT) onSelect(id);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { id, corner, startX: e.clientX, startY: e.clientY, start: { ...start } };
  };

  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || !size.w || !size.h) return;
    const dx = (e.clientX - d.startX) / size.w;
    const dy = (e.clientY - d.startY) / size.h;
    const others = widgets.filter((w) => w.id !== d.id && w.enabled).map(rectOf);
    // Held down, Alt places it freely.
    const [rx, ry] = e.altKey ? [0, 0] : [REACH / size.w, REACH / size.h];
    const next = d.corner
      ? resizeFrom(d.start, d.corner, dx, dy, others, rx, ry, e.shiftKey ? d.start.w / d.start.h : undefined)
      : snapMove({ ...d.start, x: d.start.x + dx, y: d.start.y + dy }, others, rx, ry);
    setGuides(e.altKey ? [] : next.guides);
    if (d.id === PROTECT) onProtect(clampRect(next.rect));
    else onMove(d.id, clampRect(next.rect));
  };

  const end = () => {
    drag.current = null;
    setGuides([]);
  };

  const nudge = (e: KeyboardEvent, r: OverlayRect, set: (r: OverlayRect) => void) => {
    const step = e.shiftKey ? 0.05 : 0.01;
    const by: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const d = by[e.key];
    if (!d) return;
    e.preventDefault();
    set(clampRect(e.altKey ? { ...r, w: r.w + d[0], h: r.h + d[1] } : { ...r, x: r.x + d[0], y: r.y + d[1] }));
  };

  const boxStyle = (r: OverlayRect): CSSProperties => ({ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` });
  const corners = (id: string, r: OverlayRect) =>
    CORNERS.map((c) => (
      <span
        key={c}
        aria-hidden
        data-corner={c}
        onPointerDown={(e) => begin(e, id, r, c)}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        className={cn(
          'absolute z-10 flex h-7 w-7 touch-none items-center justify-center [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11',
          c[0] === 'n' ? 'top-0 -translate-y-1/2' : 'bottom-0 translate-y-1/2',
          c[1] === 'w' ? 'left-0 -translate-x-1/2' : 'right-0 translate-x-1/2',
          c === 'nw' || c === 'se' ? 'cursor-nwse-resize' : 'cursor-nesw-resize',
        )}
      >
        <span data-studio-dot />
      </span>
    ));

  const drawable = drawOrder(widgets.filter((w) => isKnownKind(w.kind)));

  return (
    <div className={cn('relative mx-auto w-full', portrait ? 'max-w-[360px]' : '')}>
      <div
        ref={stageRef}
        data-studio-stage
        role="application"
        aria-label={t('liveStudio.stageLabel')}
        onPointerDown={() => onSelect(null)}
        className={cn(
          'relative w-full select-none overflow-hidden rounded-xl',
          'bg-[radial-gradient(120%_80%_at_30%_20%,#3f3f46_0%,#18181b_55%,#09090b_100%)]',
          portrait ? 'aspect-[9/16]' : 'aspect-video',
        )}
      >
        <span data-studio-label className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm font-medium">{t('liveStudio.stageLabel')}</span>

        <div ref={shakeRef} className="pointer-events-none absolute inset-0">
          {fx.Layer && size.h > 0 && (
            <fx.Layer
              overlay={overlay}
              picture={picture}
              place={place}
              shows={shows}
              full
              streamId=""
              creator={creator}
              poll={poll}
              subathon={subathon}
              hype={hype}
              viewers={0}
              sound={fullVolume}
              samples={samples}
              shakes={shakeRef}
              onState={fx.onState}
            />
          )}
          {size.h > 0 &&
            drawable.map((widget, i) => {
              if (fx.takes(widget)) return null;
              const r = rectOf(widget);
              return (
                <div key={widget.id} data-overlay-widget={widget.kind} style={{ ...boxStyle(r), '--ow-h': `${r.h * size.h}px`, '--ow-w': `${r.w * size.w}px`, opacity: widget.enabled ? 1 : 0.35, zIndex: 1 + i } as CSSProperties}>
                  <OverlayWidgetView kind={widget.kind as OverlayKind} settings={widget.settings || {}} streamId="" stats={stats} initialViewers={0} />
                </div>
              );
            })}
        </div>

        {safe &&
          safeZones(portrait).map((z) => (
            <span key={z.id} data-safe-zone={z.id} aria-hidden style={boxStyle(z.rect)} className="pointer-events-none absolute" />
          ))}
        {guides.map((g) => (
          <span key={`${g.axis}${g.at}`} data-guide={g.axis} aria-hidden className={cn('pointer-events-none absolute z-20', g.axis === 'x' ? 'inset-y-0 w-px' : 'inset-x-0 h-px')} style={g.axis === 'x' ? { left: `min(${g.at * 100}%, calc(100% - 1px))` } : { top: `min(${g.at * 100}%, calc(100% - 1px))` }} />
        ))}
      </div>

      {/* The handles sit over the picture, outside its clip, so a widget in a corner can still be grabbed. */}
      <div data-studio-handles className="pointer-events-none absolute inset-0">
        {config.protect.on && (
          <div
            data-protect
            role="group"
            tabIndex={0}
            aria-label={t('liveStudio.fx.effects.protect')}
            style={boxStyle(protect)}
            onPointerDown={(e) => begin(e, PROTECT, protect, null)}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
            onKeyDown={(e) => nudge(e, protect, onProtect)}
            className="pointer-events-auto absolute cursor-move touch-none rounded-lg border-2 border-dashed"
          >
            {corners(PROTECT, protect)}
          </div>
        )}
        {drawable.map((widget) => {
          const r = rectOf(widget);
          const selected = widget.id === selectedId;
          return (
            <div
              key={widget.id}
              data-studio-widget={widget.kind}
              role="button"
              style={{ ...boxStyle(r), zIndex: selected ? 5 : undefined }}
              tabIndex={0}
              aria-label={t(`liveStudio.kinds.${widget.kind}`)}
              aria-pressed={selected}
              onPointerDown={(e) => begin(e, widget.id, r, null)}
              onPointerMove={move}
              onPointerUp={end}
              onPointerCancel={end}
              onKeyDown={(e) => nudge(e, r, (next) => onMove(widget.id, next))}
              onFocus={() => onSelect(widget.id)}
              className="pointer-events-auto absolute cursor-move touch-none"
            >
              {selected && corners(widget.id, r)}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const fullVolume = () => 1;
