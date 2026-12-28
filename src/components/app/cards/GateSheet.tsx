import { useTranslation } from 'react-i18next';
import Lock from '@/components/ui/cut-icons/privacy';
import { DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { DhbAmount } from '@/components/app/DhbAmount';
import { formatCount } from '@/lib/format-count';
import { VerifyUnlockButton } from './VerifyUnlockButton';

/** The inside of the drawer a post opens when only holders may see it. */
export default function GateSheet({ price, currency, tokenAddress, chainId, onUnlocked }: {
  price?: number | null;
  currency?: string | null;
  tokenAddress?: string;
  chainId?: number;
  onUnlocked: () => void;
}) {
  const { t } = useTranslation();
  const amount = Number(price);
  return (
    <>
      <DrawerHeader className="px-0 pb-1 text-left">
        <DrawerTitle className="flex items-center gap-2 text-white">
          <Lock className="h-5 w-5" />
          {t('drawers.gatedTitle')}
        </DrawerTitle>
      </DrawerHeader>
      {amount > 0 ? (
        <div className="space-y-3">
          <div className="flex min-h-11 items-center justify-between gap-3 text-white">
            <span className="text-sm">{t('drawers.mustHoldToView')}</span>
            <DhbAmount amount={formatCount(amount)} currency={currency} className="text-lg font-bold" iconClassName="h-5 w-5" />
          </div>
          <VerifyUnlockButton
            requiredAmount={amount}
            currency={currency || 'DHB'}
            tokenAddress={tokenAddress}
            chainId={chainId}
            onUnlocked={onUnlocked}
          />
        </div>
      ) : (
        <p className="py-2 text-sm text-zinc-300">{t('drawers.gatedDescription')}</p>
      )}
    </>
  );
}
