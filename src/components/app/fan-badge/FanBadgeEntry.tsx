/**
 * The way into the fan badge picker: one row with the badge, used in the
 * Money tab of the menu and on the Staking page. Signed out: nothing.
 *
 * @module components/app/fan-badge/FanBadgeEntry
 */
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Lock } from 'lucide-react';
import { useMyFanBadge, type FanBadgeDemo } from '@/hooks/use-fan-badge';
import { DEFAULT_FAN_BADGE, fanCountryName } from '@/lib/fan-badge';
import { cn } from '@/lib/utils';
import { FanBadgeArt } from './FanBadgeArt';

const FanBadgeSheet = lazy(() => import('./FanBadgeSheet').then((m) => ({ default: m.FanBadgeSheet })));

export function FanBadgeEntry({ className, demo, startOpen, onOpen }: {
  className?: string;
  demo?: FanBadgeDemo;
  startOpen?: boolean;
  /** Set where the row sits in a sheet: that sheet hides itself and shows the picker, so the two never stack. */
  onOpen?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { address, state } = useMyFanBadge(demo);
  const [open, setOpen] = useState(!!startOpen);
  // Stays mounted after the first open so closing still slides away.
  const [mounted, setMounted] = useState(!!startOpen);
  if (!address) return null;

  const badge = state?.badge ?? null;
  const staker = !!state?.staker;
  const sub = !state
    ? ' '
    : !staker
      ? t('fanBadge.lockedHint', 'Only for token stakers')
      : badge
        ? fanCountryName(badge.country, i18n.language)
        : t('fanBadge.pickHint', 'Pick your club colours');

  return (
    <>
      <button
        type="button"
        data-fan-badge-entry
        onClick={() => { if (onOpen) { onOpen(); return; } setMounted(true); setOpen(true); }}
        className={cn(
          'flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-left transition-transform active:scale-[0.97]',
          '[@media(hover:hover)]:hover:bg-white/[0.07]',
          className,
        )}
      >
        <span className={cn('relative flex-none', !staker && state && 'opacity-60')}>
          <FanBadgeArt badge={badge ?? DEFAULT_FAN_BADGE} size={40} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-white">{t('fanBadge.title', 'Fan badge')}</span>
          <span className="mt-0.5 block truncate text-xs text-white/60">{sub}</span>
        </span>
        {state && !staker
          ? <Lock aria-hidden className="h-4 w-4 flex-none text-white/60" />
          : <ChevronRight aria-hidden className="h-4 w-4 flex-none text-white/60" />}
      </button>
      {mounted && (
        <Suspense fallback={null}>
          <FanBadgeSheet open={open} onOpenChange={setOpen} demo={demo} />
        </Suspense>
      )}
    </>
  );
}
