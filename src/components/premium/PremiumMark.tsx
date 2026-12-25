import type { SVGProps } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

/** The blue tick itself. Its colours are fixed, so it reads the same in every theme. */
export function PremiumTick(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0.5 0.5 23 23" fill="none" aria-hidden {...props}>
      <path d="M8.32 3.11A3.9 3.9 0 0 1 15.68 3.11A3.9 3.9 0 0 1 20.89 8.32A3.9 3.9 0 0 1 20.89 15.68A3.9 3.9 0 0 1 15.68 20.89A3.9 3.9 0 0 1 8.32 20.89A3.9 3.9 0 0 1 3.11 15.68A3.9 3.9 0 0 1 3.11 8.32A3.9 3.9 0 0 1 8.32 3.11Z" fill="#1d6ff0" />
      <path d="M7.5 12.4L10.7 15.6L16.7 8.9" stroke="#fffffe" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The blue tick beside a Premium member's name. */
export function PremiumMark({ size = 16, className }: { size?: number; className?: string }) {
  const { t } = useTranslation();
  const label = t('premiumPlan.member', 'Premium member');
  return (
    <span role="img" aria-label={label} title={label} data-premium-mark className={cn('inline-flex shrink-0 self-center', className)}>
      <PremiumTick style={{ width: size, height: size }} />
    </span>
  );
}
