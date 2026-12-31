import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { TokenPayRows } from '@/components/app/token-entry/TokenPayRows';
import { APP_TOKENS_QUERY_KEY } from '@/hooks/use-app-tokens';
import { tokenPayError } from '@/hooks/use-subscriptions';
import { useTokenCheckout } from '@/hooks/use-token-checkout';
import { newAppTokenKey } from '@/lib/api/dehub/app-tokens';
import { askLiveCaptions, payLiveCaptions } from '@/lib/live/live-captions';

// One payment keeps its key until the server confirms it: pressing again after
// a lost connection, even on a new sheet, is never taken twice.
let openKey: string | null = null;

/** The one yes before Tokens are taken for subtitle time. */
export default function LiveCaptionsPay({ streamId, price, onClose, onPaid }: {
  streamId: string;
  price: { tokens: number; minutes: number };
  onClose: () => void;
  onPaid: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const tokenPay = useTokenCheckout(price.tokens, true, 'markets');

  const pay = useMutation({
    mutationFn: () => payLiveCaptions({ streamId, tokens: price.tokens, key: (openKey ??= newAppTokenKey()) }),
    onSuccess: () => {
      openKey = null;
      onPaid();
    },
    onError: (error: Error) => {
      // A new price or a full house shows on the sheet and the button.
      askLiveCaptions(streamId);
      const code = (error as { errorCode?: string }).errorCode;
      toast.error(tokenPayError(error) ?? t(code === 'BUSY' ? 'liveCaptions.busy' : 'liveCaptions.payFailed'), { duration: 8000 });
    },
    onSettled: () => { void queryClient.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] }); },
  });

  // The tokens page takes cards, bank and crypto.
  const buyTokens = () => {
    onClose();
    navigate('/app/buy');
  };

  return (
    <Drawer open onOpenChange={(open) => { if (!open && !pay.isPending) onClose(); }}>
      <DrawerContent column glass className="px-4 pb-8" data-live-captions-pay onClick={(e) => e.stopPropagation()}>
        <DrawerHeader className="px-0">
          <DrawerTitle className="text-white">{t('liveCaptions.title', { minutes: price.minutes })}</DrawerTitle>
        </DrawerHeader>
        <div className="space-y-3">
          <TokenPayRows label={t('buyCoins.youPay')} cost={tokenPay.short ? price.tokens : undefined} balance={tokenPay.balance} note={tokenPay.short ? t('appTokens.errorInsufficient') : t('liveCaptions.note')} />
          <Button className="w-full" loading={pay.isPending} disabled={pay.isPending} onClick={() => (tokenPay.short ? buyTokens() : pay.mutate())}>
            {tokenPay.short ? t('badgeShowcase.buyTokens') : t('agents.fee.payTokens', { amount: price.tokens.toLocaleString() })}
          </Button>
          {!tokenPay.short && (
            <Button variant="ghost" className="w-full text-zinc-300 hover:text-white" disabled={pay.isPending} onClick={buyTokens}>
              {t('agents.fee.otherCurrencies')}
            </Button>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
