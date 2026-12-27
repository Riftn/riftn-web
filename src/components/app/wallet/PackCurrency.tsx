import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { BuyIcon } from './BuyShortcuts';
import { fiatShortcuts } from './buyMethods';
import { currencyChoices } from './packRates';
import type { usePackRates } from './usePackRates';
import { Check } from 'lucide-react';

export function PackCurrency({ rates }: { rates: ReturnType<typeof usePackRates> }) {
  const { t, i18n } = useTranslation();
  const { currency, change, search, setSearch } = rates;
  const more = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const wasOpen = useRef(false);
  const open = search !== null;
  const custom = !fiatShortcuts.some(c => c === currency);
  useEffect(() => {
    if (open) input.current?.focus({ preventScroll: true });
    else if (wasOpen.current) more.current?.focus({ preventScroll: true });
    wasOpen.current = open;
  }, [open]);
  const results = open ? currencyChoices(search, i18n.language) : [];
  return <div onKeyDown={e => {
    if (open && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setSearch(null); }
  }}>
    <div className="pack-switch" role="group" aria-label={t('peerBuy.currency')}>
      {fiatShortcuts.map(code => <button key={code} type="button" aria-pressed={currency === code}
        onClick={() => change(code)}>
        <span className="size-5 shrink-0"><BuyIcon method={code} /></span>{code}
      </button>)}
      <button ref={more} type="button" aria-label={t('packPay.currencies')} aria-expanded={open}
        aria-pressed={custom} onClick={() => setSearch(open ? null : '')}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <circle cx="12" cy="12" r="9" /><ellipse cx="12" cy="12" rx="4" ry="9" /><path d="M3 12h18" />
        </svg>
        {custom ? currency : t('packPay.more')}
      </button>
    </div>
    {open && <section className="pack-search" aria-label={t('packPay.currencies')}>
      <div className="flex items-center gap-2">
        <input ref={input} type="search" autoComplete="off" maxLength={50} value={search}
          onChange={e => setSearch(e.target.value)} aria-label={t('packPay.search')} placeholder={t('packPay.search')}
          onKeyDown={e => { if (e.key === 'Enter' && results.length === 1) { e.preventDefault(); change(results[0].code); } }} />
        <button type="button" className="min-h-11 px-1 text-sm" onClick={() => setSearch(null)}>{t('peerBuy.cancel')}</button>
      </div>
      <div className="pack-search-results">
        {results.map(({ code, name }) => <button key={code} type="button" aria-pressed={currency === code} onClick={() => change(code)}>
          <strong>{code}</strong><span className="min-w-0 flex-1">{name}</span>
          {currency === code && <Check aria-hidden className="h-4 w-4 shrink-0" />}
        </button>)}
      </div>
      {!results.length && <p role="status" className="p-3 text-sm">{t('packPay.none')}</p>}
    </section>}
  </div>;
}
