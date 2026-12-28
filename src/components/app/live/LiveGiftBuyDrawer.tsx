import { useTranslation as _useCopy } from 'react-i18next';
import { useCallback } from 'react';

import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { CryptoTokenBuy, useCryptoTopupState } from '@/components/app/wallet/CryptoTokenBuy';
import { TokenLaunchNotify } from '@/components/app/token-launch/TokenLaunchNotify';
import { APP_TOKENS_QUERY_KEY } from '@/hooks/use-app-tokens';
import { useQueryClient } from '@tanstack/react-query';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onFunded: () => void;
  returnTo?: string;
};

/** Buying tokens as a sheet of its own. */
export function LiveGiftBuyDrawer({ open, onOpenChange, onFunded, returnTo }: Props) {
  const { t: _copy } = _useCopy();
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent column glass className="px-4 pb-8 max-h-[90dvh]">
        <DrawerHeader className="pl-0 border-b border-white/10 mb-4 text-left">
          <DrawerTitle className="text-white">{_copy("copy.1dffe3aad33c", { defaultValue: "Buy tokens" })}</DrawerTitle>
        </DrawerHeader>
        <LiveGiftBuyPanel open={open} onClose={() => onOpenChange(false)} onFunded={onFunded} returnTo={returnTo} />
      </DrawerContent>
    </Drawer>
  );
}

type PanelProps = {
  /** The sale state is only read while it is in view. */
  open: boolean;
  /** The way back to what the tokens are for. */
  onClose: () => void;
  onFunded: () => void;
  returnTo?: string;
  /** Shown inside a sheet that already draws its own way back. */
  inFlow?: boolean;
};

/**
 * Buying tokens, without a sheet around it: the tip sheet shows it as one of
 * its own steps, so a sender who runs short never leaves the tip.
 */
export function LiveGiftBuyPanel({ open, onClose, onFunded, returnTo = 'gift', inFlow = false }: PanelProps) {
  const { t: _copy } = _useCopy();
  const queryClient = useQueryClient();
  // Callers name where the buyer goes back to; the known places are worded here.
  const returnLabel = returnTo === 'gift'
    ? _copy("copy.a1954b15a745", { defaultValue: "gift" })
    : returnTo === 'post'
      ? _copy("copy.72231043bc18", { defaultValue: "post" })
      : returnTo;
  const tokenSale = useCryptoTopupState(open);

  const delivered = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['wallet-tokens'] });
    queryClient.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] });
    onFunded();
  }, [onFunded, queryClient]);

  const backButton = inFlow ? null : (
    <Button variant="glass" quiet className="w-full" onClick={onClose}>{_copy("copy.7ff60540f666", { defaultValue: "Back to {{value1}}", value1: returnLabel })}</Button>
  );

  // In-app Tokens are what is on sale; the launch list shows only when the server has them off.
  if (tokenSale === 'off') return <div className="overflow-y-auto pb-3"><TokenLaunchNotify compact /></div>;

  return (
    <div data-wallet-page className="overflow-y-auto space-y-4 pb-3">
      {open && <CryptoTokenBuy active={open} onDelivered={delivered} />}
      {backButton}
    </div>
  );
}
