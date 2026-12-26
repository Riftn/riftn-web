import { useTranslation } from 'react-i18next';
import { scrollerColor } from '@/lib/scroller-colors';
import { useAppTheme } from '@/contexts/ThemeContext';
import { isBuildingTheme } from '@/lib/building-theme';
import type { CSSProperties } from 'react';

import { winterSwatch } from '@/lib/winterSky';
import winterPreview from '@/assets/winter/preview.json';
import { cn } from '@/lib/utils';

/**
 * A thumbnail of the app in one theme: the theme's real backdrop (a still of
 * the live canvas, public/theme-previews/) with a miniature feed drawn over it
 * in that theme's own surfaces — nav pill, two post bentos, bottom bar.
 *
 * Every colour is inline on purpose. The theme stylesheets recolour zinc
 * classes and spans on whichever theme is *active*, which would paint every
 * thumbnail in the current theme instead of its own. `data-theme-option` sits
 * on the frame only, so each theme's picker styling (war-theme.css,
 * osaka-theme.css, jungle-theme.css) still reaches the selection ring.
 *
 * The same palette lives in dehub-mobile components/Settings/ThemePicker.tsx.
 */
type Swatch = {
  page: string;
  image?: string;
  bento: string;
  border: string;
  line: string;
  faint: string;
  accent: string;
  square?: boolean;
  /** Minimal: bentos dissolve into the canvas, hairlines separate. */
  flat?: boolean;
  /** Colourful: a painted wash over the page instead of a canvas still. */
  wash?: string;
};

const GLASS = { bento: 'rgba(9,9,11,0.82)', border: 'rgba(255,255,255,0.12)', line: 'rgba(255,255,255,0.78)', faint: 'rgba(255,255,255,0.28)', accent: '#ffffff' };

export const THEME_SWATCHES: Record<string, Swatch> = {
  system: { page: '#000000', bento: '#18181b', border: 'rgba(255,255,255,0.06)', line: 'rgba(255,255,255,0.8)', faint: 'rgba(255,255,255,0.22)', accent: '#ffffff' },
  'system-light': { page: '#ffffff', bento: 'transparent', border: 'rgba(11,11,13,0.09)', line: '#0b0b0d', faint: 'rgba(11,11,13,0.18)', accent: '#0b0b0d', flat: true },
  colourful: { page: '#05030c', bento: '#171226', border: 'rgba(168,116,255,0.35)', line: 'rgba(255,255,255,0.85)', faint: 'rgba(255,154,60,0.45)', accent: '#ff4fa3', wash: 'radial-gradient(80% 45% at 15% 100%, rgba(168,116,255,0.55), transparent 70%), radial-gradient(70% 40% at 95% 85%, rgba(255,79,163,0.45), transparent 70%), radial-gradient(60% 30% at 70% 0%, rgba(74,168,255,0.35), transparent 70%)' },
  light: { page: '#f4f4f5', bento: '#ffffff', border: '#e4e4e7', line: '#18181b', faint: '#d4d4d8', accent: '#18181b' },
  immersive: { page: '#000000', bento: 'rgba(16,16,18,0.9)', border: 'rgba(255,255,255,0.12)', line: 'rgba(255,255,255,0.8)', faint: 'rgba(255,255,255,0.22)', accent: '#ffffff', flat: true },
  minimal: { page: '#000000', bento: 'transparent', border: 'rgba(255,255,255,0.1)', line: 'rgba(255,255,255,0.8)', faint: 'rgba(255,255,255,0.22)', accent: '#ffffff', square: true, flat: true },
  glass: { page: '#10434b', bento: 'rgba(8,49,56,0.58)', border: 'rgba(225,255,255,0.55)', line: '#f2ffff', faint: 'rgba(210,255,255,0.3)', accent: '#d7ffff' },
  cosmic: { page: '#040407', image: 'cosmic', ...GLASS },
  hazy: { page: '#0a0714', image: 'hazy', ...GLASS },
  swarms: { page: '#03080d', image: 'swarms', ...GLASS },
  lavalamp: { page: '#120704', image: 'lavalamp', ...GLASS },
  winter: { ...winterSwatch, wash: `url("${winterPreview.uri}") center / cover` },
  war: { page: '#060a09', image: 'war', bento: 'rgba(14,20,18,0.82)', border: 'rgba(79,227,224,0.4)', line: 'rgba(214,208,190,0.9)', faint: 'rgba(79,227,224,0.3)', accent: '#4fe3e0', square: true },
  scroller: { page: '#000000', bento: '#1c1c1e', border: '#333333', line: '#ffffff', faint: '#888888', accent: '#c1ff39' },
  'immersive-light': { page: '#ffffff', bento: '#f4f4f6', border: '#e2e2e6', line: '#171717', faint: '#717171', accent: '#171717', flat: true },
  'scroller-light': { page: '#ffffff', bento: '#f1f1f3', border: '#e2e2e6', line: '#0b0b0d', faint: '#a1a1aa', accent: '#c1ff39' },
  osaka: { page: '#0a0812', image: 'osaka', bento: 'rgba(17,14,28,0.8)', border: 'rgba(255,111,181,0.28)', line: 'rgba(236,233,245,0.9)', faint: 'rgba(176,170,196,0.35)', accent: '#ff6fb5' },
  island: { page: '#1a2a4a', image: 'island', bento: 'rgba(220,245,255,0.16)', border: 'rgba(255,255,255,0.4)', line: 'rgba(255,255,255,0.9)', faint: 'rgba(255,255,255,0.4)', accent: '#ff7a8a' },
  hacker: { page: '#000000', image: 'hacker', bento: 'rgba(0,8,3,0.88)', border: 'rgba(57,255,136,0.45)', line: 'rgba(57,255,136,0.95)', faint: 'rgba(57,255,136,0.28)', accent: '#39ff88', square: true },
  horror: { page: '#070506', image: 'horror-dungeon', bento: 'rgba(12,9,10,0.86)', border: 'rgba(214,40,52,0.3)', line: 'rgba(234,234,234,0.9)', faint: 'rgba(255,255,255,0.22)', accent: '#ff2b2b' },
  jungle: { page: '#16110c', image: 'jungle', bento: 'rgba(38,28,19,0.86)', border: 'rgba(226,176,96,0.28)', line: 'rgba(246,240,227,0.9)', faint: 'rgba(198,182,158,0.35)', accent: '#e2b060' },
};

