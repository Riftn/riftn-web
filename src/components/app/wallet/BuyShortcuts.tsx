import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import btc from '@/assets/btc-logo.png';
import eth from '@/assets/eth-logo.png';
import { buyMethods, isFiat, type BuyMethod, type PeerRoute } from './buyMethods';
import { flags, marks } from './buyMethodMarks';
import { platforms } from './peerIdentityApi';
import './buy-shortcuts.css';

export function BuyIcon({ method }: { method: BuyMethod }) {
  if (method === 'crypto') return <span aria-hidden className="relative block size-full">
    <img src={btc} alt="" className="absolute left-0 top-0 size-2/3 rounded-full" />
    <img src={eth} alt="" className="absolute bottom-0 right-0 size-2/3 rounded-full" />
  </span>;
  if (isFiat(method)) return <img alt="" className="block size-full rounded-full" src={'data:image/svg+xml,' + encodeURIComponent(flags[method])} />;
  const mark = marks[method];
  return <span aria-hidden className="grid size-full place-items-center rounded-full font-bold" style={{ backgroundColor: mark.color, color: mark.ink }}>
    {mark.path ? <svg viewBox="0 0 24 24" fill="currentColor" width={method === 'venmo' ? '74%' : '55%'}>
      <path d={mark.path} />
    </svg> : mark.text}
  </span>;
}

/** A method's name as its button says it. */
export function useBuyMethodName() {
  const { t } = useTranslation();
  return (method: BuyMethod) => method === 'crypto' ? t('peerBuy.crypto') :
    method === 'EUR' ? t('peerBuy.euro') : isFiat(method) ? method : platforms[method];
}

export function BuyShortcuts({ onCrypto, onPeer, onBack }: { onCrypto?: () => void; onPeer: (method: PeerRoute) => void; onBack?: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const { t } = useTranslation();
  const name = useBuyMethodName();
  const heading = onCrypto ? t('tokenPacks.payWith') : t('peerBuy.title');
  return <div data-scene-pane className="buy-shortcuts pt-1">
    <div className="flex min-h-11 items-center justify-between gap-3">
      {onBack ? <button type="button" onClick={onBack} className="flex min-h-11 items-center gap-2 text-sm font-semibold">
        <ArrowLeft size={17} className="rtl:rotate-180" />{heading}
      </button> : <h2 className="font-semibold">{heading}</h2>}
      <button type="button" aria-expanded={expanded} className="flex min-h-11 items-center gap-1 text-sm opacity-80 hover:opacity-100"
        onClick={() => setExpanded(!expanded)}>
        {expanded ? <><ArrowLeft size={15} />{t('peerBuy.back')}</> : <>{t('peerBuy.all')}<ChevronRight size={15} /></>}
      </button>
    </div>
    <div role="group" aria-label={heading} className="buy-shortcuts-list" data-expanded={expanded} data-crypto={!!onCrypto}>
      {buyMethods(!!onCrypto, expanded).map(method =>
        <button key={method} type="button" data-buy-method={method}
          onClick={() => method === 'crypto' ? onCrypto?.() : onPeer(method)}
          className="flex min-w-0 flex-col items-center gap-2 rounded-xl py-2 text-center text-[13px] font-semibold hover:bg-white/10 active:bg-white/15">
          <span className="block size-11"><BuyIcon method={method} /></span>
          <span className="max-w-full break-words">{name(method)}</span>
        </button>
      )}
    </div>
  </div>;
}
