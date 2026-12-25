import { useId } from 'react';
import { CROSS_GOLD, CROSS_PATH, WORDMARK_PATH } from './christmasScene';

interface Props {
  wordmark?: boolean;
  light?: boolean;
  width: number;
  height: number;
}

/** Use the intro's original paths without starting a canvas animation. */
export default function ChristmasLogo({ wordmark, light, width, height }: Props) {
  const gold = useId();
  return (
    <svg
      role="img"
      aria-label="Riftn"
      data-christmas-logo={wordmark ? 'wordmark' : 'cross'}
      width={width}
      height={height}
      viewBox={wordmark ? '0 0 720 213' : '408 35 122 178'}
      className="block shrink-0 pointer-events-none"
    >
      <defs>
        <linearGradient id={gold} gradientUnits="userSpaceOnUse" x1="457" y1="35" x2="487" y2="212">
          {CROSS_GOLD.map((color, i) => (
            <stop key={color} offset={i / (CROSS_GOLD.length - 1)} stopColor={color} />
          ))}
        </linearGradient>
      </defs>
      {wordmark && <path d={WORDMARK_PATH} fill={light ? '#080808' : '#fff'} />}
      <path d={CROSS_PATH} fill={`url(#${gold})`} />
    </svg>
  );
}
