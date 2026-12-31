import type { ReactNode } from 'react';

/** Each coin's own colour, washed over the page. Anything else is grey. */
const TINTS: Record<string, string> = {
  DHB: '196, 146, 62',
  ETH: '98, 126, 234',
  BNB: '222, 172, 32',
  BTC: '247, 147, 26',
  SOL: '140, 92, 246',
  USDC: '39, 117, 202',
  USDT: '38, 161, 123',
};

/** One coin in the wallet: what it is, how much, and what that is worth. */
export function CoinCard({ symbol, icon, name, amount, worth, onClick }: {
  symbol: string;
  icon?: string;
  name: ReactNode;
  amount: ReactNode;
  worth?: ReactNode;
  onClick: () => void;
}) {
  const tint = TINTS[symbol] ?? '128, 132, 142';
  return (
    <button
      type="button"
      data-coin-card={symbol}
      onClick={onClick}
      className="flex min-h-[7.25rem] min-w-0 flex-col justify-between gap-4 rounded-xl p-3 text-left text-foreground transition-transform active:scale-[0.98]"
      style={{
        backgroundColor: 'hsl(var(--background) / 0.55)',
        backgroundImage: `linear-gradient(135deg, rgba(${tint}, 0.3), rgba(${tint}, 0.1))`,
        boxShadow: `inset 0 0 0 1px rgba(${tint}, 0.28)`,
      }}
    >
      <span className="flex min-w-0 max-w-full items-center gap-2">
        {icon ? (
          <img src={icon} alt="" className="h-7 w-7 shrink-0 rounded-full" />
        ) : (
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-foreground/10 text-[10px] font-bold">{symbol.slice(0, 2)}</span>
        )}
        <span className="truncate text-sm font-medium">{name}</span>
      </span>
      <span className="block min-w-0 max-w-full">
        <span className="block truncate text-lg font-semibold leading-tight tabular-nums">{amount}</span>
        <span className="mt-0.5 block min-h-4 truncate text-xs text-foreground/75 tabular-nums">{worth}</span>
      </span>
    </button>
  );
}
