/**
 * Pay for ads: from the app balance, or by card.
 *
 * A card buys Tokens and those pay the ads balance, so both ways end in the
 * same place. The card shop sends the buyer back here with a receipt, and the
 * payment carries on by itself once the Tokens have landed.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { TokenAmount } from '@/components/app/DhbAmount';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { TokensSoonNote } from '@/components/app/stores/TokenCheckout';
import { usePackCheckout } from '@/components/app/wallet/usePackCheckout';
import { APP_TOKENS_QUERY_KEY, useAppTokens } from '@/hooks/use-app-tokens';
import { topUpAdsWithAppTokens } from '@/lib/api/dehub/app-tokens';
import { MIN_PAY_USD, TOKENS_PER_USD } from '@/lib/ads/manager';
import { useAdPayWith } from '@/lib/ads/pay-with';
import type { AdTopUpPanelProps } from './AdTopUpPanel';
import { AdSegment } from './AdSegment';
import './ads-manager.css';

const AMOUNTS = [5, 10, 25, 50, 100];
const whole = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 0 });

export function AdPayPanel({ suggestedUsd, onCredited, onCancel, cancelLabel, onBusyChange, adsTopup }: AdTopUpPanelProps & { adsTopup: boolean }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [payWith, setPayWith] = useAdPayWith();
  const least = Math.max(MIN_PAY_USD, Math.ceil(suggestedUsd ?? 25));
  const options = suggestedUsd ? [...new Set([least, ...AMOUNTS.filter((amount) => amount > least)])] : AMOUNTS;
  const [usd, setUsd] = useState(least);
  // A card buys a fixed pack, so only whole packs that cover the amount are offered.
  const packs = AMOUNTS.filter((amount) => amount >= (suggestedUsd ? least : 0));
  const cardUsd = packs.find((amount) => amount >= usd) ?? AMOUNTS[AMOUNTS.length - 1];
  const card = usePackCheckout(cardUsd * TOKENS_PER_USD, 'ads');
  const { data: balance } = useAppTokens();
  const have = balance ? Number(balance.balance) : null;
  const need = usd * TOKENS_PER_USD;
  const short = have === null ? 0 : Math.max(0, Math.ceil(need - have));
  // One key per amount, so a retry after a lost answer never pays twice.
  const key = useRef<{ usd: number; key: string } | null>(null);

  const pay = useMutation({
    mutationFn: (input: { usd: number; key: string }) => topUpAdsWithAppTokens(input),
    onSuccess: (done) => {
      key.current = null;
      void queryClient.invalidateQueries({ queryKey: ['ads'] });
      void queryClient.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] });
      if (done.state === 'pending') toast(t('ads.payPending', 'Your payment is being added. This takes a minute.'));
      else toast.success(t('ads.payAdded', { defaultValue: '{{amount}} added to your ads', amount: `$${done.usd}` }));
      onCredited?.(done.usd);
    },
    onError: (error: Error & { errorCode?: string }) => {
      // A firm answer frees the key. No answer keeps it for the next try.
      if (error.errorCode) key.current = null;
      toast.error(error.message || t('ads.topUpFailed'));
    },
  });
  const { mutate, isPending } = pay;
  const payTokens = () => {
    if (key.current?.usd !== usd) key.current = { usd, key: crypto.randomUUID() };
    mutate({ usd, key: key.current.key });
  };

  const busy = isPending || card.busy;
  useEffect(() => { onBusyChange?.(busy); }, [busy, onBusyChange]);

  // Back from the card shop with the Tokens in: finish what was started. The
  // receipt is the key, so a reload can't pay again.
  const { receipt, status, dismiss } = card;
  const landed = status.data?.state === 'credited' ? status.data.tokens : 0;
  const finish = useCallback(() => {
    mutate({ usd: landed / TOKENS_PER_USD, key: `card-${receipt}` }, { onSuccess: dismiss });
  }, [mutate, landed, receipt, dismiss]);
  const finished = useRef('');
  useEffect(() => {
    if (!landed || !adsTopup || finished.current === receipt) return;
    finished.current = receipt;
    finish();
  }, [landed, adsTopup, receipt, finish]);

  if (!adsTopup) {
    return (
      <div className="ads-form text-white">
        <TokensSoonNote className="border-white/15" />
        {onCancel && <KitButton variant="quiet" onClick={onCancel}>{cancelLabel ?? t('ads.close')}</KitButton>}
      </div>
    );
  }

  if (receipt) {
    const waiting = !landed && status.data?.state !== 'cancelled';
    return (
      <div className="ads-form text-white" role="status">
        <p className="ads-strong">
          {landed ? t('ads.cardLanded', { defaultValue: 'Card paid. Adding {{amount}} to your ads...', amount: `$${landed / TOKENS_PER_USD}` })
            : waiting ? t('packPay.pending') : t('packPay.cancelled')}
        </p>
        {landed ? <KitButton disabled={isPending} onClick={finish}>{t('ads.retry')}</KitButton>
          : waiting && <KitButton disabled={status.isFetching} onClick={() => void status.refetch()}>{t('packPay.check')}</KitButton>}
        <KitButton variant="quiet" disabled={isPending} onClick={dismiss}>{t('ads.back')}</KitButton>
      </div>
    );
  }

  const cardMethod = card.options?.card;
  return (
    <div className="ads-form text-white">
      <AdSegment value={payWith} onChange={setPayWith} disabled={busy} label={t('ads.payWith', 'Pay with')} options={[
        { id: 'tokens', label: t('ads.payTokens', 'Pay in Tokens') },
        { id: 'usd', label: t('ads.payUsd', 'Pay in $') },
      ]} />
      <div className="ads-chips" role="group" aria-label={t('ads.addToBalance', 'Add to your ads')}>
        {(payWith === 'tokens' ? options : packs.length ? packs : [cardUsd]).map((amount) => (
          <button key={amount} type="button" aria-pressed={(payWith === 'tokens' ? usd : cardUsd) === amount} disabled={busy} onClick={() => setUsd(amount)}>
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
          <KitButton disabled={busy || have === null || short > 0} onClick={payTokens}>
            {isPending ? t('ads.paying', 'Paying...') : t('ads.payAmountTokens', { defaultValue: 'Pay {{amount}} Tokens', amount: whole(need) })}
          </KitButton>
          {short > 0 && <KitButton variant="quiet" onClick={() => setPayWith('usd')}>{t('ads.payCardInstead', 'Pay by card instead')}</KitButton>}
        </>
      ) : (
        <>
          <p className="ads-muted">
            {cardMethod || card.loading ? t('ads.cardNote', 'Your card buys Tokens, and they pay for your ads.')
              : t('ads.cardOff', 'Card payments are off right now. Pay in Tokens instead.')}
            {usd > cardUsd && ` ${t('ads.cardMost', { defaultValue: 'A card adds up to {{amount}} at a time.', amount: `$${cardUsd}` })}`}
          </p>
          <KitButton disabled={busy || !cardMethod} onClick={() => cardMethod && void card.start(cardMethod, 'USD')}>
            {t('ads.payCard', { defaultValue: 'Pay {{amount}} by card', amount: `$${cardUsd}` })}
          </KitButton>
          {card.error && <p role="alert" className="ads-muted">{t('packPay.failed')}</p>}
        </>
      )}
      {onCancel && <KitButton variant="quiet" disabled={busy} onClick={onCancel}>{cancelLabel ?? t('ads.cancel')}</KitButton>}
    </div>
  );
}
