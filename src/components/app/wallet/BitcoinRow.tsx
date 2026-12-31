import { HIDDEN_BALANCE, useBalanceHidden } from '@/lib/balance-privacy';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDownToLine, ReceiptText, ScanLine, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { bitcoinNetwork } from '@/lib/bitcoin/access';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { isUnlockAvailable } from '@/lib/smart-wallet';
import { TOKEN_ICONS } from './coin-icons';
import type { BitcoinView } from './BitcoinSheet';

const BitcoinSheet = lazyWithRetry(() => import('./BitcoinSheet'));

const ACTIONS: { view: BitcoinView; icon: typeof Send; key: string; label: string }[] = [
  { view: 'receive', icon: ArrowDownToLine, key: 'wallet.receive', label: 'Receive' },
  { view: 'send', icon: Send, key: 'wallet.send', label: 'Send' },
  { view: 'request', icon: ReceiptText, key: 'bitcoin.request', label: 'Request' },
  { view: 'scan', icon: ScanLine, key: 'bitcoin.scan', label: 'Scan' },
];

export const satsInUsd = (sats: number, price?: number) =>
  price ? (sats * price / 1e8).toLocaleString('en-US', { style: 'currency', currency: 'USD' }) : '';

/** Bitcoin over Lightning, one more coin in the wallet list. */
export function BitcoinRow({ owner, price }: { owner: string; price?: number }) {
  const { t } = useTranslation();
  const [network] = useState(bitcoinNetwork);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<BitcoinView | null>(null);
  const amountsHidden = useBalanceHidden();
  const [balance, setBalance] = useState<number | null>(null);

  useEffect(() => {
    if (network) void import('@/lib/bitcoin/wallet').then(({ lastBalance }) => setBalance(lastBalance(owner, network)));
  }, [owner, network]);

  const refresh = useCallback(async () => {
    if (!network) return;
    try {
      const { readBalance } = await import('@/lib/bitcoin/wallet');
      setBalance(await readBalance(owner, network));
    } catch { /* the last balance stays on screen */ }
  }, [owner, network]);

  if (!network) return null;

  const toggle = () => {
    // Looking never asks for the password; only moving bitcoin does.
    if (!open && isUnlockAvailable()) void refresh();
    setOpen(!open);
  };

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={toggle}
        className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors [@media(hover:hover)]:hover:bg-white/[0.04]"
      >
        <img src={TOKEN_ICONS.BTC} alt="" className="h-9 w-9 shrink-0 rounded-full" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-white">Bitcoin</span>
          <span className="block text-xs text-zinc-500">Lightning</span>
        </span>
        {balance !== null && (
          <span className="text-right">
            <span className={`block text-sm font-medium tabular-nums ${balance ? 'text-white' : 'text-zinc-500'}`}>{amountsHidden ? HIDDEN_BALANCE : `${balance.toLocaleString()} sats`}</span>
            {balance > 0 && <span className="block text-xs text-zinc-500">{amountsHidden ? HIDDEN_BALANCE : satsInUsd(balance, price)}</span>}
          </span>
        )}
      </button>
      <div className={`grid transition-[grid-template-rows,opacity,visibility] duration-200 ease-out motion-reduce:transition-none ${open ? 'grid-rows-[1fr] opacity-100' : 'invisible grid-rows-[0fr] opacity-0'}`}>
        <div className="overflow-hidden">
          <div data-wallet-actions className="grid grid-cols-4 gap-1.5 px-4 pb-3 pt-1 sm:gap-2">
            {ACTIONS.map(({ view: next, icon: Icon, key, label }) => (
              <Button key={next} variant="glass" quiet className="h-auto min-w-0 flex-col gap-1.5 px-1 py-3" onClick={() => setView(next)}>
                <Icon className="h-5 w-5" />
                <span className="max-w-full truncate text-xs">{t(key, label)}</span>
              </Button>
            ))}
          </div>
        </div>
      </div>
      {view && (
        <Suspense fallback={null}>
          <BitcoinSheet owner={owner} network={network} price={price} balance={balance ?? 0} view={view} onView={setView} onChanged={refresh} />
        </Suspense>
      )}
    </div>
  );
}
