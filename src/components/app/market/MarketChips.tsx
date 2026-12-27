import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CHAIN_DOT } from '@/lib/market/chain-dot';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';
import { FadeRow } from '@/components/ui/fade-row';

/** One filter chip on the Market page: white when picked, a quiet key when not. */
export function MarketChip({ on, dot, count: total, onClick, label, children }: {
  on: boolean;
  /** A small colour dot in front of the label. */
  dot?: string;
  count?: number;
  /** Says what it does when it shows no words. */
  label?: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      data-market-chip
      data-keep-white={on || undefined}
      aria-pressed={on}
      aria-label={label}
      onClick={onClick}
      className={cn(
        'relative inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-[13px] font-semibold transition-colors after:absolute after:-inset-y-1.5 after:inset-x-0',
        on ? 'border-white bg-white text-black' : 'border-white/10 bg-white/5 text-zinc-300 [@media(hover:hover)]:hover:text-white',
      )}
    >
      {dot ? <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: dot }} /> : null}
      {children}
      {total ? <span className="tabular-nums opacity-70">{formatCount(total)}</span> : null}
    </button>
  );
}

/** Chips on one line that scrolls sideways when it runs out of room. */
export function ChipRow({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <FadeRow role="group" aria-label={label} className="scrollbar-hide flex min-w-0 gap-2 overflow-x-auto">
      {children}
    </FadeRow>
  );
}

/** Pick any number of chains. Nothing picked means every chain. */
export function ChainChips({ chains, labels, value, onChange }: {
  chains: readonly number[];
  labels: Record<number, string>;
  value: number[];
  onChange: (next: number[]) => void;
}) {
  const { t } = useTranslation();
  return (
    <ChipRow label={t('collected.chains', { defaultValue: 'Chains' })}>
      {chains.map((c) => (
        <MarketChip
          key={c}
          on={value.includes(c)}
          dot={CHAIN_DOT[c]}
          onClick={() => onChange(value.includes(c) ? value.filter((x) => x !== c) : chains.filter((x) => x === c || value.includes(x)))}
        >
          {labels[c]}
        </MarketChip>
      ))}
    </ChipRow>
  );
}
