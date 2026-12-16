import type { ReactNode } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { BuyIcon, BuyShortcuts } from './BuyShortcuts';
import { fiatShortcuts } from './buyMethods';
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

export function PeerEstimate({ onCrypto, usd, children }: { onCrypto?: () => void; usd?: number; children?: ReactNode }) {
  const { t } = useTranslation();
  const peer = usePeerEstimate(localCurrency());
  const { route, preferred, state, cents, method, select, amount, changeAmount, check, disabled, currency, changeCurrency, rows, expired, message } = peer;
  const chosen = rows.find(row => row.platform === method);
  return (
    <div className="space-y-3" data-peer-buy>
      {!route ? <>
        <BuyShortcuts onCrypto={onCrypto} onPeer={next => peer.open(next, usd)} />
        {children}
      </> : <>
        <div className="flex min-h-11 items-center justify-between gap-3">
          <button type="button" onClick={peer.close} className="flex min-h-11 items-center gap-2 text-sm font-semibold">
            <ArrowLeft size={18} />{t('peerBuy.back')}
          </button>
          <h2 className="font-semibold">{t('peerBuy.title')}</h2>
        </div>
        <p className="text-sm opacity-80">{t('peerBuy.funding')}</p>
        <div className="flex flex-wrap items-center gap-2">
          <input className="w-24 flex-auto rounded-xl bg-white/5 px-3 py-2.5 text-xl font-semibold tabular-nums" inputMode="decimal"
            aria-label={t('peerBuy.amount', { currency })} maxLength={10} value={amount} onChange={e => changeAmount(e.target.value)} />
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label={t('peerBuy.currency')}>
            {fiatShortcuts.map(code => <button key={code} type="button" aria-pressed={currency === code}
              className="min-h-11 rounded-lg px-2.5 text-sm font-semibold aria-pressed:bg-white/15" onClick={() => changeCurrency(code)}>{code}</button>)}
            <select className="min-h-11 w-[4.5rem] rounded-lg bg-zinc-900 px-1 text-sm text-white" value={fiatShortcuts.some(code => code === currency) ? '' : currency}
              aria-label={t('peerBuy.currency')} onChange={e => changeCurrency(e.target.value)}>
              <option value="" disabled>…</option>
              {currencies.filter(code => !fiatShortcuts.some(first => first === code)).map(code => <option key={code}>{code}</option>)}
            </select>
          </div>
        </div>
        <button type="button" disabled={disabled} onClick={check}
          className="min-h-11 w-full rounded-xl bg-white/10 px-3 py-2 font-semibold disabled:opacity-60">
          {state === 'loading' ? t('peerBuy.loading') : t('peerBuy.check')}
        </button>
        <div role="status" className="text-sm">
          {message && t(`peerBuy.${message}`)}
          {preferred && !rows.some(row => row.platform === preferred) && <div className="flex items-center gap-3 py-2">
            <span className="size-8"><BuyIcon method={preferred} /></span>{platforms[preferred]}
            {state !== 'loading' && state !== 'idle' && state !== 'error' && <span className="ms-auto">{t('peerBuy.noRate')}</span>}
          </div>}
        </div>
        <div className="space-y-1">
          {rows.map(({ platform, offer }) => (
            <button key={platform} type="button" aria-pressed={platform === method} onClick={() => select(platform)}
              className="flex min-h-14 w-full items-center gap-3 rounded-xl px-2 py-2 text-start hover:bg-white/5 aria-pressed:bg-white/10">
              <span className="size-9 shrink-0 text-xs"><BuyIcon method={platform} /></span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap justify-between gap-1">
                  <strong>{platforms[platform]}</strong>
                  <span className="text-sm tabular-nums">{offer && !expired ? '≈ ' + offer.net + ' USDC' : t('peerBuy.noRate')}</span>
                </span>
                {offer && !expired && <span className="block text-xs opacity-80">
                  {t('peerBuy.fee', { fee: offer.fee })} {offer.stake && t('peerBuy.stake')}
                </span>}
              </span>
              {platform === method && <Check size={17} className="shrink-0" />}
            </button>
          ))}
        </div>
        {method && chosen && <><p className="text-xs opacity-80">{t('peerBuy.note')}</p><PeerIdentity platform={method} /></>}
      </>}
      <PeerCheckout choice={method && !expired && chosen?.offer && !chosen.offer.stake
        ? { platform: method, cents, currency } : undefined} />
    </div>
  );
}
