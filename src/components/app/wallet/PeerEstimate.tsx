import { PeerCheckout } from './PeerCheckout';
import { PeerIdentity } from './PeerIdentity';
import { useTranslation } from 'react-i18next';
import { currencies, usePeerEstimate } from './usePeerEstimate';
import { platforms } from './peerIdentityApi';

function localCurrency() {
  try {
    const region = new Intl.Locale(navigator.language).region;
    if (region && 'AT BE CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK'.split(' ').includes(region)) return 'EUR';
    return currencies.find(code => code.startsWith(region ?? 'US')) ?? 'USD';
  } catch { return 'USD'; }
}

export function PeerEstimate() {
  const { t } = useTranslation();
  const { state, cents, method, select, amount, changeAmount, check, disabled, currency, changeCurrency, rows, expired, message } = usePeerEstimate(localCurrency());
  return (
    <details className="my-4 rounded-2xl border border-white/10 bg-white/5 p-4">
      <summary className="cursor-pointer font-medium">{t('peerBuy.title')}</summary>
      <p className="my-3 text-sm text-zinc-400">{t('peerBuy.note')}</p>
      <div className="my-3 flex items-center gap-2 rounded-xl bg-black/20 px-4 py-3">
        <input className="min-w-0 flex-1 bg-transparent text-xl tabular-nums" inputMode="decimal"
          aria-label={t('peerBuy.amount', { currency })} maxLength={10} value={amount} onChange={e => changeAmount(e.target.value)} />
        <select className="rounded-lg bg-zinc-900 p-2 text-white" value={currency}
          aria-label={t('peerBuy.currency')} onChange={e => changeCurrency(e.target.value)}>
          {currencies.map(code => <option key={code}>{code}</option>)}
        </select>
      </div>
      <button type="button" disabled={disabled} onClick={check}
        className="w-full rounded-xl bg-white py-3 font-semibold text-black disabled:opacity-50">
        {state === 'loading' ? t('peerBuy.loading') : t('peerBuy.check')}
      </button>
      <div role="status" className="mt-2 text-sm">{message && t(`peerBuy.${message}`)}</div>
      {rows.map(({ platform, offer }) => (
        <button key={platform} type="button" aria-pressed={platform === method} onClick={() => select(platform)}
          className="mt-2 w-full rounded-xl border border-white/10 p-3 text-left aria-pressed:border-current">
          <span className="flex flex-wrap justify-between gap-1">
            <strong>{platforms[platform]}</strong>
            <span className="tabular-nums">{offer && !expired ? '≈ ' + offer.net + ' USDC' : t('peerBuy.noRate')}</span>
          </span>
          {offer && !expired && <span className="block text-xs opacity-80">
            {t('peerBuy.fee', { fee: offer.fee })} {offer.stake && t('peerBuy.stake')}
          </span>}
        </button>
      ))}
      {method && <PeerIdentity platform={method} />}
      <PeerCheckout choice={method && !expired && rows.some(row => row.platform === method && row.offer && !row.offer.stake)
         ? { platform: method, cents, currency } : undefined} />
    </details>
  );
}
