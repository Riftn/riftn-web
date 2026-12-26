import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { TokenAmount } from '@/components/app/DhbAmount';
import { formatCount } from '@/lib/format-count';
import { APP_TOKENS_QUERY_KEY } from '@/hooks/use-app-tokens';
import { getBankTopup, getBankTopupPacks, startBankTopup, type BankTopupPack } from '@/lib/api/dehub/app-tokens';

/**
 * Buying token packs on the web with a banking app (UK open banking). The
 * bank step happens on TrueLayer's page; it sends the buyer back to
 * /app/wallet?payment_id=..., where BankTopupReturn waits for the tokens.
 */

const PENDING_KEY = 'riftn.bankTopup.pending';
const price = (pack: BankTopupPack) => `£${(pack.amountMinor / 100).toFixed(2)}`;
const inAppWebView = () => typeof window !== 'undefined' && 'ReactNativeWebView' in window;

/** Whether the server sells packs by bank right now. Never inside the apps (they use the stores). */
export function useBankTopupPacks(enabled = true) {
  return useQuery({
    queryKey: ['bank-topup-packs'],
    queryFn: getBankTopupPacks,
    enabled: enabled && !inAppWebView(),
    staleTime: 60_000,
    retry: false,
  });
}

export function BankTopupDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { t } = useTranslation();
  const { data } = useBankTopupPacks(open);
  const packs = useMemo(() => (data?.enabled ? data.packs : []), [data]);
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open && picked === null && packs.length) setPicked(packs[1]?.tokens ?? packs[0].tokens);
  }, [open, packs, picked]);

  const pack = packs.find(p => p.tokens === picked);

  const pay = async () => {
    if (!pack) return;
    setBusy(true);
    setError('');
    try {
      const { id, url } = await startBankTopup({ tokens: pack.tokens, key: crypto.randomUUID() });
      sessionStorage.setItem(PENDING_KEY, id);
      window.location.assign(url);
    } catch (err) {
      setError((err as Error)?.message || t('bankTopup.failed'));
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-wallet-page className="bg-zinc-950 border-zinc-800 max-w-md">
        <DialogHeader>
          <DialogTitle className="text-white">{t('bankTopup.title')}</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-zinc-400">{t('bankTopup.subtitle')}</p>
        <div className="grid grid-cols-2 gap-2">
          {packs.map((p, i) => (
            <button
              aria-pressed={picked === p.tokens}
              key={p.tokens}
              type="button"
              onClick={() => setPicked(p.tokens)}
              className={`relative rounded-xl border p-3 text-left transition-colors ${i === packs.length - 1 && packs.length % 2 ? 'col-span-2' : ''} ${
                picked === p.tokens ? 'border-white/60 bg-white/10' : 'border-white/10 bg-white/5 hover:bg-white/10'
              }`}
            >
              <span className="block text-base font-semibold text-white">
                <TokenAmount amount={formatCount(p.tokens)} coinClassName="h-4 w-4" />
              </span>
              <span className="block text-sm text-zinc-400">{price(p)}</span>
              {i === packs.length - 1 && (
                <span className="absolute top-1/2 -translate-y-1/2 right-3 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-medium text-white">
                  {t('bankTopup.bestValue')}
                </span>
              )}
            </button>
          ))}
        </div>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <Button variant="glass" className="w-full h-12 rounded-xl" disabled={!pack || busy} onClick={() => void pay()}>
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : t('bankTopup.pay', { price: pack ? price(pack) : '' })}
        </Button>
        <p className="text-xs text-zinc-500 text-center">{t('bankTopup.hint')}</p>
        <p className="text-xs text-zinc-500 text-center">{t('bankTopup.closedLoop')}</p>
      </DialogContent>
    </Dialog>
  );
}

/** Shown on the wallet when the bank sends the buyer back: waits for the tokens to land. */
export function BankTopupReturn() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [id, setId] = useState<string | null>(null);
  const [state, setState] = useState<'waiting' | 'credited' | 'failed'>('waiting');
  const [tokens, setTokens] = useState(0);
  const tries = useRef(0);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromBank = params.get('payment_id');
    const pending = sessionStorage.getItem(PENDING_KEY);
    if (!fromBank && !pending) return;
    if (fromBank) {
      params.delete('payment_id');
      const rest = params.toString();
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${rest ? `?${rest}` : ''}`);
    }
    setId(fromBank || pending);
  }, []);

  useEffect(() => {
    if (!id || state !== 'waiting') return;
    let stop = false;
    const tick = async () => {
      tries.current += 1;
      try {
        const row = await getBankTopup(id);
        if (stop) return;
        setTokens(row.tokens);
        if (row.state === 'credited') {
          sessionStorage.removeItem(PENDING_KEY);
          setState('credited');
          void queryClient.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] });
          return;
        }
        if (row.state === 'failed') {
          sessionStorage.removeItem(PENDING_KEY);
          setState('failed');
          return;
        }
      } catch {
        // Not signed in yet or a blip: keep trying for a while.
      }
      // About 2 minutes, then leave it: the webhook still adds the tokens.
      if (tries.current < 60) timer = window.setTimeout(tick, 2_000);
      else sessionStorage.removeItem(PENDING_KEY);
    };
    let timer = window.setTimeout(tick, 500);
    return () => { stop = true; window.clearTimeout(timer); };
  }, [id, state, queryClient]);

  const close = () => setId(null);

  return (
    <Dialog open={!!id} onOpenChange={v => { if (!v) close(); }}>
      <DialogContent data-wallet-page className="bg-zinc-950 border-zinc-800 max-w-sm text-center">
        <DialogHeader>
          <DialogTitle className="text-white">{t('bankTopup.title')}</DialogTitle>
        </DialogHeader>
        {state === 'waiting' && (
          <div className="flex flex-col items-center gap-3 py-4">
            <Loader2 className="w-8 h-8 animate-spin text-zinc-400" />
            <p className="text-sm text-zinc-300">{t('bankTopup.waiting')}</p>
          </div>
        )}
        {state === 'credited' && (
          <div className="flex flex-col items-center gap-3 py-4">
            <Check className="w-8 h-8 text-emerald-400" />
            <p className="text-lg font-semibold text-white">
              <TokenAmount amount={`+${formatCount(tokens)}`} coinClassName="h-5 w-5" />
            </p>
            <p className="text-sm text-zinc-300">{t('bankTopup.added')}</p>
          </div>
        )}
        {state === 'failed' && <p className="py-4 text-sm text-zinc-300">{t('bankTopup.failed')}</p>}
        <Button variant="glass" className="w-full h-11 rounded-xl" onClick={close}>{t('common.done', 'Done')}</Button>
      </DialogContent>
    </Dialog>
  );
}
