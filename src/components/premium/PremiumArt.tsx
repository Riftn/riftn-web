import type { SVGProps } from 'react';
import { PREMIUM_CROWN_PATHS, PREMIUM_TICK_PATHS, type PremiumLook } from '@/lib/name-badge-layout';

/** The blue tick itself. Its colours are fixed, so it reads the same in every theme. */
export function PremiumTick(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0.5 0.5 23 23" fill="none" aria-hidden {...props}>
      <path d={PREMIUM_TICK_PATHS.seal} fill="#1d6ff0" />
      <path d={PREMIUM_TICK_PATHS.check} stroke="#fffffe" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The crown, in the colour of the words around it. */
export function PremiumCrown(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="2.6 2.4 26.8 26.8" fill="none" aria-hidden {...props}>
      <path d={PREMIUM_CROWN_PATHS.line} stroke="currentColor" strokeWidth={PREMIUM_CROWN_PATHS.width} strokeLinejoin="round" />
      <path d={PREMIUM_CROWN_PATHS.base} fill="currentColor" />
    </svg>
  );
}

/** Whichever of the two someone wears. */
export function PremiumArt({ look, ...props }: { look: PremiumLook } & SVGProps<SVGSVGElement>) {
  return look === 'crown' ? <PremiumCrown {...props} /> : <PremiumTick {...props} />;
}
