import { useTranslation } from 'react-i18next';
import Crown from '@/components/ui/cut-icons/premium';
import { cn } from '@/lib/utils';
import './premium-name.css';

/** The crown beside a Premium member's name. */
export function PremiumMark({ size = 14, className }: { size?: number; className?: string }) {
  const { t } = useTranslation();
  const label = t('premiumPlan.member', 'Premium member');
  return (
    <span role="img" aria-label={label} title={label} data-premium-mark className={cn('inline-flex shrink-0 self-center text-white', className)}>
      <Crown aria-hidden className="premium-crown" style={{ width: size, height: size }} />
    </span>
  );
}
