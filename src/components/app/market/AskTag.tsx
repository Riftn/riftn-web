import { Tag } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { TokenAmount } from '@/components/app/DhbAmount';

/** The asking price, on the picture of something you own that is for sale. */
export function AskTag({ amount, currency }: { amount: string; currency: string }) {
  const { t } = useTranslation();
  return (
    // Sits on the art, so its colours are pinned like the card's other badges.
    <span
      data-ask-tag
      data-on-media
      title={t('fractions.forSaleTab', { defaultValue: 'For sale' })}
      className="flex min-w-0 items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-semibold leading-none tabular-nums"
      style={{ background: 'rgba(0,0,0,0.72)', color: '#fff' }}
    >
      <Tag className="h-3 w-3 shrink-0" role="img" aria-label={t('fractions.forSaleTab', { defaultValue: 'For sale' })} />
      <span className="truncate"><TokenAmount amount={amount} currency={currency} coinClassName="h-3 w-3" /></span>
    </span>
  );
}
