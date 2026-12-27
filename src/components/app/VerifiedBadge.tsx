import { useTranslation as _useCopy } from 'react-i18next';
import { useInlineBadgeFont } from '@/hooks/use-inline-badge-font';
import { nameBadgeHeight } from '@/lib/name-badge-layout';
import { cn } from '@/lib/utils';

/** The white verified mark: the height of every other badge, standing on the name's line. */
export function VerifiedBadge({ className }: { className?: string }) {
  const { t: _copy } = _useCopy();
  const ref = useInlineBadgeFont();
  const label = _copy("copy.7ca9d36a6c25", { defaultValue: "Verified account" });
  return (
    <span ref={ref} data-verified-badge role="img" aria-label={label}
      style={{ width: nameBadgeHeight(), height: nameBadgeHeight(), lineHeight: 0, verticalAlign: 'baseline' }}
      className={cn('relative inline-block shrink-0 self-baseline text-white', className)}>
      <svg className="absolute inset-0 h-full w-full" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="1 1 22 22" aria-hidden>
        <circle cx="12" cy="12" r="10" />
        <path d="m8.2 12.4 2.6 2.6 5-5.4" />
      </svg>
    </span>
  );
}
