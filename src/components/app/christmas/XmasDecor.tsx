/**
 * Christmas decorations (lib/christmas-decor), loaded when enabled or for the
 * Settings preview (xmas-decor-lazy): snow on top of the bars and pictures, and
 * a warm strand of lights under the bars. Overlays never take room or taps.
 * The page-wide snow is XmasSnow. The app draws the same set
 * (components/Christmas/XmasDecor).
 */

import type { CSSProperties } from 'react';
import Gifts from '@/components/ui/cut-icons/gifts';
import { createCutIcon } from '@/components/ui/cut-icons/create-cut-icon';
import { cn } from '@/lib/utils';
import './xmas-decor.css';

/** Snow on top of a profile picture. The caller's box is the picture's size. */
export function XmasFaceSnow({ className, style }: { className?: string; style?: CSSProperties }) {
  return <span data-xmas-decor="face" data-size="face" className={cn('xmas-decor xmas-cap', className)} style={style} aria-hidden="true" />;
}

/**
 * Snow along the top of a bar and lights under it. Drop it in as the last child
 * of the bar (position: relative, nothing clipped); it follows the bar's box.
 */
export function XmasPillDecor({ size = '12' }: { size?: '12' | '16' }) {
  return (
    <span data-xmas-pill className="xmas-decor xmas-pill-decor" aria-hidden="true">
      <span className="xmas-strand"><i /><i /><i /><i /></span>
      <span className="xmas-cap" data-size={size} />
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
