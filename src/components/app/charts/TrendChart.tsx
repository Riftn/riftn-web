/**
 * The one trend chart Stats, Earnings and Post Info share. A line or bars over
 * time, the period before drawn dashed behind it, and a glass label with each
 * point's numbers on hover (mouse), on tap and drag (touch) and on the arrow
 * keys. Ink is currentColor from text-white, so every theme's remap applies.
 */

import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { formatCount } from '@/lib/format-count';
import { changeOf, type DayWindow } from '@/lib/chart-compare';

export interface TrendPoint {
  /** Short axis label. */
  tick: string;
  /** Full label at the top of the hover label. */
  title: string;
  /** Stacked parts, in the order of `parts`. */
  values: number[];
}

const W = 300;
/** Fill strength of each stacked part, solid first. */
const shade = (k: number) => (k ? (k === 1 ? 0.4 : 0.2) : 1);
const PAD_TOP = 6;
const PAD_BOTTOM = 2;
/** Room above the line for a pinned 40px picture and its stem. */
const PAD_PINS = 58;

/** A 40px picture standing on one point of the line. */
export interface ChartPin { index: number; node: ReactNode }

/** A spike or dip on the line; `note` says so in the hover label. */
export interface ChartMark { index: number; up: boolean; note: string }

const pctText = (pct: number) => {
  const a = Math.abs(pct);
  if (a >= 999.5) return '999+';
  return a < 10 ? a.toFixed(1).replace(/\.0$/, '') : String(Math.round(a));
};

/** "▲ +1.2K (12%) vs previous period", or New / Same when a percent means nothing. */
export function ChartChange({ now, before, format = formatCount, className }: {
  now: number;
  before: number | null | undefined;
  format?: (n: number) => string;
  className?: string;
}) {
  const { t } = useTranslation();
  const c = changeOf(now, before);
  if (!c) return null;
  const muted = cn('text-[12px] font-semibold text-white/60', className);
  if (c.pct == null) return now > 0 ? <span className={muted}>{t('earnings.newThisPeriod')}</span> : null;
  if (Math.abs(c.pct) < 0.05) return <span className={muted}>{t('earnings.same')}</span>;
  const up = c.abs > 0;
  const abs = `${up ? '+' : '−'}${format(Math.abs(c.abs))}`;
  const pct = pctText(c.pct);
  return (
    <span className={cn('text-[12px] font-semibold tabular-nums', up ? 'text-emerald-400' : 'text-red-400', className)}>
      <span className="sr-only">{t('charts.change', { abs, pct })}</span>
      <span aria-hidden>{up ? '▲' : '▼'} {abs} ({pct}%)</span>
    </span>
  );
}

