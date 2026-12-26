import { lazy, Suspense, useState, type CSSProperties, type ReactNode, type SVGProps, type SyntheticEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useInlineBadgeFont } from '@/hooks/use-inline-badge-font';
import { useIsPremium } from '@/hooks/use-premium-status';
import { BADGE_TAP_AREA, BADGE_TAP_LINE, PREMIUM_TICK_PATHS, nameBadgeHeight } from '@/lib/name-badge-layout';
import { cn } from '@/lib/utils';

const PremiumNote = lazy(() => import('./PremiumNote'));
const PremiumSheet = lazy(() => import('./PremiumPicker'));

/** The blue tick itself. Its colours are fixed, so it reads the same in every theme. */
export function PremiumTick(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0.5 0.5 23 23" fill="none" aria-hidden {...props}>
      <path d={PREMIUM_TICK_PATHS.seal} fill="#1d6ff0" />
      <path d={PREMIUM_TICK_PATHS.check} stroke="#fffffe" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

interface PremiumMarkProps {
  address?: string | null;
  /** A fixed height for a centred group of badges (profiles). Beside a name leave it out: the name decides. */
  artworkSize?: string;
  /** A finger-sized tap area, as BadgeIcon has on feed cards. */
  cardTarget?: boolean;
  children?: ReactNode;
}

/**
 * The blue tick beside a paying member's name; a tap says what it is. Wraps the
 * animal badge, which shows for everyone else: a name carries one or the other.
 * Pages use NameBadge, which holds both.
 */
export function PremiumMark({ address, children, ...look }: PremiumMarkProps) {
  return useIsPremium(address) ? <Mark {...look} /> : <>{children}</>;
}

/** Stands exactly where BadgeIcon would: same height, same line. */
function Mark({ artworkSize, cardTarget }: Pick<PremiumMarkProps, 'artworkSize' | 'cardTarget'>) {
  const { t } = useTranslation();
  const anchor = useInlineBadgeFont();
  // The note only mounts once the tick has been tapped: a chat draws hundreds of these.
  const [open, setOpen] = useState<boolean | null>(null);
  const [plans, setPlans] = useState<boolean | null>(null);
  const side = artworkSize ?? nameBadgeHeight();
  const box: CSSProperties = { display: 'inline-block', position: 'relative', width: side, height: side, lineHeight: 0, verticalAlign: 'baseline' };
  const art = <PremiumTick className="absolute inset-0 h-full w-full" />;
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
        style={cardTarget ? BADGE_TAP_AREA : box}
        className={cn('relative shrink-0 cursor-pointer before:absolute before:-inset-1.5', artworkSize ? 'self-center' : 'self-baseline')}
      >
        {cardTarget ? <span style={artworkSize ? undefined : BADGE_TAP_LINE}><span style={box}>{art}</span></span> : art}
      </span>
      {open !== null && (
        <Suspense fallback={null}>
          <PremiumNote open={open} onOpenChange={setOpen} anchor={anchor} onMore={() => setPlans(true)} />
        </Suspense>
      )}
      {plans !== null && (
        // Drawn inside the row it was opened from, so its presses stop here.
        <span className="contents" onClick={(event) => event.stopPropagation()}>
          <Suspense fallback={null}>
            <PremiumSheet open={plans} onClose={() => setPlans(false)} />
          </Suspense>
        </span>
      )}
    </>
  );
}
