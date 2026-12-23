import { TokenAmount } from '@/components/app/DhbAmount';
import { TOKENS_PER_USD } from '@/lib/ads/manager';
import { useAdPayWith } from '@/lib/ads/pay-with';
import { formatCompact, formatUsd } from '@/lib/ads/povr';

/** An ad amount in Tokens or $, whichever the person pays with. */
export function AdMoney({ usd }: { usd: number | null | undefined }) {
  const [payWith] = useAdPayWith();
  if (payWith === 'usd') return <>{formatUsd(usd)}</>;
  return <TokenAmount amount={formatCompact(Math.round(Number(usd ?? 0) * TOKENS_PER_USD))} coinClassName="size-3.5" />;
}
