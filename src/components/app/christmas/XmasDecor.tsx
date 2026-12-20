/**
 * Christmas decorations (lib/christmas-decor), loaded for the preview or when enabled (xmas-decor-lazy). Overlays never take room or taps: each one is
 * absolutely placed inside the box it decorates, with pointer-events off.
 * Colours come from xmas-decor.css, so monochrome themes get a one-colour set.
 * The app draws the same shapes (components/Christmas/XmasDecor).
 */

import { useId, type CSSProperties } from 'react';
import Gifts from '@/components/ui/cut-icons/gifts';
import { createCutIcon } from '@/components/ui/cut-icons/create-cut-icon';
import { cn } from '@/lib/utils';
import './xmas-decor.css';

type DecorProps = { className?: string; style?: CSSProperties };

/** Santa hat. The caller places it over the top corner of a bell or avatar. */
export function XmasHat({ className, style }: DecorProps) {
  return (
    <svg data-xmas-decor="hat" className={cn('xmas-decor xmas-hat', className)} style={style} viewBox="0 0 32 24" aria-hidden="true">
      <path className="x-red" d="M2 19C4 8 10 1 19 1C26 1 29 7 29 14L26 15Q24 10 19 9L21 18Z" />
      <path className="x-shade" d="M10 18Q18 15 18 7Q25 7 28 14L26 15Q24 11 20 10L21 18Z" />
      <path className="x-shine" d="M6 13Q10 3 19 3Q12 5 6 13Z" />
      <path className="x-trim" d="M1 19Q1 17 4 16Q12 14 21 16Q24 17 23 21Q22 23 19 22Q12 21 4 23Q1 23 1 19Z" strokeWidth="1" />
      <circle className="x-trim" cx="27.5" cy="15" r="3.9" strokeWidth="1" />
    </svg>
  );
}

// Six pendants on a quadratic curve. The pattern starts at the bow so a
// resize never puts a bulb underneath it.
const pendants = [1, 2, 3, 3, 2, 1];

export function XmasLights({ className }: DecorProps) {
  const id = `xmas-lights-${useId().replace(/:/g, '')}`;
  return (
    <svg data-xmas-decor="lights" className={cn('xmas-decor xmas-lights', className)} aria-hidden="true">
      <defs>
        <pattern id={id} x="50%" width="120" height="12" patternUnits="userSpaceOnUse">
          <path className="x-wire" d="M0 1Q60 7 120 1" fill="none" />
          {pendants.map((color, i) => {
            const t = (i + 0.5) / pendants.length;
            return (
              <g key={i} className={`x-b${color}`} transform={`translate(${120 * t} ${1 + 12 * t * (1 - t)}) rotate(${(0.5 - t) * 32})`}>
                <circle cy="3.5" r="5" opacity=".11" />
                <circle cy="3.5" r="3.3" opacity=".22" />
                <path className="x-wire" d="M0 0V2" strokeWidth="2" />
                <ellipse cy="3.5" rx="1.85" ry="2.55" />
                <path className="x-glint" d="M-.6 2.5V3.5" strokeLinecap="round" />
              </g>
            );
          })}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

export function XmasBow({ className, style }: DecorProps) {
  return (
    <svg data-xmas-decor="bow" className={cn('xmas-decor xmas-bow', className)} style={style} viewBox="0 0 120 70" aria-hidden="true">
      <path className="x-shade" d="M55 29Q44 48 22 58L39 57L42 68L60 37L78 68L81 57L98 58Q76 48 65 29Z" />
      <path className="x-red" fillRule="evenodd" d="M60 26C35 -2 5 -5 5 19S22 52 60 34C98 52 115 43 115 19S85 -2 60 26ZM49 29Q12 10 16 24Q19 37 49 29ZM71 29Q108 10 104 24Q101 37 71 29Z" />
      <path className="x-shine" d="M11 17Q18 -6 50 21Q21 5 11 17ZM109 17Q102 -6 70 21Q99 5 109 17Z" />
      <rect className="x-knot" x="50" y="19" width="20" height="22" rx="7" strokeWidth="3" />
    </svg>
  );
}

/**
 * Lights along the top edge and a bow at the top centre of a nav pill. Drop it
 * in as the last child of the pill (position: relative); it fills the pill's
 * own box and clips to its corners.
 */
export function XmasPillDecor({ bow = 'md' }: { bow?: 'sm' | 'md' }) {
  return (
    <span data-xmas-pill className="xmas-decor xmas-pill-decor" aria-hidden="true">
      <XmasLights />
      <XmasBow className={bow === 'sm' ? 'xmas-bow-sm' : undefined} />
    </span>
  );
}

/** Snowy Home: the Home cut icon with snow along its roof, in the icon's own colour. */
export const XmasHomeIcon = createCutIcon('CutXmasHome', ({ weight }) => <>
  <path d="M4.9 13.4L16 4.9L27.1 13.4V24Q27.1 27.1 24 27.1H20V18.8H12V27.1H8Q4.9 27.1 4.9 24Z" fill="inherit" fillRule="evenodd" stroke="currentColor" strokeWidth={weight * 1.3} strokeLinejoin="round" />
  <path d="M3.4 11.5L16 1.9L28.6 11.5Q29.2 13.6 27.4 13.6L24.6 11.5Q24.4 14.4 22.6 13.4Q21.6 12.6 21.2 10.4L16 6.5L10.8 10.4Q10 13.2 8.6 12.9Q7.6 12.6 7.6 11.2L4.6 13.6Q2.8 13.6 3.4 11.5Z" fill="currentColor" />
</>);

/** Create becomes the house Gifts icon. */
export const XmasGiftIcon = Gifts;
