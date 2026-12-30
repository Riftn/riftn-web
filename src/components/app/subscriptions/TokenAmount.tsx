import dehubCoin from '@/assets/dehub-coin.png';
import { tokenLabel } from '@/lib/token-label';
import { cn } from '@/lib/utils';

/** A token amount: the coin and the number, no word. */
export function TokenAmount({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 tabular-nums', className)}>
      <img src={dehubCoin} alt={tokenLabel()} className="w-4 h-4 shrink-0" />
      {value.toLocaleString(undefined, { maximumFractionDigits: 3 })}
    </span>
  );
}
