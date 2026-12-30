/**
 * Pay for ads: from the app balance, or in dollars with every way the Buy
 * Tokens page takes, for the exact amount.
 *
 * Dollars buy Tokens and those pay the ads balance, so both ways end in the
 * same place. A payment app sends the buyer back here with a receipt and a
 * crypto payment lands while this is open. Either way the ad is paid by itself
 * once the Tokens are in.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { TokenAmount } from '@/components/app/DhbAmount';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { TokensSoonNote } from '@/components/app/stores/TokenCheckout';
import { useCryptoTopupEnabled } from '@/components/app/wallet/CryptoTokenBuy';
import { PeerEstimate } from '@/components/app/wallet/PeerEstimate';
import { usePackCheckout } from '@/components/app/wallet/usePackCheckout';
import { NearIntentBuy } from '@/components/app/NearIntentBuy';
import { APP_TOKENS_QUERY_KEY, useAppTokens } from '@/hooks/use-app-tokens';
import { topUpAdsWithAppTokens } from '@/lib/api/dehub/app-tokens';
import { MIN_PAY_USD, TOKENS_PER_USD } from '@/lib/ads/manager';
import { useAdPayWith } from '@/lib/ads/pay-with';
import { useAuth } from '@/contexts/AuthContext';
import { adCheckout, rememberPendingAd } from '@/lib/ads/pending-ad';
import { adTransfer, forgetTransfer, paidForAds, type AdTransfer } from '@/lib/ads/payment';
import type { AdTopUpPanelProps } from './AdTopUpPanel';
import { AdSegment } from './AdSegment';
import './ads-manager.css';

const AMOUNTS = [5, 10, 25, 50, 100];
const whole = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 0 });

export function AdPayPanel({ suggestedUsd, onCredited, onCancel, cancelLabel, onBusyChange, adsTopup }: AdTopUpPanelProps & { adsTopup: boolean }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { walletAddress } = useAuth();
  const wallet = walletAddress?.toLowerCase();
  const currentWallet = useRef(wallet);
  currentWallet.current = wallet;
  const [payWith, setPayWith] = useAdPayWith();
  const card = usePackCheckout(MIN_PAY_USD * TOKENS_PER_USD, 'ads');
  const least = Math.max(MIN_PAY_USD, Math.ceil(suggestedUsd ?? 25));
  const options = suggestedUsd ? [...new Set([least, ...AMOUNTS.filter((amount) => amount > least)])] : AMOUNTS;
  const [usd, setUsd] = useState(least);
  const cryptoReady = useCryptoTopupEnabled();
  const { data: balance } = useAppTokens();
  const have = balance ? Number(balance.balance) : null;
  const need = usd * TOKENS_PER_USD;
  const short = have === null ? 0 : Math.max(0, Math.ceil(need - have));
  const sending = useRef(false);
  const { receipt, status, dismiss } = card;
  useEffect(() => {
    if (!suggestedUsd && !receipt) rememberPendingAd(null);
  }, [suggestedUsd, receipt]);

  const pay = useMutation({
    mutationFn: ({ usd, key }: AdTransfer) => topUpAdsWithAppTokens({ usd, key }),
    onSuccess: (done, input) => {
      void queryClient.invalidateQueries({ queryKey: ['ads'] });
      void queryClient.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] });
      if (input.wallet !== currentWallet.current) return;
      if (!paidForAds(input, done)) {
        if (done.state === 'pending') toast(t('ads.payPending', 'Your payment is being added. This takes a minute.'));
        else toast.error(t('ads.topUpFailed'));
        return;
      }
      forgetTransfer(input);
      if (receipt && input.key === `card-${receipt}`) dismiss();
      toast.success(t('ads.payAdded', { defaultValue: '{{amount}} added to your ads', amount: `$${done.usd}` }));
      onCredited?.(done.usd);
    },
    onError: (error: Error & { errorCode?: string }, input) => {
      if (error.errorCode === 'REFUSED' || error.errorCode === 'INSUFFICIENT') forgetTransfer(input);
      toast.error(error.message || t('ads.topUpFailed'));
    },
    onSettled: () => { sending.current = false; },
  });
  const { mutate, isPending } = pay;
  const payTokens = () => {
    if (!wallet || sending.current) return;
    sending.current = true;
    mutate(adTransfer(wallet, usd, () => crypto.randomUUID()));
  };

  const busy = isPending;
  useEffect(() => { onBusyChange?.(busy); }, [busy, onBusyChange]);

  // Back from the card shop with the Tokens in: finish what was started. The
  // receipt is the key, so a reload can't pay again.
  const landed = status.data?.state === 'credited' && status.data.tokens === adCheckout(receipt, wallet)?.tokens
    ? status.data.tokens : 0;
  const finish = useCallback(() => {
    if (!wallet || !landed || sending.current || adCheckout(receipt, wallet)?.tokens !== landed) return;
    sending.current = true;
    mutate({ wallet, usd: landed / TOKENS_PER_USD, key: `card-${receipt}` });
  }, [mutate, landed, receipt, wallet]);
  const finished = useRef('');
  useEffect(() => {
    if (!landed || !adsTopup || finished.current === receipt) return;
    finished.current = receipt;
    finish();
  }, [landed, adsTopup, receipt, finish]);

  // A coin payment opened here pays for the ads when it lands. One opened on
  // the Buy page only ever tops up the balance.
  const coin = useRef<{ id: string; usd: number; wallet?: string } | null>(null);
  const coinLanded = (id: string) => {
    if (!wallet || sending.current || coin.current?.id !== id || coin.current.wallet !== wallet || coin.current.usd !== usd) return;
    const key = `coin-${id}`.replace(/[^\w-]/g, '').slice(0, 80);
    coin.current = null;
    sending.current = true;
    mutate(adTransfer(wallet, usd, () => key), { onError: () => setPayWith('tokens') });
  };

  if (!adsTopup) {
    return (
      <div className="ads-form text-white">
        <TokensSoonNote />
        {onCancel && <KitButton variant="quiet" onClick={onCancel}>{cancelLabel ?? t('ads.close')}</KitButton>}
      </div>
    );
  }

  if (receipt) {
    const waiting = !landed && status.data?.state !== 'cancelled';
    return (
      <div className="ads-form text-white" role="status">
        <p className="ads-strong">
          {landed ? t('ads.paidLanded', { defaultValue: 'Paid. Adding {{amount}} to your ads…', amount: `$${landed / TOKENS_PER_USD}` })
            : waiting ? t('packPay.pending') : t('packPay.cancelled')}
        </p>
        {landed ? <KitButton disabled={isPending} onClick={finish}>{t('ads.retry')}</KitButton>
          : waiting && <KitButton disabled={status.isFetching} onClick={() => void status.refetch()}>{t('packPay.check')}</KitButton>}
        <KitButton variant="quiet" disabled={isPending} onClick={dismiss}>{t('ads.back')}</KitButton>
      </div>
    );
  }

  return (
    <div className="ads-form text-white">
      <AdSegment value={payWith} onChange={setPayWith} disabled={busy} label={t('ads.payWith', 'Pay with')} options={[
        { id: 'tokens', label: t('ads.payTokens', 'Pay in tokens') },
        { id: 'usd', label: t('ads.payUsd', 'Pay in $') },
      ]} />
      <div className="ads-chips ads-amounts" role="group" aria-label={t('ads.addToBalance', 'Add to your ads')}>
        {options.map((amount) => (
          <button key={amount} type="button" aria-pressed={usd === amount} disabled={busy} onClick={() => setUsd(amount)}>
            {payWith === 'tokens' ? whole(amount * TOKENS_PER_USD) : `$${amount}`}
          </button>
        ))}
      </div>
      {payWith === 'tokens' ? (
        <>
          <div className="ads-line">
            <span>{t('stores.yourBalance', 'Your balance')}</span>
            {have === null ? <span>...</span> : <TokenAmount amount={whole(have)} coinClassName="size-3.5" />}
          </div>
          {short > 0 && <p className="ads-muted">{t('stores.needMoreTokens', { defaultValue: 'You need {{amount}} more tokens', amount: whole(short) })}</p>}
          {short > 0 ? <KitButton disabled={busy} onClick={() => setPayWith('usd')}>{t('ads.payAnotherWay', 'Pay another way')}</KitButton> : (
            <KitButton disabled={busy || have === null} onClick={payTokens}>
              {isPending ? t('ads.paying', 'Paying…') : t('ads.payAmountTokens', { defaultValue: 'Pay {{amount}} tokens', amount: whole(need) })}
            </KitButton>
          )}
        </>
      ) : (
        <>
          <p className="ads-muted">{t('ads.payNote', 'This buys tokens, and they pay for your ads by themselves.')}</p>
          {cryptoReady
            ? <NearIntentBuy key={usd} fixedAmount active from="ads" deliverAs="app_tokens" tokensToReceive={need}
              onStarted={(id) => { coin.current = { id, usd, wallet }; }} onDelivered={coinLanded} />
            : <PeerEstimate key={usd} usd={usd} from="ads" />}
        </>
      )}
      {onCancel && <KitButton variant="quiet" disabled={busy} onClick={onCancel}>{cancelLabel ?? t('ads.cancel')}</KitButton>}
    </div>
  );
}
