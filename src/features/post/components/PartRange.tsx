import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { clock } from '@/lib/sound-window';

/**
 * Pick any part of a song with two handles: drag the left handle for where it
 * starts, the right one for where it ends (5 to 60 seconds), or drag the lit
 * part itself to move it. The wave shows up to 90 seconds around the part so
 * a short part still has room for both handles; the bar under it moves the
 * part through the whole song. Same as the app's components/Post/PartRange.
 */
export const PART_MIN = 5;
export const PART_MAX = 60;
const VIEW_SPAN = 90;
const BARS = 52;
const GRIP = 16;

const round = (n: number) => Math.round(n * 10) / 10;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/** A start/end pair that fits the song and the 5 to 60 second limits. */
export function fitPart(start: number, end: number, duration: number): { start: number; end: number } {
  const s = clamp(start, 0, Math.max(0, duration - PART_MIN));
  const e = clamp(end, Math.min(duration, s + PART_MIN), Math.min(duration, s + PART_MAX));
  return { start: round(s), end: round(e) };
}

/** Seconds as "17 s" or "1:00". */
export function partLengthLabel(seconds: number): string {
  const s = Math.round(seconds);
  return s >= 60 ? clock(s) : `${s} s`;
}

/** Same height for the same song and second, so the wave slides, never reshuffles. */
function barHeight(seed: number, bucket: number): number {
  let h = Math.imul(seed ^ Math.imul(bucket, 2654435761), 2246822507);
  h ^= h >>> 13;
  h = Math.imul(h, 3266489909);
  h ^= h >>> 16;
  return 0.25 + 0.75 * (((h >>> 0) % 1000) / 1000) * (Math.abs(Math.sin(bucket * 0.45)) * 0.5 + 0.5);
}

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return h;
}

interface Props {
  seed: string;
  duration: number;
  start: number;
  end: number;
  onChange: (start: number, end: number) => void;
}

