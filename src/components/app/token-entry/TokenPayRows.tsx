import { useTranslation } from 'react-i18next';
import { TokenAmount } from '@/components/app/subscriptions/TokenAmount';

/** What it costs (left out where the sheet already shows the price), what is in the balance, and one line on what happens next. */
export function TokenPayRows({ label, cost, balance, note }: { label?: string; cost?: number; balance: number | null; note?: string }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-2 text-sm" data-token-pay>
      {cost !== undefined && (
        <div className="flex justify-between gap-3 text-zinc-400">
          <span>{label}</span>
          <TokenAmount value={cost} className="font-medium text-white" />
        </div>
      )}
      {balance !== null && (
        <div className="flex justify-between gap-3 text-zinc-400">
          <span>{t('ppvTopUp.yourBalance')}</span>
          <TokenAmount value={balance} className="text-white" />
        </div>
      )}
      {note && <p className="pt-2 border-t border-white/10 text-xs leading-relaxed text-zinc-400">{note}</p>}
    </div>
  );
}
