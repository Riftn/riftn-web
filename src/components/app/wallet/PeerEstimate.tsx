import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { clearCreateReturn, createReturn } from '@/lib/create-return';
import { useTranslation } from 'react-i18next';
import { BuyIcon, BuyShortcuts, useBuyMethodName } from './BuyShortcuts';
import { lastBuyMethod, rememberBuyMethod, type BuyMethod } from './buyMethods';
import { PackCurrency } from './PackCurrency';
import { PeerCheckout } from './PeerCheckout';
import { platforms } from './peerIdentityApi';
import { formatPay, type PackPrice } from './packRates';
import { usePackRates } from './usePackRates';
import { usePackCheckout } from './usePackCheckout';
import { currencies } from './usePeerEstimate';
import './pack-payment.css';

function localCurrency() {
  try {
    const region = new Intl.Locale(navigator.language).region;
    if (region && 'AT BE CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK'.split(' ').includes(region)) return 'EUR';
    return currencies.find(code => code.startsWith(region ?? 'US')) ?? 'USD';
  } catch { return 'USD'; }
}

/** What the pack picker needs to hand over to payment. */
export type PackPay = {
  /** The method used last time, already worded, or null on a first purchase. */
  method: string | null;
  /** Open the list of ways to pay. */
  choose: () => void;
  /** Go to payment: the last method, or the list when there is none. */
  buy: () => void;
};

type Props = {
  onCrypto?: () => void;
  usd?: number;
  children?: ReactNode;
  /** The pack picker, shown first. Payment then takes its place. */
  packs?: (pay: PackPay) => ReactNode;
  /** Open on the list of ways to pay, for a buyer coming back from one. */
  startOnMethods?: boolean;
  /** Called when the buyer is back on the pack picker. */
  onPacks?: () => void;
  /** Where payment brings the buyer back to. Ads also pay amounts that are not packs. */
  from?: 'buy' | 'ads';
};