const COMING_SOON: Swatch = { page: '#0b0b0d', bento: '#18181b', border: 'rgba(255,255,255,0.06)', line: 'rgba(255,255,255,0.35)', faint: 'rgba(255,255,255,0.12)', accent: 'rgba(255,255,255,0.35)' };

function MockPost({ s, media, edge }: { s: Swatch; media?: boolean; edge?: boolean }) {
  const r = s.square ? 0 : 6;
  const style: CSSProperties = s.flat
    ? { borderBottom: `1px solid ${s.border}`, padding: '6px 2px' }
    : { background: s.bento, border: `1px solid ${s.border}`, borderRadius: r, padding: 6 };
  return (
    <div style={style}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
        <div style={{ width: 10, height: 10, borderRadius: s.square ? 0 : 999, background: s.faint }} />
        <div style={{ flex: 1 }}>
          <div style={{ height: 3, width: '60%', borderRadius: 2, background: s.line }} />
          <div style={{ height: 3, width: '38%', marginTop: 3, borderRadius: 2, background: s.faint }} />
        </div>
      </div>
      {media ? <div style={{ height: 30, marginTop: 6, marginInline: edge ? -9 : 0, borderRadius: edge || s.square ? 0 : 4, background: s.faint }} /> : null}
    </div>
  );
}

const previewMedia = [
  '/login-stack/1102748658780737099.jpg',
  '/login-stack/1094937728185883349.jpg',
  '/login-stack/283375001553506642.jpg',
  '/login-stack/320248223522487843.jpg',
];

