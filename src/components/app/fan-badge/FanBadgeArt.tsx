/**
 * The fan badge drawing (lib/fan-badge): a figure in a jersey of the club's
 * colours inside a glowing ring of those colours, the country's flag on the
 * chest. The same shapes are drawn in the app (components/FanBadge/FanBadgeArt).
 *
 * @module components/app/fan-badge/FanBadgeArt
 */
import { useId, type CSSProperties } from 'react';
import { FAN_COLOURS, FAN_COUNTRIES, fanGlowRgb, type FanBadge, type FanCountry, type FlagMark } from '@/lib/fan-badge';
import { cn } from '@/lib/utils';
import '@/styles/badge-museum.css';

/** Ring colours: black reads as nothing on a dark disc, so it rings in silver. */
const ringColour = (hex: string) => (hex === FAN_COLOURS.black ? '#9a9aa4' : hex);

function starPoints(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? r * 0.42 : r;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(2)},${(cy + rad * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

/** One flag on a 30 x 20 box. */
export function FlagShapes({ country, uid }: { country: FanCountry; uid: string }) {
  const marks = FAN_COUNTRIES[country].marks as readonly FlagMark[];
  return (
    <>
      {marks.map((m, i) => {
        switch (m.k) {
          case 'bands': {
            const weights = m.weights ?? m.colors.map(() => 1);
            const total = weights.reduce((a, b) => a + b, 0);
            const span = m.dir === 'h' ? 20 : 30;
            let at = 0;
            return (
              <g key={i}>
                {m.colors.map((c, j) => {
                  const size = (weights[j] / total) * span;
                  const rect = m.dir === 'h'
                    ? <rect key={j} x={0} y={at} width={30} height={size + 0.05} fill={c} />
                    : <rect key={j} x={at} y={0} width={size + 0.05} height={20} fill={c} />;
                  at += size;
                  return rect;
                })}
              </g>
            );
          }
          case 'cross': {
            const x = m.nordic ? 11 : 15;
            return (
              <g key={i} fill={m.color}>
                <rect x={0} y={10 - m.w / 2} width={30} height={m.w} />
                <rect x={x - m.w / 2} y={0} width={m.w} height={20} />
              </g>
            );
          }
          case 'saltire':
            return (
              <g key={i} stroke={m.color} strokeWidth={m.w}>
                <line x1={0} y1={0} x2={30} y2={20} />
                <line x1={30} y1={0} x2={0} y2={20} />
              </g>
            );
          case 'disc':
            return m.lower ? (
              <g key={i}>
                <path d={`M${m.cx - m.r} ${m.cy}a${m.r} ${m.r} 0 0 1 ${m.r * 2} 0Z`} fill={m.color} />
                <path d={`M${m.cx - m.r} ${m.cy}a${m.r} ${m.r} 0 0 0 ${m.r * 2} 0Z`} fill={m.lower} />
              </g>
            ) : (
              <circle key={i} cx={m.cx} cy={m.cy} r={m.r} fill={m.color} />
            );
          case 'diamond':
            return <polygon key={i} points="15,2.2 27.6,10 15,17.8 2.4,10" fill={m.color} />;
          case 'crescent':
            return (
              <g key={i}>
                <mask id={`${uid}m${i}`}>
                  <rect width={30} height={20} fill="#000" />
                  <circle cx={m.cx} cy={m.cy} r={m.r} fill="#fff" />
                  <circle cx={m.cx + m.r * 0.32} cy={m.cy} r={m.r * 0.8} fill="#000" />
                </mask>
                <rect width={30} height={20} fill={m.color} mask={`url(#${uid}m${i})`} />
                {m.star && <polygon points={starPoints(m.cx + m.r * 1.05, m.cy, m.r * 0.5)} fill={m.color} />}
              </g>
            );
          case 'star':
            return <polygon key={i} points={starPoints(m.cx, m.cy, m.r)} fill="none" stroke={m.color} strokeWidth={1.2} strokeLinejoin="round" />;
          case 'canton':
            return <rect key={i} x={0} y={0} width={m.w} height={m.h} fill={m.color} />;
          case 'bar':
            return <rect key={i} x={m.x} y={m.y} width={m.w} height={m.h} rx={0.5} fill={m.color} />;
          default:
            return null;
        }
      })}
    </>
  );
}

/** A flag on its own, for the country picker. */
export function FlagArt({ country, width = 30, className }: { country: FanCountry; width?: number; className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg aria-hidden width={width} height={(width * 2) / 3} viewBox="0 0 30 20" className={cn('flex-none rounded-[3px]', className)}>
      <clipPath id={`${uid}c`}><rect width={30} height={20} rx={2} /></clipPath>
      <g clipPath={`url(#${uid}c)`}><FlagShapes country={country} uid={uid} /></g>
      <rect x={0.25} y={0.25} width={29.5} height={19.5} rx={2} fill="none" stroke="#000" strokeOpacity={0.25} strokeWidth={0.5} />
    </svg>
  );
}

/** The jersey's second colour over the first, inside the figure. */
function PatternShapes({ pattern, color }: { pattern: FanBadge['pattern']; color: string }) {
  switch (pattern) {
    case 'stripes':
      return <g fill={color}>{[-3, -2, -1, 0, 1, 2, 3].map((k) => <rect key={k} x={22.4 + k * 6.4} y={0} width={3.2} height={48} />)}</g>;
    case 'halves':
      return <rect x={24} y={0} width={24} height={48} fill={color} />;
    case 'hoops':
      return <g fill={color}>{[0, 1, 2, 3, 4, 5, 6].map((k) => <rect key={k} x={0} y={11.5 + k * 5.4} width={48} height={2.7} />)}</g>;
    case 'sash':
      return <polygon points="8,31 15,28.4 40,47 32,48" fill={color} />;
    default:
      return null;
  }
}

interface FanBadgeArtProps {
  badge: FanBadge;
  size: number;
  /** The glow behind breathes (museum podium, picker preview). */
  breathe?: boolean;
  className?: string;
}

export function FanBadgeArt({ badge, size, breathe, className }: FanBadgeArtProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const a = FAN_COLOURS[badge.primary];
  const b = FAN_COLOURS[badge.secondary];
  const collar = badge.pattern === 'plain' || a === b ? (badge.primary === 'white' ? FAN_COLOURS.black : b) : b;
  return (
    <span
      aria-hidden
      data-fan-badge={`${badge.primary}-${badge.secondary}-${badge.pattern}-${badge.country}`}
      className={cn('bm-medal', className)}
      data-earned
      style={{ width: size, height: size, '--bm-c': fanGlowRgb(badge) } as CSSProperties}
    >
      <span className="bm-glow" data-breathe={breathe || undefined} />
      <svg className="bm-face" width={size} height={size} viewBox="0 0 48 48">
        <defs>
          <linearGradient id={`${uid}r`} x1="0.1" y1="0.05" x2="0.9" y2="0.95">
            <stop offset="0" stopColor={ringColour(a)} />
            <stop offset="0.5" stopColor={ringColour(b)} />
            <stop offset="1" stopColor={ringColour(a)} />
          </linearGradient>
          <radialGradient id={`${uid}s`} cx="40%" cy="30%" r="75%">
            <stop offset="0" stopColor="#fff" stopOpacity="0.32" />
            <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity="0.4" />
          </radialGradient>
          <clipPath id={`${uid}in`}><circle cx="24" cy="24" r="19.4" /></clipPath>
          <clipPath id={`${uid}fig`}>
            <circle cx="24" cy="17.6" r="7" />
            <path d="M9.6 46C10.4 34.6 15.6 29.2 24 29.2S37.6 34.6 38.4 46Z" />
          </clipPath>
          <clipPath id={`${uid}fl`}><rect x="26" y="34.2" width="7.6" height="5.07" rx="0.7" /></clipPath>
        </defs>
        <circle cx="24" cy="24" r="22.6" fill="#0c0c12" />
        <g clipPath={`url(#${uid}in)`}>
          <g clipPath={`url(#${uid}fig)`}>
            <rect width="48" height="48" fill={a} />
            <PatternShapes pattern={badge.pattern} color={b} />
            <rect width="48" height="48" fill={`url(#${uid}s)`} />
          </g>
          {/* V collar. */}
          <path d="M19.4 29.9 24 34.2 28.6 29.9" fill="none" stroke={collar} strokeWidth="1.6" strokeLinejoin="round" />
          <g clipPath={`url(#${uid}fl)`}>
            <g transform="translate(26 34.2) scale(0.2533)">
              <FlagShapes country={badge.country} uid={uid} />
            </g>
          </g>
          <rect x="26" y="34.2" width="7.6" height="5.07" rx="0.7" fill="none" stroke="#000" strokeOpacity="0.35" strokeWidth="0.3" />
        </g>
        <circle cx="24" cy="24" r="21.2" fill="none" stroke={`url(#${uid}r)`} strokeWidth="2.6" />
        <circle cx="24" cy="24" r="19.7" fill="none" stroke="#fff" strokeOpacity="0.14" strokeWidth="0.5" />
        {/* The glint on the ring's top left, as in the poster's examples. */}
        <path d="M10.4 5.2 11.6 9.2 15.6 10.4 11.6 11.6 10.4 15.6 9.2 11.6 5.2 10.4 9.2 9.2Z" fill="#fff7d6" />
      </svg>
    </span>
  );
}