export function PeerEstimate({ onCrypto, usd, children, packs, startOnMethods = false, onPacks, from }: Props) {
  const { t, i18n } = useTranslation();
  const tokens = Math.round((usd ?? 5) * 1000);
  const rates = usePackRates(localCurrency(), tokens);
  const checkout = usePackCheckout(tokens, from);
  const [choosing, setChoosing] = useState(startOnMethods);
  const navigate = useNavigate();
  const [creating] = useState(createReturn);
  const name = useBuyMethodName();
  const last = lastBuyMethod();
  function pick(method: BuyMethod) {
    rememberBuyMethod(method);
    setChoosing(true);
    if (method === 'crypto') onCrypto?.();
    else rates.open(method);
  }
  const { state, chosen, currency, other, showOther } = rates;
  const { options, fits, busy, start, status, payUrl } = checkout;
  // While it watches a payment in another tab it asks every few seconds; that is not "loading".
  const checking = checkout.watching ? status.isPending : status.isFetching;
  const card = usd && fits ? options?.card : null;
  const selected = chosen?.pay && state === 'ready' ? chosen : undefined;
  const supported = selected && fits && options?.methods.includes(selected.platform);
  const price = (amount: number) => formatPay(amount, currency, i18n.language);
  const cardButton = card ? <button className="pack-card" type="button" disabled={busy} onClick={() => void start(card, 'USD')}>
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="2" y="4" width="20" height="16" rx="3" /><path d="M2 9h20M6 15h4" />
    </svg>
    <span className="min-w-0 flex-1 text-start">
      {card === 'card' ? t('packPay.card') : t('packPay.walletCard')}
      <small className="pack-note font-normal">{t('wallet.cardEligibility', {
        provider: card === 'card' ? 'Stripe' : 'Peer Wallet',
        defaultValue: 'Check whether {{provider}} accepts your debit or credit card.',
      })}</small>
    </span>
    <bdi className="ms-auto tabular-nums">${usd?.toFixed(2)}</bdi>
  </button> : null;
  const method = ({ platform, pay, proof, deposit }: PackPrice) => {
    const picked = platform === selected?.platform;
    return <button key={platform} type="button" className="pack-method" aria-pressed={picked} disabled={!pay || busy}
      onClick={() => rates.select(platform)}>
      <span className="block size-10 shrink-0"><BuyIcon method={platform} /></span>
      <span className="min-w-0 flex-1">
        <strong>{platforms[platform]}</strong>
        <small>{!pay ? t('packPay.noOffer') : deposit ? t('packPay.deposit') : proof ? t('packPay.proof') : t('packPay.auto')}</small>
      </span>
      {!!pay && <><bdi className="font-semibold tabular-nums">{price(pay)}</bdi><span className="pack-dot" aria-hidden /></>}
    </button>;
  };
  return <div data-peer-buy className="pack-payment">
    {checkout.receipt ? <div role="status" className="space-y-3">
      <strong>{checking ? t('peerBuy.loading') : status.isError ? t('packPay.failed') :
        status.data?.state === 'credited' ? t('packPay.added', { amount: status.data.tokens.toLocaleString() }) :
        status.data?.state === 'cancelled' ? t('packPay.cancelled') : t('packPay.pending')}</strong>
      {!!payUrl && status.data?.state !== 'credited' && status.data?.state !== 'cancelled' &&
        <a className="pack-submit block text-center" href={payUrl} target="_blank" rel="noopener noreferrer">{t('packPay.openPage')}</a>}
      {status.data?.state !== 'credited' && status.data?.state !== 'cancelled' &&
        <button className="pack-submit" type="button" disabled={checking} onClick={() => void status.refetch()}>{t('packPay.check')}</button>}
      {creating && status.data?.state === 'credited' && <button className="pack-submit" type="button"
        onClick={() => { clearCreateReturn(); navigate(creating, { replace: true }); }}>{t('topUp.back', { defaultValue: 'Go back and create' })}</button>}
      <button type="button" className="block min-h-11" onClick={checkout.dismiss}>{t('peerBuy.back')}</button>
    </div> : packs && !choosing && !rates.active ? packs({
      method: last && name(last),
      choose: () => setChoosing(true),
      buy: () => last ? pick(last) : setChoosing(true),
    }) : !rates.active ? <>
      <BuyShortcuts onCrypto={onCrypto && (() => pick('crypto'))} onPeer={pick}
        onBack={packs && (() => { setChoosing(false); onPacks?.(); })} />
      {cardButton}{children}
    </> : <fieldset disabled={busy} className="min-w-0 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={rates.close} className="flex min-h-11 items-center gap-2 text-sm font-semibold">
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" className="rtl:rotate-180" aria-hidden><path d="M18 10H2m7-7-7 7 7 7" /></svg>
          {t('tokenPacks.payWith')}
        </button>
        <strong className="text-sm">{t('packPay.pack', { amount: tokens.toLocaleString() })}</strong>
      </div>
      <PackCurrency rates={rates} />
      {rates.search === null && <>
        <div className="pack-total" aria-live="polite">
          <div>
            <span>{t('packPay.estimate')}</span>
            {selected?.pay ? <bdi>{price(selected.pay)}</bdi> : <strong>
              {state === 'loading' ? t('peerBuy.loading') : state === 'expired' ? t('peerBuy.expired') :
                state === 'error' ? t('peerBuy.error') : state === 'empty' ? t('packPay.empty') : t('packPay.pick')}
            </strong>}
          </div>
          <button type="button" onClick={rates.refresh} disabled={state === 'loading'} aria-label={t('packPay.refresh')} title={t('packPay.refresh')}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M20 5v6h-6M20 11a8 8 0 1 0-1.7 6" />
            </svg>
          </button>
        </div>
        {state === 'loading' ? <div className="pack-skeleton" aria-hidden><i /><i /></div> :
          (state === 'ready' || state === 'empty') && <>
            <div className="pack-prices">{rates.visible.map(method)}</div>
            {!!other.length && <button type="button" aria-expanded={showOther} onClick={() => rates.setShowOther(!showOther)}
              className="flex min-h-11 w-full items-center justify-between gap-2 text-start text-sm">
              {t('packPay.other', { total: other.length })}<span className="text-xl" aria-hidden>{showOther ? '−' : '+'}</span>
            </button>}
            {showOther && <div className="pack-prices">{other.map(method)}</div>}
          </>}
        {supported ? <>
          <p className="pack-note">{t('packPay.review')}</p>
          <button type="button" className="pack-submit" disabled={busy} onClick={() => {
            if (!rates.expires || rates.expires <= Date.now()) rates.refresh();
            else void start(selected!.platform, currency);
          }}>{busy ? t('peerBuy.loading') : t('packPay.continue', { name: platforms[selected!.platform] })}</button>
        </> : !checkout.loading && state !== 'loading' && (!options?.methods.length || !!selected) && <>
          <p className="pack-note">{t('packPay.unavailable')}</p>
          {onCrypto && <button type="button" className="pack-card" onClick={onCrypto}>
            <span className="size-6"><BuyIcon method="crypto" /></span>{t('packPay.useCrypto')}
          </button>}
        </>}
        {cardButton}
      </>}
    </fieldset>}
    {checkout.error && <p role="alert" className="pack-note">{t('packPay.failed')}</p>}
    {/* Recovery for earlier wallet orders. A Token purchase never starts a wallet top-up. */}
    <PeerCheckout />
  </div>;
}
