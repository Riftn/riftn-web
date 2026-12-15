import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { TokenAmount } from '@/components/app/DhbAmount';
import { NearIntentBuy } from '@/components/app/NearIntentBuy';
import { useAppTokensConfig } from '@/hooks/use-app-tokens';
import { formatCount } from '@/lib/format-count';

/**
 * Buying Riftn Tokens with crypto on the web. Any coin the crypto checkout
 * accepts; a settled payment is added to the Token balance (1,000 Tokens per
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
  const [picked, setPicked] = useState<number>(CRYPTO_TOKEN_PACKS[1]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2" role="group" aria-label={t('bankTopup.title')}>
        {CRYPTO_TOKEN_PACKS.map((tokens, i) => (
          <button
            key={tokens}
            type="button"
            aria-pressed={picked === tokens}
            onClick={() => setPicked(tokens)}
            className={`relative min-h-[64px] rounded-xl border px-3 py-2.5 text-left transition-colors ${
              picked === tokens ? 'border-white/60 bg-white/10' : 'border-white/10 bg-white/5 hover:bg-white/10'
            }`}
          >
            <span className="block text-sm font-semibold text-white">
              <TokenAmount amount={formatCount(tokens)} coinClassName="h-4 w-4" />
            </span>
            <span className="block text-xs text-zinc-400">{usd(tokens)}</span>
            {i === CRYPTO_TOKEN_PACKS.length - 1 && (
              <span className="sr-only">{t('bankTopup.bestValue')}</span>
            )}
          </button>
        ))}
      </div>
      <NearIntentBuy tokensToReceive={picked} active={active} deliverAs="app_tokens" onDelivered={onDelivered} />
      <p className="text-xs text-zinc-500 text-center">{t('bankTopup.closedLoop')}</p>
    </div>
  );
}

export function CryptoTokenBuyDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-wallet-page className="bg-zinc-950 border-zinc-800 max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-white">{t('cryptoTopup.title')}</DialogTitle>
        </DialogHeader>
        {open && <CryptoTokenBuy active={open} />}
      </DialogContent>
    </Dialog>
  );
}
