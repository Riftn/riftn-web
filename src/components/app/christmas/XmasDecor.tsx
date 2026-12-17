/**
 * Christmas decorations (lib/christmas-decor), loaded only once someone turns
 * them on (xmas-decor-lazy). Overlays never take room or taps: each one is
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
      <path className="x-red" d="M3 20Q8 4 20 3Q28 3 29 13L26 14Q24 8 19 9Q14 11 13 20Z" />
      <path className="x-fold" d="M3 20Q8 4 20 3" fill="none" strokeWidth="1.2" />
      <rect className="x-trim" x="1" y="17.5" width="17" height="5.5" rx="2.75" strokeWidth=".8" />
      <circle className="x-trim" cx="27.5" cy="15" r="3.2" strokeWidth=".8" />
    </svg>
  );
}

/** A string of lights, repeated across whatever width it is given. */
export function XmasLights({ className }: DecorProps) {
  const id = `xmas-lights-${useId().replace(/:/g, '')}`;
  return (
    <svg data-xmas-decor="lights" className={cn('xmas-decor xmas-lights', className)} aria-hidden="true">
      <defs>
        <pattern id={id} width="96" height="10" patternUnits="userSpaceOnUse">
          <path className="x-wire" d="M0 1.5Q12 7 24 1.5T48 1.5T72 1.5T96 1.5" fill="none" strokeWidth="1" />
          <circle className="x-b1" cx="12" cy="6.3" r="2" />
          <circle className="x-b2" cx="36" cy="6.3" r="2" />
          <circle className="x-b3" cx="60" cy="6.3" r="2" />
          <circle className="x-b4" cx="84" cy="6.3" r="2" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

/** Ribbon bow, flat (no gradients) so it reads on every theme. */
export function XmasBow({ className, style }: DecorProps) {
  return (
    <svg data-xmas-decor="bow" className={cn('xmas-decor xmas-bow', className)} style={style} viewBox="0 0 120 70" aria-hidden="true">
      <path className="x-ribbon" d="M60 30C42 6 14 4 12 20C10 36 38 40 60 30Z" strokeWidth="3" />
      <path className="x-ribbon" d="M60 30C78 6 106 4 108 20C110 36 82 40 60 30Z" strokeWidth="3" />
      <path className="x-ribbon" d="M56 34L40 66L48 62L52 68L60 38Z" strokeWidth="2.4" />
      <path className="x-ribbon" d="M64 34L80 66L72 62L68 68L60 38Z" strokeWidth="2.4" />
      <rect className="x-knot" x="52" y="22" width="16" height="16" rx="5" strokeWidth="3" />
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
