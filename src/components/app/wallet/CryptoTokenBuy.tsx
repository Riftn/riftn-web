import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { NearIntentBuy } from '@/components/app/NearIntentBuy';
import { BuyTokensDial } from './BuyTokensDial';
import { useAppTokens, useAppTokensConfig } from '@/hooks/use-app-tokens';

/**
 * Buying Riftn Tokens on the web, with a payment app or any coin the crypto
 * checkout accepts. A settled payment is added to the Token balance (1,000 Tokens per
 * US$1) and nothing is sent on chain. Never inside the apps, which sell
 * Tokens through the App Store and Google Play only.
 */

export const CRYPTO_TOKEN_PACKS = [1_000, 5_000, 10_000, 25_000, 50_000, 100_000] as const;
const usd = (tokens: number) => `$${(tokens / 1000).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const inAppWebView = () => typeof window !== 'undefined' && 'ReactNativeWebView' in window;

/** Whether the server sells Tokens for crypto right now, and this is not the app. */
export function useCryptoTopupEnabled(enabled = true): boolean {
  return useAppTokensConfig(enabled).data?.cryptoTopup === true && !inAppWebView();
}

/** Like useCryptoTopupEnabled, but 'loading' until the server answers. */
export function useCryptoTopupState(enabled = true): 'loading' | 'on' | 'off' {
  const config = useAppTokensConfig(enabled);
  if (inAppWebView()) return 'off';
  if (config.data?.cryptoTopup === true) return 'on';
  return config.isPending ? 'loading' : 'off';
}

export function CryptoTokenBuy({ onDelivered, active = true }: { onDelivered?: () => void; active?: boolean }) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<number>(CRYPTO_TOKEN_PACKS[2]);
  const { data } = useAppTokens(active);
  return (
    <NearIntentBuy tokensToReceive={picked} active={active} deliverAs="app_tokens" onDelivered={onDelivered}
      renderPacks={pay => (
        <BuyTokensDial packs={CRYPTO_TOKEN_PACKS} value={picked} onChange={setPicked}
          owned={data && Number(data.balance) + Number(data.staked || 0)} balance={data && Number(data.balance)}
          price={usd(picked)} onPayWith={pay.choose} onBuy={pay.buy}
          payLabel={pay.method ?? t('tokenPacks.payWays', { defaultValue: 'PayPal, Revolut, crypto' })} />
      )}
    />
  );
}

export function CryptoTokenBuyDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-wallet-page className="gap-1 bg-zinc-950 border-zinc-800 max-w-md max-h-[90vh] overflow-y-auto p-5">
        <DialogHeader className="text-start">
          <DialogTitle className="text-xl font-bold text-white">{t('tokenPacks.title', { defaultValue: 'Buy tokens' })}</DialogTitle>
        </DialogHeader>
        {open && <CryptoTokenBuy active={open} />}
      </DialogContent>
    </Dialog>
  );
}
