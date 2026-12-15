import { PeerIdentity } from './PeerIdentity';
import { useTranslation } from 'react-i18next';
import { methods, usePeerEstimate } from './usePeerEstimate';

export function PeerEstimate() {
  const { t } = useTranslation();
  const { state, method, select, amount, changeAmount, check, disabled } = usePeerEstimate();
  return (
    <details className="my-4 rounded-2xl border border-white/10 bg-white/5 p-4">
      <summary className="cursor-pointer font-medium">{t('peerBuy.title')}</summary>
      <p className="my-3 text-sm text-zinc-400">{t('peerBuy.note')}</p>
      <div className="flex gap-2">
        {methods.map(name => (
          <button key={name} type="button" aria-pressed={name === method} onClick={() => select(name)}
            className="flex-1 rounded-xl bg-white/5 py-3 aria-pressed:bg-white aria-pressed:text-black">{name}</button>
        ))}
      </div>
      <label className="my-3 flex items-center gap-2 rounded-xl bg-black/20 px-4 py-3">
        <input className="min-w-0 flex-1 bg-transparent text-xl tabular-nums" inputMode="decimal"
          aria-label={t('peerBuy.amount')} maxLength={9} value={amount} onChange={e => changeAmount(e.target.value)} />
        USD
      </label>
      <button type="button" disabled={disabled} onClick={check}
        className="w-full rounded-xl bg-white py-3 font-semibold text-black disabled:opacity-50">
        {state === 'loading' ? t('peerBuy.loading') : t('peerBuy.check')}
      </button>
      <div role="status" className="mt-2 text-sm">
        {typeof state === 'object' ? <>
          <strong className="text-lg tabular-nums">≈ {state.net} USDC</strong>
          <p>{t('peerBuy.fee', { fee: state.fee })}</p>
          {state.stake && <p>{t('peerBuy.stake')}</p>}
        </> : state !== 'idle' && state !== 'loading' && t(`peerBuy.${state}`)}
      </div>
      <PeerIdentity platform={method === 'PayPal' ? 'paypal' : 'venmo'} />
    </details>
  );
}