/** Chip that turns the dashed previous-period line on and off. */
export function CompareToggle({ on, onChange, disabled }: { on: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      data-kit-chip
      data-size="sm"
      data-active={on ? 'true' : undefined}
      aria-pressed={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className="disabled:opacity-45"
    >
      <svg aria-hidden width="14" height="2" className="shrink-0">
        <line x1="0" x2="14" y1="1" y2="1" stroke="currentColor" strokeWidth="2" strokeDasharray="3 2" />
      </svg>
      {t('charts.compare')}
    </button>
  );
}

/** From / To day inputs for a custom range. */
export function DateRangeInputs({ value, onChange, min, max }: {
  value: DayWindow;
  onChange: (next: DayWindow) => void;
  /** Earliest and latest day the data covers. */
  min?: string;
  max?: string;
}) {
  const { t } = useTranslation();
  const input = 'h-10 w-full min-w-0 rounded-[10px] border border-white/10 bg-white/5 px-3 text-[16px] text-white sm:text-[14px]';
  return (
    <div className="flex items-end gap-2 text-[12px] text-white/60" data-date-range>
      <label className="flex min-w-0 flex-1 flex-col gap-1">
        {t('earnings.from')}
        <input
          type="date"
          className={input}
          min={min}
          max={value.to}
          value={value.from}
          onChange={(e) => { const v = e.target.value; if (v) onChange({ from: v > value.to ? value.to : v, to: value.to }); }}
        />
      </label>
      <label className="flex min-w-0 flex-1 flex-col gap-1">
        {t('earnings.to')}
        <input
          type="date"
          className={input}
          min={value.from}
          max={max}
          value={value.to}
          onChange={(e) => { const v = e.target.value; if (v) onChange({ from: value.from, to: v < value.from ? value.from : v }); }}
        />
      </label>
    </div>
  );
}

function Swatch({ k = 0, dashed }: { k?: number; dashed?: boolean }) {
  return dashed ? (
    <svg aria-hidden width="12" height="2" className="shrink-0">
      <line x1="0" x2="12" y1="1" y2="1" stroke="currentColor" strokeOpacity="0.6" strokeWidth="2" strokeDasharray="3 2" />
    </svg>
  ) : (
    <span aria-hidden className="inline-block h-0.5 w-3 shrink-0 rounded bg-current" style={k ? { opacity: shade(k) } : undefined} />
  );
}

export function TrendChart({
  points,
  parts,
  previous,
  previousTitles,
  format = formatCount,
  height = 120,
  label,
  marker,
  fitMin = false,
  kind = 'area',
  legend,
  pins,
  marks,
  usual,
  className,
}: {
  points: TrendPoint[];
  /** Names of the stacked parts, same order as each point's `values`. */
  parts: string[];
  /** Totals of the same-length period just before, lined up with `points`. */
  previous?: number[] | null;
  /** Full labels for the previous period's points. */
  previousTitles?: string[];
  format?: (n: number) => string;
  height?: number;
  label: string;
  /** Index to draw a dotted line at. */
  marker?: number | null;
  /** Start the value axis at the lowest value, for running totals. */
  fitMin?: boolean;
  kind?: 'area' | 'bars';
  /** Show the legend; on by default when there is more than one line. */
  legend?: boolean;
  /** Pictures standing on points of the line. */
  pins?: ChartPin[];
  /** Spikes and dips, as green and red arrows on the line. */
  marks?: ChartMark[];
  /** The range a usual point falls in, shaded behind the line. */
  usual?: readonly [number, number] | null;
  className?: string;
}) {
  const { t } = useTranslation();
  const gradId = useId();
  const boxRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const [pinned, setPinned] = useState(false);
  const pressing = useRef(false);

  // A tapped label stays until the next tap anywhere else.
  useEffect(() => {
    if (!pinned) return;
    const away = (e: globalThis.PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) { setActive(null); setPinned(false); }
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [pinned]);

  const n = points.length;
  if (!n) return null;
  const bars = kind === 'bars';
  const padTop = pins?.length ? PAD_PINS : PAD_TOP;
  const stacked = points.map((p) => p.values.reduce<number[]>((acc, v, i) => [...acc, (acc[i - 1] ?? 0) + (Number.isFinite(v) ? v : 0)], []));
  const depth = Math.max(1, ...stacked.map((s) => s.length));
  const totals = stacked.map((s) => s[s.length - 1] ?? 0);
  const prev = previous ? previous.slice(0, n) : null;
  const drawn = [...totals, ...(prev ?? [])];
  const hi = Math.max(...drawn);
  const lo = fitMin ? Math.min(...drawn) : Math.min(0, ...drawn);
  const max = hi > lo ? hi : lo + 1;
  const slot = W / n;
  const X = (i: number) => (bars ? (i + 0.5) * slot : n === 1 ? W / 2 : (i / (n - 1)) * W);
  const Y = (v: number) => padTop + (height - padTop - PAD_BOTTOM) * (1 - (v - lo) / (max - lo));
  const line = (vals: number[]) => vals.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(' ');
  const layer = (k: number) => stacked.map((s) => s[Math.min(k, s.length - 1)] ?? 0);
  const area = (k: number) => {
    const top = layer(k);
    const base = k ? layer(k - 1) : null;
    const back = base
      ? base.map((_, i) => { const j = base.length - 1 - i; return `L${X(j).toFixed(1)} ${Y(base[j]).toFixed(1)}`; }).join(' ')
      : `L${X(n - 1).toFixed(1)} ${height} L${X(0).toFixed(1)} ${height}`;
    return `${line(top)} ${back} Z`;
  };

  const indexAt = (clientX: number) => {
    const box = boxRef.current?.getBoundingClientRect();
    if (!box || box.width <= 0) return null;
    const rel = Math.min(1, Math.max(0, (clientX - box.left) / box.width));
    return bars ? Math.min(n - 1, Math.floor(rel * n)) : Math.round(rel * (n - 1));
  };
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') return;
    pressing.current = true;
    setPinned(true);
    setActive(indexAt(e.clientX));
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' || pressing.current) setActive(indexAt(e.clientX));
  };
  const onUp = () => { pressing.current = false; };
  const onLeave = (e: PointerEvent<HTMLDivElement>) => {
    pressing.current = false;
    if (e.pointerType === 'mouse' && !pinned) setActive(null);
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = active ?? n - 1;
    const next = e.key === 'ArrowLeft' ? at - 1 : e.key === 'ArrowRight' ? at + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null;
    if (e.key === 'Escape') { setActive(null); return; }
    if (next == null) return;
    e.preventDefault();
    setActive(Math.min(n - 1, Math.max(0, next)));
  };

  const showLegend = legend ?? (parts.length > 1 || !!prev);
  const a = active != null && active < n ? active : null;
  const leftPct = a != null ? (X(a) / W) * 100 : 0;
  const peak = totals.indexOf(Math.max(...totals));
  const mid = n > 2 ? Math.floor((n - 1) / 2) : null;
  const before = a != null && prev && a < prev.length ? prev[a] : null;

  return (
    <div className={cn('text-white', className)} data-trend-chart>
      <div
        ref={boxRef}
        role="group"
        aria-label={label}
        tabIndex={0}
        className="relative select-none outline-none [touch-action:pan-y] rounded-[8px] focus-visible:ring-1 focus-visible:ring-white/40"
        style={{ height }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={onLeave}
        onKeyDown={onKey}
        onFocus={() => setActive((v) => v ?? n - 1)}
        onBlur={() => { if (!pinned) setActive(null); }}
      >
        <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" aria-hidden className="block h-full w-full">
          <defs>
            <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity="0.35" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0.04" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75].map((f) => (
            <line key={f} x1="0" x2={W} y1={padTop + (height - padTop - PAD_BOTTOM) * f} y2={padTop + (height - padTop - PAD_BOTTOM) * f} stroke="currentColor" strokeOpacity="0.1" vectorEffect="non-scaling-stroke" />
          ))}
          {usual ? (
            <rect x="0" width={W} y={Y(usual[1])} height={Math.max(2, Y(usual[0]) - Y(usual[1]))} fill="currentColor" fillOpacity="0.1" data-chart-usual />
          ) : null}
          {bars
            ? stacked.map((s, i) => s.map((top, k) => {
                const base = k ? s[k - 1] : Math.max(lo, 0);
                const y = Y(Math.max(top, base));
                const h = Math.max(top > base ? 1.5 : 1, Math.abs(Y(base) - Y(top)));
                const w = Math.max(1, Math.min(28, slot * 0.72));
                return (
                  <rect key={`b${i}-${k}`} x={X(i) - w / 2} y={top > base ? y : Y(base) - h} width={w} height={h} rx={Math.min(3, w / 3)}
                    fill="currentColor" fillOpacity={(a == null || a === i ? 1 : 0.55) * (k ? shade(k) : top > base ? 1 : 0.3)} />
                );
              }))
            : Array.from({ length: depth }, (_, k) => (
                <path key={`a${k}`} d={area(k)} fill={k ? 'currentColor' : `url(#${gradId})`} fillOpacity={k ? shade(k) * 0.3 : 1} />
              ))}
          {prev && prev.length > 1 ? (
            <path d={line(prev)} fill="none" stroke="currentColor" strokeOpacity="0.5" strokeWidth="1.6" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          ) : null}
          {!bars ? Array.from({ length: depth }, (_, k) => (
            <path key={`l${k}`} d={line(layer(k))} fill="none" stroke="currentColor" strokeOpacity={k ? 0.45 : 1} strokeWidth="1.8"
              strokeDasharray={k ? '3 3' : undefined} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          )) : null}
          {marker != null && marker >= 0 && marker < n ? (
            <line x1={X(marker)} x2={X(marker)} y1="0" y2={height} stroke="currentColor" strokeOpacity="0.6" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
          ) : null}
          {a != null && !bars ? (
            <line x1={X(a)} x2={X(a)} y1="0" y2={height} stroke="currentColor" strokeOpacity="0.25" vectorEffect="non-scaling-stroke" />
          ) : null}
        </svg>
        {pins?.filter((p) => p.index >= 0 && p.index < n).map((p) => {
          const left = (X(p.index) / W) * 100;
          const top = Y(totals[p.index]);
          return (
            <div key={p.index} aria-hidden className={cn('pointer-events-none transition-opacity', a != null && a !== p.index && 'opacity-40')} data-chart-pin>
              <span className="absolute w-0.5 -translate-x-1/2 bg-current" style={{ left: `${left}%`, top: top - 10, height: 10 }} />
              <span className="absolute block h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-current" style={{ left: `${left}%`, top }} />
              {/* The picture stays inside the chart at both ends; the stem keeps the real spot. */}
              <span className="absolute block h-10 w-10 -translate-x-1/2 overflow-hidden rounded-[8px] ring-2 ring-current" style={{ left: `clamp(22px, ${left}%, calc(100% - 22px))`, top: top - 50 }}>
                {p.node}
              </span>
            </div>
          );
        })}
        {marks?.filter((m) => m.index >= 0 && m.index < n).map((m) => (
          <span key={m.index} aria-hidden data-chart-mark={m.up ? 'up' : 'down'}
            className={cn('pointer-events-none absolute flex h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[9px] font-bold leading-none transition-opacity', a != null && a !== m.index && 'opacity-40')}
            style={{ left: `clamp(9px, ${(X(m.index) / W) * 100}%, calc(100% - 9px))`, top: Math.min(height - 9, Y(totals[m.index])), background: m.up ? '#34d399' : '#f87171', color: '#08130e' }}>
            {m.up ? '▲' : '▼'}
          </span>
        ))}
        {!bars && !marks?.some((m) => m.index === (a ?? peak)) ? (
          <span aria-hidden className="pointer-events-none absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-current"
            style={{ left: `${(X(a ?? peak) / W) * 100}%`, top: Y(totals[a ?? peak]) }} />
        ) : null}
        {a != null && before != null && !bars ? (
          <span aria-hidden className="pointer-events-none absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-current"
            style={{ left: `${leftPct}%`, top: Y(before) }} />
        ) : null}
        {a != null ? (
          <div
            data-glass-tooltip
            role="status"
            className="pointer-events-none absolute top-0 z-10 min-w-[120px] max-w-[220px] rounded-[10px] px-3 py-2 text-left"
            style={{ left: `${leftPct}%`, transform: leftPct > 50 ? 'translateX(calc(-100% - 10px))' : 'translateX(10px)' }}
          >
            <div className="mb-1 text-[11px] opacity-80">{points[a].title}</div>
            {parts.length > 1 ? (
              <>
                {parts.map((name, k) => (
                  <div key={name} className="flex items-center gap-1.5 text-[12px] tabular-nums">
                    <Swatch k={k} />
                    <span className="flex-1 opacity-80">{name}</span>
                    <span className="font-semibold">{format(points[a].values[k] ?? 0)}</span>
                  </div>
                ))}
                <div className="mt-0.5 flex items-center gap-1.5 text-[12px] tabular-nums">
                  <span className="flex-1 opacity-80">{t('charts.total')}</span>
                  <span className="font-semibold">{format(totals[a])}</span>
                </div>
              </>
            ) : (
              <div className="text-[12px] tabular-nums">
                <span className="font-semibold">{format(totals[a])}</span>{parts[0] ? <span className="opacity-80"> {parts[0]}</span> : null}
              </div>
            )}
            {marks?.filter((m) => m.index === a).map((m) => (
              <div key={m.index} className={cn('mt-0.5 text-[12px] font-semibold', m.up ? 'text-emerald-400' : 'text-red-400')}>{m.up ? '▲' : '▼'} {m.note}</div>
            ))}
            {before != null ? (
              <div className="mt-1 border-t border-[color-mix(in_srgb,currentColor_15%,transparent)] pt-1 text-[12px] tabular-nums">
                <div className="flex items-center gap-1.5">
                  <Swatch dashed />
                  <span className="flex-1 opacity-80">{previousTitles?.[a] ?? t('charts.previous')}</span>
                  <span className="font-semibold">{format(before)}</span>
                </div>
                <ChartChange now={totals[a]} before={before} format={format} className="text-[11px]" />
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      <div className="mt-1.5 flex justify-between gap-2 text-[11px] tabular-nums text-white/50" aria-hidden>
        <span>{points[0].tick}</span>
        {mid != null ? <span>{points[mid].tick}</span> : null}
        {n > 1 ? <span>{points[n - 1].tick}</span> : null}
      </div>
      {showLegend ? (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-white/60">
          {parts.map((name, k) => (
            <span key={name} className="flex items-center gap-1.5"><Swatch k={k} />{name}</span>
          ))}
          {prev ? <span className="flex items-center gap-1.5"><Swatch dashed />{t('charts.previous')}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

export default TrendChart;
