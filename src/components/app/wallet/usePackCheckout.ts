import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { APP_TOKENS_QUERY_KEY } from '@/hooks/use-app-tokens';
import { apiCall } from '@/lib/api/dehub/core';
import { useAuth } from '@/contexts/AuthContext';
import { adCheckout, forgetAdCheckout, pendingAd, rememberAdCheckout } from '@/lib/ads/pending-ad';

type Options = {
  packs: number[]; methods: string[]; card: 'card' | 'peer_wallet' | null;
  /** Ads pay an exact amount, not a pack. Absent on an older server. */
  ads?: { min: number; max: number; step: number };
};
type Receipt = { tokens: number; state: 'credited' | 'created' | 'pending' | 'cancelled' };

/**
 * Set around a checkout that must not take the page away, like one over a running
 * game: payment opens in a new tab and this is called once the tokens have arrived.
 */
export const StayOnPage = createContext<(() => void) | null>(null);

/** `from`: where the shop sends the buyer back to. */
export function usePackCheckout(tokens: number, from: 'buy' | 'ads' = 'buy') {
  const { walletAddress } = useAuth();
  const buyer = useRef(walletAddress);
  buyer.current = walletAddress;
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const inFlight = useRef(false);
  const arrived = useContext(StayOnPage);
  // The payment page in its other tab, to open again if it was blocked or closed.
  const [payUrl, setPayUrl] = useState('');
  const [returned, setReceipt] = useState(() => {
    const id = new URLSearchParams(window.location.search).get('packReceipt');
    return id && /^[a-f0-9]{64}$/.test(id) ? id : '';
  });
  const receipt = from === 'ads' && !adCheckout(returned, walletAddress) ? '' : returned;
  const options = useQuery({
    queryKey: ['fiat-pack-options'], retry: false, staleTime: 60000,
    queryFn: () => apiCall<Options>('/api/app-tokens/fiat/options'),
  });
  const { packs = [], ads } = options.data ?? {};
  const fits = packs.includes(tokens) ||
    (from === 'ads' && !!ads && tokens >= ads.min && tokens <= ads.max && tokens % ads.step === 0);
  const status = useQuery({
    queryKey: ['fiat-pack-receipt', walletAddress, receipt], retry: false,
    enabled: !!receipt && !!walletAddress,
    queryFn: () => apiCall<Receipt>('/api/app-tokens/fiat/receipt/' + receipt, { requiresAuth: true }),
    // The buyer is paying in another tab, so nothing on this page says when they are done.
    refetchInterval: query => arrived && !['credited', 'cancelled'].includes(query.state.data?.state ?? '') ? 4000 : false,
  });
  const credited = status.data?.state === 'credited';
  useEffect(() => {
    if (!credited) return;
    void client.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] });
    arrived?.();
  }, [arrived, client, credited, receipt]);
  function dismiss() {
    if (from === 'ads') forgetAdCheckout(receipt);
    setReceipt('');
    setPayUrl('');
    const url = new URL(window.location.href);
    for (const key of ['packReceipt', 'order_id', 'status', 'payment_id', 'intent_hash', 'tx_hash', 'request_id']) {
      url.searchParams.delete(key);
    }
    window.history.replaceState(window.history.state, '', url.href);
  }
  async function start(method: string, currency: string) {
    if (!walletAddress || inFlight.current || !fits ||
        (options.data?.card !== method && !options.data?.methods.includes(method))) return;
    inFlight.current = true;
    setBusy(true);
    setError(false);
    const ad = from === 'ads' ? pendingAd() : null;
    // Opened on the press itself: browsers block a tab that comes after waiting.
    const tab = arrived ? window.open('', '_blank') : null;
    try {
      const result = await apiCall<{ url: string; id: string }>('/api/app-tokens/fiat/start', {
        method: 'POST', requiresAuth: true, body: { method, tokens, currency, from, key: crypto.randomUUID() },
      });
      const url = new URL(result.url);
      if (buyer.current !== walletAddress || url.username || url.password ||
          url.origin !== (method === 'card' ? 'https://checkout.stripe.com' : 'https://pay.peer.xyz')) throw Error();
      if (from === 'ads') rememberAdCheckout(result.id, walletAddress, tokens, ad);
      if (arrived) {
        if (tab) {
          tab.opener = null;
          tab.location.replace(url.href);
        }
        setPayUrl(url.href);
        setReceipt(result.id);
        inFlight.current = false;
        setBusy(false);
        return;
      }
      window.location.assign(url.href);
    } catch {
      tab?.close();
      setError(true);
      inFlight.current = false;
      setBusy(false);
    }
  }
  return { options: options.data, fits, loading: options.isLoading, busy, error, start, receipt, status, dismiss, payUrl, watching: !!arrived };
}
