import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { TokenPayRows } from '@/components/app/token-entry/TokenPayRows';
import { useAuth } from '@/contexts/AuthContext';
import { APP_TOKENS_QUERY_KEY } from '@/hooks/use-app-tokens';
import { tokenPayError } from '@/hooks/use-subscriptions';
import { useTokenCheckout } from '@/hooks/use-token-checkout';
import type { TokenEntryKind } from '@/lib/api/dehub/app-tokens';
import { enterWithTokens } from '@/lib/token-entry';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: TokenEntryKind;
  id: string;
  name: string;
  price: number;
  /** Paid and confirmed: let them in. */
  onPaid: () => void;
}

/** The one yes before Tokens leave the balance for a group, channel or event. */
export function TokenEntryDrawer({ open, onOpenChange, kind, id, name, price, onPaid }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { walletAddress, openLoginModal } = useAuth();
  const tokenPay = useTokenCheckout(price, open, 'markets');

  const pay = useMutation({
    mutationFn: () => enterWithTokens({ kind, id, price, walletAddress: walletAddress! }),
    onSuccess: () => {
      toast.success(t('tokenEntry.done'));
      onOpenChange(false);
      onPaid();
    },
    onError: (err: Error) => toast.error(tokenPayError(err) ?? err.message, { duration: 8000 }),
    onSettled: () => { void queryClient.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] }); },
  });

  // The tokens page takes cards, bank and crypto.
  const buyTokens = () => {
    onOpenChange(false);
    navigate('/app/buy');
  };

  return (
    <Drawer open={open} onOpenChange={o => { if (!pay.isPending) onOpenChange(o); }}>
      <DrawerContent column glass className="px-4 pb-8" data-token-entry>
        <DrawerHeader className="px-0">
          <DrawerTitle className="text-white break-words">{t('tokenEntry.title', { name })}</DrawerTitle>
        </DrawerHeader>
        <div className="space-y-3">
          <TokenPayRows
            label={t('tokenEntry.fee')}
            cost={price}
            balance={tokenPay.balance}
            note={tokenPay.short ? t('appTokens.errorInsufficient') : t('tokenEntry.note')}
          />
          <Button
            className="w-full"
            loading={pay.isPending}
            disabled={pay.isPending}
            onClick={() => (!walletAddress ? openLoginModal() : tokenPay.short ? buyTokens() : pay.mutate())}
          >
            {tokenPay.short ? t('badgeShowcase.buyTokens') : t('tokenEntry.pay')}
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
