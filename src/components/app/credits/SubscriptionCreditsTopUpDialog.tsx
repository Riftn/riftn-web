import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { useTokenCheckout } from '@/hooks/use-token-checkout';
import { APP_TOKENS_QUERY_KEY } from '@/hooks/use-app-tokens';
import { toastTokensShort, topUpStudio } from '@/lib/riftn-pay';
import { TokenPayRows } from '@/components/app/token-entry/TokenPayRows';
import dehubCoin from '@/assets/dehub-coin.png';

// Reads wallet balances (wallet stack), so it loads only when asked for.
const PayWithCoinSheet = lazy(() => import('@/components/app/credits/PayWithCoinSheet'));

const PRESETS = [5, 10, 25, 50];
const MIN_USD = 1;
/** The server moves at most 100,000 Tokens at a time. */
const MAX_USD = 100;
const TOKENS_PER_USD = 1000;

const usdFormat = (value: number) => value.toLocaleString(undefined, { style: 'currency', currency: 'USD' });

/** Add to the Studio balance: from Tokens, or with any other coin. Loaded only when opened. */
export default function SubscriptionCreditsTopUpDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { walletAddress } = useAuth();
  const [preset, setPreset] = useState<number | null>(10);
  const [custom, setCustom] = useSurfaceDraft("components/app/credits/SubscriptionCreditsTopUpDialog.tsx:custom", '');
  const [coinOpen, setCoinOpen] = useState(false);

  const usd = preset ?? Number(custom);
  const validUsd = Number.isFinite(usd) && usd >= MIN_USD && usd <= MAX_USD;
  // Whole tokens, rounded up, so the balance always gets the dollars chosen.
  const tokens = validUsd ? Math.ceil(Math.round(usd * TOKENS_PER_USD * 1e6) / 1e6) : 0;
  const checkout = useTokenCheckout(tokens, open);

  const added = () => {
    void queryClient.invalidateQueries({ queryKey: ['subscription-credits'] });
    void queryClient.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] });
    toast.success(t('credits.topUpDone', { amount: usdFormat(usd) }));
    onOpenChange(false);
  };

  const topUp = useMutation({
    mutationFn: () => topUpStudio(walletAddress!, tokens),
    onSuccess: added,
    onError: (error: Error) => {
      if (!toastTokensShort(error)) toast.error(error.message || t('credits.topUpFailed'));
    },
  });
  const busy = topUp.isPending;

  // The tokens page takes cards, bank and crypto.
  const buyTokens = () => {
    onOpenChange(false);
    navigate('/app/buy');
  };

  return (
    <>
      <Dialog open={open && !coinOpen} onOpenChange={(next) => !busy && onOpenChange(next)}>
        <DialogContent className="bg-black/70 backdrop-blur-[24px] border border-white/10 sm:max-w-sm" data-studio-topup>
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2">
              <img src={dehubCoin} alt="" className="w-5 h-5" />
              {t('credits.topUpTitle')}
            </DialogTitle>
          </DialogHeader>

          <div className="grid grid-cols-4 gap-2">
            {PRESETS.map((value) => (
              <button
                key={value}
                type="button"
                disabled={busy}
                aria-pressed={preset === value}
                onClick={() => {
                  setPreset(value);
                  setCustom.complete(custom, '');
                }}
                data-kit-chip
                data-active={preset === value ? 'true' : undefined}
                className="h-10 justify-center text-[14px] font-semibold"
              >
                ${value}
              </button>
            ))}
          </div>
          <Input
            inputMode="decimal"
            disabled={busy}
            placeholder={t('credits.topUpCustom')}
            value={custom}
            onChange={(e) => {
              setCustom(e.target.value.replace(/[^0-9.]/g, ''));
              setPreset(null);
            }}
            className="bg-white/5 border-white/10 text-white rounded-xl"
          />

          <TokenPayRows
            label={t('subscriptions.youPayNow')}
            cost={tokens}
            balance={checkout.balance}
            note={checkout.short ? t('appTokens.errorInsufficient') : t('credits.subscriptionTokensOnly')}
          />

          <Button
            onClick={() => (checkout.short ? buyTokens() : topUp.mutate())}
            loading={busy}
            disabled={!validUsd || busy || !walletAddress}
            className="w-full"
          >
            {!validUsd
              ? t('credits.topUpRange', { min: usdFormat(MIN_USD), max: usdFormat(MAX_USD) })
              : checkout.short
                ? t('badgeShowcase.buyTokens')
                : t('credits.topUpConfirm', { amount: usdFormat(usd) })}
          </Button>
          <Button
            variant="ghost"
            className="w-full text-zinc-300 hover:text-white"
            disabled={!validUsd || busy || !walletAddress}
            onClick={() => setCoinOpen(true)}
          >
            {t('agents.fee.otherCurrencies')}
          </Button>
        </DialogContent>
      </Dialog>

      {coinOpen && (
        <Suspense fallback={null}>
          <PayWithCoinSheet
            open={open && coinOpen}
            onOpenChange={(next) => { if (!next) setCoinOpen(false); }}
            costDhb={tokens}
            walletDhb={checkout.balance ?? 0}
            topUp
            onFunded={added}
            title={t('agents.fee.otherCurrencies')}
            subtitle={t('credits.topUpConfirm', { amount: usdFormat(usd) })}
            actionLabel={() => t('credits.topUpConfirm', { amount: usdFormat(usd) })}
          />
        </Suspense>
      )}
    </>
  );
}
