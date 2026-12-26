import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { tokenLabel } from '@/lib/token-label';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/contexts/AuthContext';
import { mockTrade } from '@/hooks/use-launchpad-trades';
import { toast } from 'sonner';
import { KitButton, PageSection } from '@/components/app/page-kit/PageKit';
import type { LaunchpadToken } from '@/hooks/use-launchpad-tokens';

export function TradePanel({ token }: { token: LaunchpadToken }) {
  const { t } = useTranslation();
  const { walletAddress, openLoginModal } = useAuth() as { walletAddress?: string; openLoginModal: () => void };
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [amount, setAmount] = useSurfaceDraft("components/app/launchpad/TradePanel.tsx:amount", '');
  const [busy, setBusy] = useState(false);
  const disabled = token.status !== 'bonding';

  async function submit() {
    if (!walletAddress) { openLoginModal(); return; }
    const n = Number(amount);
    if (!(n > 0)) { toast.error(t('launchpad.enterAmount')); return; }
    setBusy(true);
    try {
      await mockTrade({ tokenId: token.id, side, amount: n });
      setAmount.complete(amount, '');
      toast.success(t(side === 'buy' ? 'launchpad.boughtMock' : 'launchpad.soldMock', { symbol: token.symbol }));
    } catch (e) {
      toast.error((e as Error)?.message ?? t('launchpad.tradeFailed'));
    } finally { setBusy(false); }
  }

  return (
    <PageSection as="div" className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {(['buy', 'sell'] as const).map(s => (
          <button key={s} type="button" data-kit-chip data-active={side === s ? 'true' : undefined} aria-pressed={side === s} onClick={() => setSide(s)} className="h-9 justify-center">
            {t(s === 'buy' ? 'launchpad.sideBuy' : 'launchpad.sideSell')}
          </button>
        ))}
      </div>
      <label className="block text-xs text-white/60">
        {t('launchpad.amountIn', { symbol: side === 'buy' ? tokenLabel() : token.symbol })}
        <input value={amount} onChange={e => setAmount(e.target.value.replace(/,/g, '.').replace(/[^0-9.]/g, ''))}
          inputMode="decimal" placeholder="0.00"
          className="mt-1 w-full rounded-lg bg-white/5 border border-white/10 px-3 py-2.5 text-white text-lg font-semibold focus:outline-none" />
      </label>
      <div className="grid grid-cols-4 gap-2">
        {['1', '10', '100', '1000'].map(v => (
          <button key={v} type="button" data-kit-chip onClick={() => setAmount(v)} className="justify-center">{v}</button>
        ))}
      </div>
      <KitButton onClick={submit} disabled={disabled || busy} className="w-full">
        {disabled ? t('launchpad.tradingClosed') : busy ? t('launchpad.submitting') : t(side === 'buy' ? 'launchpad.buySymbol' : 'launchpad.sellSymbol', { symbol: token.symbol })}
      </KitButton>
      <p className="text-center text-xs text-white/60">{t('launchpad.mockTradeNote')}</p>
    </PageSection>
  );
}