export function PartRange({ seed, duration, start, end, onChange }: Props) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const span = Math.min(duration, VIEW_SPAN);
  // The wave holds still while a handle moves, then settles around the part.
  const [frozenFrom, setFrozenFrom] = useState<number | null>(null);
  const centred = clamp((start + end) / 2 - span / 2, 0, Math.max(0, duration - span));
  const from = frozenFrom ?? centred;
  const drag = useRef<{ kind: 'start' | 'end' | 'move'; x0: number; s0: number; e0: number; w: number } | null>(null);
  const len = end - start;

  const pct = (sec: number) => ((sec - from) / span) * 100;
  const seedHash = useMemo(() => hashSeed(seed), [seed]);
  const bucket = span / BARS;
  const firstBucket = Math.floor(from / bucket);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    const el = box.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const w = rect.width;
    if (!w) return;
    const x = e.clientX - rect.left;
    const xs = ((start - from) / span) * w;
    const xe = ((end - from) / span) * w;
    let kind: 'start' | 'end' | 'move';
    let s0 = start;
    let e0 = end;
    // Grips sit just outside the part, so even a 5 s part has two of them.
    if (Math.abs(x - (xs - GRIP / 2)) <= 20 && x <= xs + 4) kind = 'start';
    else if (Math.abs(x - (xe + GRIP / 2)) <= 20 && x >= xe - 4) kind = 'end';
    else if (x > xs && x < xe) kind = 'move';
    else {
      // A tap outside the part moves the part there.
      const at = from + (x / w) * span;
      s0 = clamp(at - len / 2, 0, duration - len);
      e0 = s0 + len;
      onChange(round(s0), round(e0));
      kind = 'move';
    }
    setFrozenFrom(from);
    drag.current = { kind, x0: e.clientX, s0, e0, w };
    try { el.setPointerCapture(e.pointerId); } catch { /* old browsers */ }
    e.preventDefault();
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const dt = ((e.clientX - d.x0) / d.w) * span;
    if (d.kind === 'start') {
      onChange(round(clamp(d.s0 + dt, Math.max(0, d.e0 - PART_MAX), d.e0 - PART_MIN)), d.e0);
    } else if (d.kind === 'end') {
      onChange(d.s0, round(clamp(d.e0 + dt, d.s0 + PART_MIN, Math.min(duration, d.s0 + PART_MAX))));
    } else {
      const shift = clamp(dt, -d.s0, duration - d.e0);
      onChange(round(d.s0 + shift), round(d.e0 + shift));
    }
  };

  const endDrag = () => { drag.current = null; setFrozenFrom(null); };

  // Keys: left/right move the end, with Shift the start.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = e.shiftKey ? fitPart(start + step, end, duration) : fitPart(start, end + step, duration);
    onChange(next.start, next.end);
  };

  return (
    <div>
      <div style={{ paddingInline: GRIP }}>
        <div
          ref={box}
          data-part-range
          role="slider"
          tabIndex={0}
          aria-label={t('profileSong.partRange', 'Part of the song')}
          aria-valuemin={PART_MIN}
          aria-valuemax={PART_MAX}
          aria-valuenow={Math.round(len)}
          aria-valuetext={`${clock(start)} – ${clock(end)}, ${partLengthLabel(len)}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onKeyDown={onKeyDown}
          className="relative h-16 cursor-grab touch-none select-none text-white outline-none focus-visible:ring-2 focus-visible:ring-white/60 active:cursor-grabbing"
        >
          {Array.from({ length: BARS + 2 }).map((_, i) => {
            const k = firstBucket + i;
            const at = k * bucket;
            if (at > duration) return null;
            const left = pct(at);
            if (left < -100 / BARS || left > 100) return null;
            const mid = at + bucket / 2;
            const lit = mid >= start && mid <= end;
            return (
              <i
                key={k}
                aria-hidden
                className="pointer-events-none absolute top-1/2 block -translate-y-1/2 rounded-full bg-current"
                style={{
                  left: `calc(${left}% + 1px)`,
                  width: `max(1.5px, calc(${100 / BARS}% - 2.5px))`,
                  height: `${Math.round(barHeight(seedHash, k) * 100)}%`,
                  opacity: lit ? 1 : 0.28,
                }}
              />
            );
          })}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 border-y-[2.5px] border-current bg-white/[0.08]"
            style={{ left: `${pct(start)}%`, width: `${Math.max(0, pct(end) - pct(start))}%` }}
          />
          <span
            aria-hidden
            data-part-grip="start"
            className="pointer-events-none absolute inset-y-0 grid place-items-center rounded-l-lg bg-current"
            style={{ left: `calc(${pct(start)}% - ${GRIP}px)`, width: GRIP }}
          >
            <i className="block h-[18px] w-[2.5px] rounded-full" style={{ background: 'rgb(128 128 128 / 0.85)' }} />
          </span>
          <span
            aria-hidden
            data-part-grip="end"
            className="pointer-events-none absolute inset-y-0 grid place-items-center rounded-r-lg bg-current"
            style={{ left: `${pct(end)}%`, width: GRIP }}
          >
            <i className="block h-[18px] w-[2.5px] rounded-full" style={{ background: 'rgb(128 128 128 / 0.85)' }} />
          </span>
        </div>
      </div>

      {duration > span + 0.5 && (
        // The whole song: where the part sits, and a bar to move it along.
        <div className="relative mt-3 h-6 text-white" data-part-overview>
          <span aria-hidden className="pointer-events-none absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-current opacity-20" />
          <span
            aria-hidden
            className="pointer-events-none absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-current"
            style={{ left: `${(start / duration) * 100}%`, width: `max(6px, ${(len / duration) * 100}%)` }}
          />
          <span
            aria-hidden
            className="pointer-events-none absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-current shadow"
            style={{ left: `${((start + len / 2) / duration) * 100}%` }}
          />
          <input
            type="range"
            min={0}
            max={Math.max(0, duration - len)}
            step={0.5}
            value={start}
            onChange={(e) => { const v = Number(e.target.value); onChange(round(v), round(v + len)); }}
            aria-label={t('copy.284b838e96e5', { defaultValue: 'Where the part starts' })}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </div>
      )}

      <div className="mt-2 flex items-center justify-between tabular-nums">
        <span className="text-xs text-white/60">{clock(start)} – {clock(end)}</span>
        <span data-part-length className="text-[15px] font-bold text-white">{partLengthLabel(len)}</span>
      </div>
      <p className="mt-1 text-xs text-white/50">{t('profileSong.partHint', 'Drag the ends to pick 5 to 60 seconds')}</p>
    </div>
  );
}
