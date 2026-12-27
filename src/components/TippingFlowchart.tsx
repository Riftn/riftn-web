import { useTranslation } from 'react-i18next';
import { DhbAmount } from '@/components/app/DhbAmount';
import { formatCount } from '@/lib/format-count';
import { GIFT_TIERS } from '@/lib/live/gift-tiers';
import { giftPicture } from '@/lib/post-gift';

/** Every gift and the smallest tip that plays it, straight from the list the tip sheet uses. */
const TippingFlowchart = () => {
  const { t } = useTranslation();
  return (
    <ul className="grid gap-x-10 sm:grid-cols-2">
      {[...GIFT_TIERS].reverse().map(tier => (
        <li key={tier.key} className="flex items-center gap-3 border-b border-border py-2.5">
          <img src={giftPicture(tier.key)} alt="" loading="lazy" decoding="async" width={32} height={32} className="h-8 w-8 shrink-0 object-contain" />
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{t(tier.labelKey, { defaultValue: tier.name })}</span>
          <DhbAmount amount={formatCount(tier.min)} className="text-sm font-semibold tabular-nums" />
        </li>
      ))}
    </ul>
  );
};

export default TippingFlowchart;
