import { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { LiveGiftBuyPanel } from '@/components/app/live/LiveGiftBuyDrawer';
import { StayOnPage } from '@/components/app/wallet/usePackCheckout';

/**
 * Buying tokens over a running game: the usual packs and ways to pay, in a sheet.
 * Anything that needs another site opens it in a new tab, so the game stays loaded.
 */
export function GameTopup({ title, onClose, onFunded }: { title: string; onClose: () => void; onFunded?: () => void }) {
  const { t } = useTranslation();
  const funded = useCallback(() => onFunded?.(), [onFunded]);
  // Steering keys belong to the sheet while it is open, not to the page under it.
  useEffect(() => { (document.activeElement as HTMLElement | null)?.blur?.(); }, []);
  return (
    <StayOnPage.Provider value={funded}>
      <Drawer open onOpenChange={open => { if (!open) onClose(); }}>
        <DrawerContent glass data-game-topup overlayClassName="z-[110]" className="z-[110] mx-auto max-h-[92dvh] max-w-lg px-4 pb-6">
          <DrawerHeader className="mb-2 px-0">
            <DrawerTitle className="text-white">{t('tokenPacks.title', { defaultValue: 'Buy tokens' })}</DrawerTitle>
          </DrawerHeader>
          <LiveGiftBuyPanel open onClose={onClose} onFunded={funded} returnTo={title} />
        </DrawerContent>
      </Drawer>
    </StayOnPage.Provider>
  );
}
