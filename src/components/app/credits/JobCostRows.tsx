import { useTranslation } from 'react-i18next';
import { DhbCoin } from '@/components/app/DhbAmount';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusNote } from '@/components/app/StatusNote';

/**
 * What a paid job costs and what you hold, each amount once. A row keeps its
 * size while its number loads, so nothing below it moves.
 */
export function JobCostRows({ cost, usd, detail, held, missing, pricing, reading, error }: {
  /** Token amounts, already shortened. */
  cost: string;
  held: string;
  usd: string;
  /** How the total adds up, only when it is more than one price. */
  detail?: string | null;
  /** How many tokens are missing, when the balance is too small. */
  missing?: string | null;
  pricing?: boolean;
  reading?: boolean;
  error?: string | null;
}) {
  const { t } = useTranslation();
  const tokens = t('buyCoins.tokensUnit');
  return (
    <div className="divide-y divide-white/10 border-y border-white/10">
      <div className="flex min-h-[60px] items-center justify-between gap-3 py-2.5">
        <div className="min-w-0">
          <p className="text-sm font-medium text-white">{t('creator.total')}</p>
          {detail ? <p className="text-xs text-zinc-400">{detail}</p> : null}
        </div>
        {pricing ? (
          <Skeleton className="h-9 w-24 rounded-lg" />
        ) : (
          <div className="shrink-0 text-right">
            <p className="text-lg font-bold tabular-nums text-white">{cost} <DhbCoin label={tokens} /></p>
            <p className="text-xs tabular-nums text-zinc-400">≈ ${usd}</p>
          </div>
        )}
      </div>
      <div className="flex min-h-[44px] items-center justify-between gap-3 py-2.5 text-sm">
        <span className="text-zinc-400">{t('tokenPaywall.yourTokens')}</span>
        {reading ? (
          <Skeleton className="h-5 w-16 rounded-lg" />
        ) : (
          <span className={missing ? 'tabular-nums text-red-400' : 'tabular-nums text-white'}>{held} <DhbCoin label={tokens} /></span>
        )}
      </div>
      {missing && !pricing && !reading ? (
        <p className="py-2.5 text-sm text-red-400">{t('tokenPaywall.notEnoughNeedMore', { amount: missing })}</p>
      ) : null}
      {error && !pricing ? <StatusNote className="py-2.5">{error}</StatusNote> : null}
    </div>
  );
}
