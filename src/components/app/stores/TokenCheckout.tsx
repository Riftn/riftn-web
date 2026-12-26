/**
 * Paying for a Shop item from the app balance: the balance line and the
 * "opens shortly" note, shared by the store drawer and the live stream
 * checkout so both read the same.
 */
import { useTranslation } from 'react-i18next';
import { Info } from 'lucide-react';
import { TokenAmount } from '@/components/app/DhbAmount';
import { useAppTokens } from '@/hooks/use-app-tokens';
import type { ProductQuote } from '@/hooks/use-product-checkout';
import { cn } from '@/lib/utils';

const fmt = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 6 });

/** How many whole tokens the buyer is short, or 0. Balance is null while it loads. */
export function useTokenShortfall(quote: ProductQuote | null): { balance: number | null; short: number } {
  const { data } = useAppTokens(!!quote?.payWithTokens);
  if (!quote?.payWithTokens) return { balance: null, short: 0 };
  const balance = data ? Number(data.balance) : null;
  if (balance === null || !Number.isFinite(balance)) return { balance: null, short: 0 };
  return { balance, short: Math.max(0, Math.ceil(quote.dhbAmount - balance)) };
}

/** "Your balance 1,234 [coin] Tokens", and how many more are needed when short. */
export function TokenBalanceLine({ quote, className }: { quote: ProductQuote; className?: string }) {
  const { t } = useTranslation();
  const { balance, short } = useTokenShortfall(quote);
  if (!quote.payWithTokens || balance === null) return null;
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs', className)}>
      <span className="inline-flex items-center gap-1.5 opacity-80">
        {t('stores.yourBalance', { defaultValue: 'Your balance' })}
        <TokenAmount amount={fmt(balance)} coinClassName="h-3.5 w-3.5" />
      </span>
      {short > 0 && (
        <span className="font-medium text-red-500">
          {t('stores.needMoreTokens', { defaultValue: 'You need {{amount}} more tokens', amount: fmt(short) })}
        </span>
      )}
    </div>
  );
}

/** App tokens are on, but this checkout can't take them yet. Nothing was charged. */
export function TokensSoonNote({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <div className={cn('flex gap-2.5 rounded-xl border p-3', className)}>
      <Info className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="text-xs">
        <p className="font-semibold">{t('stores.tokensSoon', { defaultValue: 'Paying with tokens opens shortly' })}</p>
        <p className="mt-0.5 opacity-80">{t('stores.tokensSoonHint', { defaultValue: 'Nothing has been charged. Please try again in a little while.' })}</p>
      </div>
    </div>
  );
}
