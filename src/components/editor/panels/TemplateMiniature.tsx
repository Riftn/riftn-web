/**
 * Template miniature.
 * ===================
 * A small drawing of a template's first frame, built from the same ops the
 * template applies: canvas colour, shapes, stock photo slots and text blocks.
 * Text is drawn as bars at its real position and size, so each tile shows the
 * layout rather than a line of words. Video starters also get a strip of their
 * pages, sized by how long each one runs.
 */
import { useId, useMemo } from 'react';
import type { AgentOp } from '@/lib/editor/agent';
import { aspectToDims, type AspectPreset } from '@/lib/editor/types';

type Layer = { op: AgentOp; start?: number; duration?: number };

const num = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
const str = (value: unknown, fallback: string) => (typeof value === 'string' && value ? value : fallback);

function layersFrom(ops: AgentOp[]) {
  let background = '#000000';
  const layers: Layer[] = [];
  for (const op of ops) {
    if (op.op === 'set_canvas') background = str(op.background, background);
    else if (op.op === 'add_text' || op.op === 'add_shape' || op.op === 'add_stock') layers.push({ op });
    else if (op.op === 'timing' && typeof op.id === 'string' && op.id.startsWith('new:')) {
      const layer = layers[Number(op.id.slice(4))];
      if (layer) { layer.start = num(op.start, 0); layer.duration = num(op.duration, 0); }
    }
  }
  const texts = layers.filter((l) => l.op.op === 'add_text' && l.start !== undefined);
  const starts = [...new Set(texts.map((l) => l.start as number))].sort((a, b) => a - b);
  const end = Math.max(0, ...layers.map((l) => (l.start ?? 0) + (l.duration ?? 0)));
  const pages = starts.length > 1 ? starts.map((s, i) => (starts[i + 1] ?? end) - s) : [];
  return { background, layers: layers.filter((l) => !l.start), pages };
}

function TextBars({ op, W, H }: { op: AgentOp; W: number; H: number }) {
  const text = str(op.text, '');
  const size = num(op.fontSize, 60);
  const color = str(op.color, '#ffffff');
  const x = num(op.x, 0.5) * W;
  const y = num(op.y, 0.5) * H;
  const align = str(op.align, 'centre');
  if (text.trim().length <= 3) {
    const anchor = align === 'left' ? 'start' : align === 'right' ? 'end' : 'middle';
    return (
      <text x={x} y={y} fill={color} fontSize={Math.max(size, H * 0.035)}fontWeight={num(op.fontWeight, 700)} textAnchor={anchor} dominantBaseline="central"
        style={{ fontFamily: `'${str(op.fontFamily, 'Inter')}', sans-serif` }}>{text}</text>
    );
  }
  const maxWidth = num(op.maxWidth, 0.84) * W;
  const natural = text.length * size * (op.uppercase ? 0.62 : 0.5);
  const lines = Math.max(1, Math.min(3, Math.ceil(natural / maxWidth)));
  const step = size * num(op.lineHeight, 1.2);
  const bar = Math.max(size * 0.6, H * 0.018);
  const top = y - ((lines - 1) * step) / 2;
  return (
    <g fill={color} opacity={0.92}>
      {Array.from({ length: lines }, (_, i) => {
        const w = lines === 1
          ? Math.min(maxWidth, Math.max(size, natural))
          : i < lines - 1 ? maxWidth : Math.min(maxWidth, Math.max(maxWidth * 0.3, natural - maxWidth * (lines - 1)));
        const left = align === 'left' ? x : align === 'right' ? x - w : x - w / 2;
        return <rect key={i} x={left} y={top + i * step - bar / 2} width={w} height={bar} rx={bar / 2} />;
      })}
    </g>
  );
}

function ShapeLayer({ op, W, H }: { op: AgentOp; W: number; H: number }) {
  const cx = num(op.x, 0.5) * W;
  const cy = num(op.y, 0.5) * H;
  const w = num(op.w, 0.3) * W;
  const h = num(op.h, 0.3) * H;
  const fill = str(op.fill, str(op.strokeColor, '#ffffff'));
  const opacity = num(op.opacity, 1);
  if (op.shape === 'ellipse' || op.shape === 'circle') return <ellipse cx={cx} cy={cy} rx={w / 2} ry={h / 2} fill={fill} opacity={opacity} />;
  if (op.shape === 'line') return <rect x={cx - w / 2} y={cy - Math.max(h, num(op.strokeWidth, 6)) / 2} width={w} height={Math.max(h, num(op.strokeWidth, 6))} fill={fill} opacity={opacity} />;
  return <rect x={cx - w / 2} y={cy - h / 2} width={w} height={h} rx={num(op.radius, 0)} fill={fill} opacity={opacity} />;
}

function PhotoSlot({ op, W, H }: { op: AgentOp; W: number; H: number }) {
  const cover = op.fit === 'cover' || op.x === undefined;
  const scale = num(op.scale, 0.8);
  const w = cover ? W : W * scale;
  const h = cover ? H : Math.min(H * 0.9, W * scale);
  const x = cover ? 0 : num(op.x, 0.5) * W - w / 2;
  const y = cover ? 0 : num(op.y, 0.5) * H - h / 2;
  const m = Math.min(w, h);
  const gx = x + w / 2;
  const gy = y + h / 2;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill="#ffffff" opacity={0.14} />
      <g fill="#ffffff" opacity={0.28}>
        <circle cx={gx + m * 0.16} cy={gy - m * 0.14} r={m * 0.06} />
        <path d={`M${gx - m * 0.3} ${gy + m * 0.2} L${gx - m * 0.08} ${gy - m * 0.06} L${gx + m * 0.06} ${gy + m * 0.08} L${gx + m * 0.14} ${gy} L${gx + m * 0.3} ${gy + m * 0.2} Z`} />
      </g>
    </g>
  );
}

export function TemplateMiniature({ ops, aspect }: { ops: AgentOp[]; aspect: AspectPreset }) {
  const clip = `tpl-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const { width: W, height: H } = aspectToDims(aspect);
  const { background, layers, pages } = useMemo(() => layersFrom(ops), [ops]);
  const total = pages.reduce((sum, seconds) => sum + seconds, 0);
  const strip = H * 0.014;
  const gap = W * 0.012;
  let at = W * 0.08;
  const span = W * 0.84 - gap * Math.max(0, pages.length - 1);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <defs>
        <clipPath id={clip}><rect width={W} height={H} rx={Math.min(W, H) * 0.05} /></clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect width={W} height={H} fill={background} />
        {layers.map((layer, i) =>
          layer.op.op === 'add_text' ? <TextBars key={i} op={layer.op} W={W} H={H} />
            : layer.op.op === 'add_shape' ? <ShapeLayer key={i} op={layer.op} W={W} H={H} />
              : <PhotoSlot key={i} op={layer.op} W={W} H={H} />,
        )}
        {total > 0 && pages.map((seconds, i) => {
          const w = (seconds / total) * span;
          const x = at;
          at += w + gap;
          return <rect key={`p${i}`} x={x} y={H * 0.9} width={w} height={strip} rx={strip / 2} fill="#ffffff" opacity={i === 0 ? 0.85 : 0.3} />;
        })}
      </g>
      <rect width={W} height={H} rx={Math.min(W, H) * 0.05} fill="none" stroke="#ffffff" strokeOpacity={0.12} strokeWidth={Math.min(W, H) * 0.008} />
    </svg>
  );
}
