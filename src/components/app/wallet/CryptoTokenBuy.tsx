import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NearIntentBuy } from '@/components/app/NearIntentBuy';
import { BuySheet } from './BuySheet';
import { BuyTokensDial } from './BuyTokensDial';
import { useAppTokens } from '@/hooks/use-app-tokens';
import { CRYPTO_TOKEN_PACKS, packUsd, useCryptoTopupEnabled, useCryptoTopupState } from './cryptoTopup';

/**
 * Buying Riftn Tokens on the web, with a payment app or any coin the crypto
 * checkout accepts. A settled payment is added to the Token balance (1,000 Tokens per
 * US$1) and nothing is sent on chain. Never inside the apps, which sell
 * Tokens through the App Store and Google Play only.
 */

export { useCryptoTopupEnabled, useCryptoTopupState };

export function CryptoTokenBuy({ onDelivered, active = true }: { onDelivered?: () => void; active?: boolean }) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<number>(CRYPTO_TOKEN_PACKS[2]);
  const { data } = useAppTokens(active);
  return (
    <NearIntentBuy tokensToReceive={picked} active={active} deliverAs="app_tokens" onDelivered={onDelivered}
      renderPacks={pay => (
        <BuyTokensDial packs={CRYPTO_TOKEN_PACKS} value={picked} onChange={setPicked}
          owned={data && Number(data.balance) + Number(data.staked || 0)} balance={data && Number(data.balance)}
          price={packUsd(picked)} onPayWith={pay.choose} onBuy={pay.buy}
          payLabel={pay.method ?? t('tokenPacks.payWays', { defaultValue: 'PayPal, Revolut, crypto' })} />
      )}
    />
  );
}

export function CryptoTokenBuyDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { t } = useTranslation();
  return (
    <BuySheet open={open} onOpenChange={onOpenChange} title={t('tokenPacks.title', { defaultValue: 'Buy tokens' })}
      className="gap-1 max-h-[90vh] overflow-y-auto p-5 [&_h2]:text-xl [&_h2]:font-bold">
      {open && <CryptoTokenBuy active={open} />}
    </BuySheet>
  );
}
