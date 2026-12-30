import { useEffect, useRef, useState } from 'react';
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

/** `from`: where the shop sends the buyer back to. */
export function usePackCheckout(tokens: number, from: 'buy' | 'ads' = 'buy') {
  const { walletAddress } = useAuth();
  const buyer = useRef(walletAddress);
  buyer.current = walletAddress;
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const inFlight = useRef(false);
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
  });
  const credited = status.data?.state === 'credited';
  useEffect(() => {
    if (credited) void client.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] });
  }, [client, credited, receipt]);
  function dismiss() {
    if (from === 'ads') forgetAdCheckout(receipt);
    setReceipt('');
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
    try {
      const result = await apiCall<{ url: string; id: string }>('/api/app-tokens/fiat/start', {
        method: 'POST', requiresAuth: true, body: { method, tokens, currency, from, key: crypto.randomUUID() },
      });
      const url = new URL(result.url);
      if (buyer.current !== walletAddress || url.username || url.password ||
          url.origin !== (method === 'card' ? 'https://checkout.stripe.com' : 'https://pay.peer.xyz')) throw Error();
      if (from === 'ads') rememberAdCheckout(result.id, walletAddress, tokens, ad);
      window.location.assign(url.href);
    } catch {
      setError(true);
      inFlight.current = false;
      setBusy(false);
    }
  }
  return { options: options.data, fits, loading: options.isLoading, busy, error, start, receipt, status, dismiss };
}
