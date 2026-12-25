import { lazy, Suspense, useRef, useState, type ReactNode, type SVGProps, type SyntheticEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useIsPremium } from '@/hooks/use-premium-status';
import { cn } from '@/lib/utils';

const PremiumNote = lazy(() => import('./PremiumNote'));

/** The blue tick itself. Its colours are fixed, so it reads the same in every theme. */
export function PremiumTick(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0.5 0.5 23 23" fill="none" aria-hidden {...props}>
      <path d="M8.32 3.11A3.9 3.9 0 0 1 15.68 3.11A3.9 3.9 0 0 1 20.89 8.32A3.9 3.9 0 0 1 20.89 15.68A3.9 3.9 0 0 1 15.68 20.89A3.9 3.9 0 0 1 8.32 20.89A3.9 3.9 0 0 1 3.11 15.68A3.9 3.9 0 0 1 3.11 8.32A3.9 3.9 0 0 1 8.32 3.11Z" fill="#1d6ff0" />
      <path d="M7.5 12.4L10.7 15.6L16.7 8.9" stroke="#fffffe" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * The blue tick beside a paying member's name; a tap says what it is. Wraps the
 * animal badge, which shows for everyone else: a name carries one or the other.
 */
export function PremiumMark({ address, size = 16, className, children }: { address?: string | null; size?: number; className?: string; children?: ReactNode }) {
  const { t } = useTranslation();
  const premium = useIsPremium(address);
  const anchor = useRef<HTMLSpanElement>(null);
  // The note only mounts once the tick has been tapped: a chat draws hundreds of these.
  const [open, setOpen] = useState<boolean | null>(null);
  if (!premium) return <>{children}</>;
  const label = t('premiumPlan.member', 'Premium member');
  // Most names sit inside a row or link of their own, which must not open too.
  const toggle = (event: SyntheticEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setOpen((now) => !now);
  };
  return (
    <>
      <span
        ref={anchor}
        role="button"
        tabIndex={0}
        aria-label={label}
        aria-expanded={!!open}
        title={label}
        data-premium-mark
        onClick={toggle}
        onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') toggle(event); }}
        className={cn('relative inline-flex shrink-0 cursor-pointer self-center before:absolute before:-inset-1.5', className)}
      >
        <PremiumTick style={{ width: size, height: size }} />
      </span>
      {open !== null && (
        <Suspense fallback={null}>
          <PremiumNote open={open} onOpenChange={setOpen} anchor={anchor} />
        </Suspense>
      )}
    </>
  );
}
