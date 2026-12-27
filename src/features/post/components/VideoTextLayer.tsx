import { useRef, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { cn } from '@/lib/utils';
import {
  BOX_PAD_X, BOX_PAD_Y, BOX_RADIUS, LINE_HEIGHT, boxInk, clampTextSize, videoTextFont,
  type VideoTextItem,
} from '../lib/video-text';

function textStyle(t: VideoTextItem): CSSProperties {
  const f = videoTextFont(t.style);
  return {
    left: `${t.x * 100}%`,
    top: `${t.y * 100}%`,
    fontSize: `${t.size * 100}cqw`,
    lineHeight: LINE_HEIGHT,
    fontFamily: f.family,
    fontWeight: f.weight,
    fontStyle: f.italic ? 'italic' : undefined,
    color: t.box ? boxInk(t.color) : t.color,
    background: t.box ? t.color : undefined,
    padding: t.box ? `${BOX_PAD_Y}em ${BOX_PAD_X}em` : undefined,
    borderRadius: t.box ? `${BOX_RADIUS}em` : undefined,
    textShadow: t.box ? undefined : '0 0.03em 0.12em rgba(0,0,0,0.45)',
  };
}

/**
 * The words over a post video. Read-only by default; with `editing`, drag a
 * text to move it, pinch (or scroll) to size it, tap one to pick it.
 */
export function VideoTextLayer({
  texts,
  editing = false,
  selectedId,
  onSelect,
  onChange,
  placeholder,
  className,
}: {
  texts?: VideoTextItem[];
  editing?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  onChange?: (id: string, patch: Partial<VideoTextItem>) => void;
  placeholder?: string;
  className?: string;
}) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ id: string; x: number; y: number; size: number; px: number; py: number; dist: number } | null>(null);
  if (!texts?.length && !editing) return null;

  const spread = () => {
    const p = [...pointers.current.values()];
    return p.length >= 2 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0;
  };
  const centre = () => {
    const p = [...pointers.current.values()];
    return { x: p.reduce((s, q) => s + q.x, 0) / p.length, y: p.reduce((s, q) => s + q.y, 0) / p.length };
  };
  const begin = (t: VideoTextItem) => {
    const c = centre();
    gesture.current = { id: t.id, x: t.x, y: t.y, size: t.size, px: c.x, py: c.y, dist: spread() };
  };
  const onDown = (t: VideoTextItem) => (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!editing) return;
    e.stopPropagation();
    onSelect?.(t.id);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    begin(texts?.find((q) => q.id === t.id) ?? t);
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || !pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const r = boxRef.current?.getBoundingClientRect();
    if (!r?.width || !r.height) return;
    const c = centre();
    const patch: Partial<VideoTextItem> = {
      x: Math.min(1, Math.max(0, g.x + (c.x - g.px) / r.width)),
      y: Math.min(1, Math.max(0, g.y + (c.y - g.py) / r.height)),
    };
    const d = spread();
    if (d > 0 && g.dist > 0) patch.size = clampTextSize(g.size * (d / g.dist));
    onChange?.(g.id, patch);
  };
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (!g) return;
    const t = texts?.find((q) => q.id === g.id);
    if (pointers.current.size && t) begin(t); else gesture.current = null;
  };

  return (
    <div
      ref={boxRef}
      data-video-text-layer
      className={cn('absolute inset-0 overflow-hidden', editing ? 'touch-none' : 'pointer-events-none', className)}
      style={{ containerType: 'size' }}
      onPointerDown={editing ? () => onSelect?.(null) : undefined}
    >
      {texts?.map((t) => {
        const on = editing && selectedId === t.id;
        return (
          <div
            key={t.id}
            role={editing ? 'button' : undefined}
            tabIndex={editing ? 0 : undefined}
            onPointerDown={onDown(t)}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onWheel={editing ? (e) => { e.stopPropagation(); onChange?.(t.id, { size: clampTextSize(t.size * (e.deltaY < 0 ? 1.06 : 0.94)) }); } : undefined}
            className={cn(
              'absolute -translate-x-1/2 -translate-y-1/2 whitespace-pre text-center',
              editing && 'cursor-move select-none',
              on && 'outline-dashed outline-2 outline-offset-4 outline-white/80',
            )}
            style={textStyle(t)}
          >
            {t.text || (on ? <span className="opacity-50">{placeholder}</span> : null)}
          </div>
        );
      })}
    </div>
  );
}
