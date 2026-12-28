/**
 * The confirm step before paying to open something, used on phones.
 *
 * Price first, who gets paid, Close or Pay. Paying and confirming show on the
 * Pay button itself rather than as toasts, then a short tick, then the caller
 * closes the sheet and plays the reveal on the item.
 */
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { ButtonLoader } from '@/components/app/DeHubLoader';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';

export type UnlockPhase = 'idle' | 'paying' | 'confirming' | 'done';

interface UnlockConfirmSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  who: string;
  sub: string;
  previewUrl?: string;
  priceLabel: string;
  dhbLabel: string;
  phase: UnlockPhase;
  doneLabel: string;
  onPay: () => void;
}

export function UnlockConfirmSheet({
  open, onOpenChange, title, who, sub, previewUrl, priceLabel, dhbLabel, phase, doneLabel, onPay,
}: UnlockConfirmSheetProps) {
  const { t } = useTranslation();
  const busy = phase === 'paying' || phase === 'confirming';
  return (
    <Drawer open={open} onOpenChange={o => { if (!busy) onOpenChange(o); }}>
      <DrawerContent column glass className="px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]" data-unlock-sheet={phase}>
        {phase === 'done' ? (
          <div className="flex flex-col items-center gap-2 py-8 text-white">
            <span className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-current text-white animate-in zoom-in-50 duration-300">
              <Check className="h-7 w-7" strokeWidth={2.6} />
            </span>
            <p className="text-lg font-semibold">{t('dmPaidLock.sheetUnlocked', 'Unlocked')}</p>
            <p className="text-sm text-white/65">{doneLabel}</p>
          </div>
        ) : (
          <>
            <DrawerHeader className="px-0 pb-3 pr-10 text-left">
              <DrawerTitle className="text-white text-lg">{title}</DrawerTitle>
            </DrawerHeader>
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 flex-none overflow-hidden rounded-lg bg-zinc-800">
                  {previewUrl && <img src={previewUrl} alt="" aria-hidden className="h-full w-full scale-125 object-cover" />}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">{who}</p>
                  <p className="truncate text-xs text-white/60">{sub}</p>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-white text-sm">{t('drawers.unlockPrice', 'Price')}</span>
                <span className="text-white text-lg font-bold">
                  {priceLabel}
                  <span className="ml-1.5 text-xs font-medium text-white/60">{dhbLabel}</span>
                </span>
              </div>
              <div className="flex gap-3 mt-1">
                <KitButton variant="quiet" className="flex-1" onClick={() => onOpenChange(false)} disabled={busy}>
                  {t('common.close', 'Close')}
                </KitButton>
                <KitButton className="flex-1" onClick={onPay} disabled={busy} data-unlock-pay>
                  {busy && <ButtonLoader />}
                  <span aria-live="polite">
                    {phase === 'paying'
                      ? t('dmPaidLock.sheetPaying', 'Paying')
                      : phase === 'confirming'
                        ? t('dmPaidLock.sheetConfirming', 'Confirming')
                        : t('dmPaidLock.sheetPay', { defaultValue: 'Pay {{price}}', price: priceLabel })}
                  </span>
                </KitButton>
              </div>
            </div>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}

export default UnlockConfirmSheet;