// Scale a complete desktop layout into the swatch. All coordinates use a 16:10 viewport.
function DesktopPreview({ value, s }: { value: string; s: Swatch }) {
  const immersive = value === 'immersive' || value === 'immersive-light';
  const player = value === 'scroller' || value === 'scroller-light';
  const radius = s.square ? 0 : 4;
  const panel = { fill: s.flat ? 'none' : s.bento, stroke: s.border, strokeWidth: 0.6, rx: radius };
  const nav = player ? 12 : 7;
  return (
    <svg aria-hidden="true" viewBox="0 0 320 200" className="absolute inset-0 h-full w-full" preserveAspectRatio="none">
      <g transform={`translate(${nav} 0)`}>
        <rect x="2" y="6" width="31" height="5" rx="1" fill={s.line} />
        <rect x="0" y="17" width="48" height="176" {...panel} />
        <rect x="3" y="22" width="42" height="11" rx={radius} fill={s.faint} opacity=".45" />
        {Array.from({ length: 10 }, (_, i) => (
          <g key={i} transform={`translate(7 ${28 + 16 * i})`}>
            <rect width="4" height="4" y="-2" rx="1" fill={i ? s.line : s.accent} />
            <rect x="8" y="-1" width={17 + (i % 3) * 4} height="2" rx="1" fill={i ? s.faint : s.line} />
          </g>
        ))}
      </g>
      {immersive ? (
        <g transform="translate(61 0)">
          <rect x="26" y="4" width="135" height="9" rx="4" fill={s.faint} opacity=".6" />
          {Array.from({ length: 8 }, (_, i) => (
            <rect key={i} x={i * 32} y="19" width="28" height="9" rx="2" fill={i ? s.faint : s.line} />
          ))}
          {Array.from({ length: 6 }, (_, i) => (
            <g key={i} transform={`translate(${(i % 3) * 85} ${36 + Math.floor(i / 3) * 80})`}>
              <image href={previewMedia[i % 4]} width="81" height="49" preserveAspectRatio="xMidYMid slice" />
              <circle cx="5" cy="58" r="4" fill={s.faint} />
              <rect x="13" y="55" width="58" height="3" rx="1" fill={s.line} />
              <rect x="13" y="62" width="33" height="2" fill={s.faint} />
            </g>
          ))}
        </g>
      ) : player ? (
        <g>
          <image href={previewMedia[1]} x="118" y="4" width="106" height="192" preserveAspectRatio="xMidYMid slice" />
          <rect x="125" y="171" width="56" height="4" rx="2" fill="white" />
          <rect x="125" y="181" width="78" height="3" rx="1" fill="white" opacity=".7" />
          {[0, 1, 2, 3].map(i => <circle key={i} cx="235" cy={121 + i * 18} r="5" fill={i ? s.faint : s.accent} />)}
        </g>
      ) : (
        <g>
          <rect x="62" y="4" width="169" height="10" {...panel} />
          {[0, 1, 2, 3, 4, 5].map(i => <circle key={i} cx={76 + 28 * i} cy="9" r="2" fill={i ? s.faint : s.accent} />)}
          {previewMedia.map((src, i) => (
            <g key={src} transform={`translate(${62 + i * 43} 19)`}>
              <rect width="40" height="15" {...panel} />
              <image href={src} x="2" y="2" width="11" height="11" preserveAspectRatio="xMidYMid slice" />
              <rect x="16" y="5" width="19" height="2" fill={s.line} />
              <rect x="16" y="9" width="13" height="2" fill={s.faint} />
            </g>
          ))}
          <rect x="62" y="40" width="169" height="153" {...panel} />
          <circle cx="74" cy="52" r="5" fill={s.accent} />
          <path d="M84 50h43 M69 65h104" stroke={s.line} strokeWidth="3" />
          <path d="M84 55h25 M69 71h81 M69 184h34 M192 184h32" stroke={s.faint} strokeWidth="2" />
          <image href={previewMedia[2]} x="69" y="78" width="155" height="98" preserveAspectRatio="xMidYMid slice" />
          <rect x="238" y="4" width="75" height="10" {...panel} />
          {[19, 113].map(y => (
            <g key={y} transform={`translate(238 ${y})`}>
              <rect width="75" height={y === 19 ? 88 : 80} {...panel} />
              <rect x="6" y="6" width="36" height="3" fill={s.line} />
              {[0, 1, 2, 3].map(i => (
                <g key={i} transform={`translate(10 ${20 + 16 * i})`}>
                  <circle r="4" fill={i ? s.faint : s.accent} />
                  <path d="M8 -2h32" stroke={s.line} strokeWidth="2" />
                  <path d="M8 3h47" stroke={s.faint} strokeWidth="2" />
                </g>
              ))}
            </g>
          ))}
        </g>
      )}
    </svg>
  );
}

interface ThemePreviewCardProps {
  desktop?: boolean;
  /** The row of Legacy looks: the same sample, a step smaller. */
  small?: boolean;
  value: string;
  label: string;
  active: boolean;
  available: boolean;
  onSelect: () => void;
}

export function ThemePreviewCard({ desktop = false, small = false, value, label, active, available, onSelect }: ThemePreviewCardProps) {
  const { t } = useTranslation();
  const { themeHues } = useAppTheme();
  const immersive = value === 'immersive' || value === 'immersive-light';
  const previewLabel = t('welcome.preview', { defaultValue: 'Preview' });
  const base = THEME_SWATCHES[value] ?? COMING_SOON;
  const scrollerPick = value === 'scroller' || value === 'scroller-light';
  const s = scrollerPick ? { ...base, accent: scrollerColor(themeHues.scroller).hex } : base;
  const pad = s.square ? 0 : 999;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      aria-label={isBuildingTheme(value) ? `${label}: ${previewLabel}` : label}
      className={cn('group flex shrink-0 flex-col items-center gap-2', !available && 'cursor-not-allowed opacity-40')}
    >
      <div
        data-theme-option
        style={active && scrollerPick ? { borderColor: s.accent } : undefined}
        data-active={active ? 'true' : 'false'}
        className={cn(
          'relative overflow-hidden rounded-xl border-2 transition-[border-color,transform] duration-200',
          desktop ? 'aspect-[8/5] w-full' : small ? 'h-[124px] w-[88px]' : 'h-[160px] w-[112px]',
          active ? 'border-white' : 'border-transparent group-hover:border-white/30',
          available && 'group-active:scale-[0.97]',
        )}
      >
        {/* Page colour on a layer, not the frame: the war and jungle picker
            rules repaint the frame's own background with !important. */}
        <div className="absolute inset-0" style={{ backgroundColor: s.page }} />
        {s.wash ? <div className="absolute inset-0" style={{ background: s.wash }} /> : null}
        {s.image ? (
          <img
            src={`/theme-previews/${s.image}.webp`}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : null}
        {desktop ? <DesktopPreview value={value} s={s} /> : (
          <div className="absolute inset-0 flex flex-col gap-[6px] p-[7px]" aria-hidden>
            <div
              style={{
                height: 12,
                ...(immersive ? { marginInline: -7 } : {}),
                borderRadius: immersive ? 0 : pad,
                background: s.flat && !immersive ? 'transparent' : s.bento,
                border: `1px solid ${s.border}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-around',
                padding: '0 6px',
              }}
            >
              {[0, 1, 2, 3].map((i) => (
                <div key={i} style={{ width: 4, height: 4, borderRadius: s.square ? 0 : 999, background: i === 0 ? s.accent : s.faint }} />
              ))}
            </div>
            {immersive && (
              <div className="flex h-[6px] items-center gap-1">
                {[0, 1, 2, 3].map(i => (
                  <div key={i} style={{ flex: 1, height: i ? 2 : 6, borderRadius: 3, background: i ? s.faint : s.line }} />
                ))}
              </div>
            )}
            <MockPost s={s} media edge={immersive} />
            {!small && <MockPost s={s} />}
            <div className="flex-1" />
            <div
              style={{
                height: 14,
                margin: immersive ? '0 -7px' : '0 10px',
                borderRadius: s.square || immersive ? 0 : 7,
                background: s.flat ? 'transparent' : s.bento,
                border: `1px solid ${s.border}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <div style={{ width: 10, height: 6, borderRadius: s.square ? 0 : 2, background: s.accent }} />
            </div>
          </div>
        )}
        {isBuildingTheme(value) && (
          <span className="absolute right-1 top-1 rounded-full bg-zinc-950 px-2 py-0.5 text-[10px] font-semibold text-white">{previewLabel}</span>
        )}
      </div>
      <span className={cn('truncate', small ? 'max-w-[88px] text-xs' : 'max-w-[112px] text-sm', active ? 'font-medium text-white' : 'text-zinc-400')}>{label}</span>
    </button>
  );
}
