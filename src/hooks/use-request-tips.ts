/**
 * Tips on Build requests: which ones take tips, what each has received, and
 * the poster's own Shipped count. The server decides all of it.
 *
 * Every card asks for itself; asks made within one tick go out as one read.
 */
import { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getRequestTips, type RequestTips } from '@/lib/api/dehub/app-tokens';
import { useAppTokensEnabled } from '@/hooks/use-app-tokens';
import { useAuth } from '@/contexts/AuthContext';

const PER_READ = 50;
type Answer = (RequestTips & { needed: number }) | null;
const OPEN_GUESS: NonNullable<Answer> = { open: true, total: 0, mine: false, needed: 0 };
type Waiter = { resolve: (value: Answer) => void; reject: (reason: unknown) => void };

const waiting = new Map<string, Waiter[]>();
let timer: ReturnType<typeof setTimeout> | null = null;

function flush() {
  timer = null;
  const batch = [...waiting];
  waiting.clear();
  for (let i = 0; i < batch.length; i += PER_READ) {
    const part = batch.slice(i, i + PER_READ);
    getRequestTips(part.map(([id]) => id)).then(
      ({ needed, requests }) => part.forEach(([id, waiters]) => {
        const row = requests[id];
        waiters.forEach(w => w.resolve(row ? { ...row, needed } : null));
      }),
      reason => part.forEach(([, waiters]) => waiters.forEach(w => w.reject(reason))),
    );
  }
}

function readTips(id: string): Promise<Answer> {
  return new Promise((resolve, reject) => {
    waiting.set(id, [...(waiting.get(id) ?? []), { resolve, reject }]);
    if (!timer) timer = setTimeout(flush, 50);
  });
}

/** Whether a poster takes tips, as last heard: the server opens it per person. */
const openFor = new Map<string, boolean>();
/** The longest a card holds its buttons back for that answer. */
const HOLD_MS = 1200;

export function useRequestTips(requestId: string, author?: string) {
  const { walletAddress } = useAuth();
  const viewer = walletAddress?.toLowerCase() ?? null;
  const enabled = useAppTokensEnabled();
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['request-tips', requestId, viewer],
    queryFn: () => readTips(requestId),
    enabled,
    staleTime: 60_000,
    retry: false,
  });

  /** A tip just landed: move the figure now, ask the server on the next look. */
  const addTip = useCallback((amount: number) => {
    const queryKey = ['request-tips', requestId, viewer];
    // A read started before the payment must not roll the total back.
    if (!queryClient.getQueryData(queryKey)) {
      void queryClient.cancelQueries({ queryKey, exact: true });
      void queryClient.invalidateQueries({ queryKey, exact: true });
      return;
    }
    void queryClient.cancelQueries({ queryKey, exact: true });
    queryClient.setQueryData<Answer>(queryKey, old => (old ? { ...old, total: old.total + amount, mine: true } : old));
    void queryClient.invalidateQueries({ queryKey, refetchType: 'none' });
  }, [queryClient, requestId, viewer]);

  // The tip button comes first in the row, so finding out late moved every
  // other button under the finger. Until the poster is known the row waits.
  const poster = author?.toLowerCase();
  useEffect(() => { if (poster && data) openFor.set(poster, data.open); }, [poster, data]);
  const unknown = enabled && isLoading && !(poster && openFor.has(poster));
  const [held, setHeld] = useState(true);
  useEffect(() => {
    if (!unknown) return;
    const timer = setTimeout(() => setHeld(false), HOLD_MS);
    return () => clearTimeout(timer);
  }, [unknown]);
  const guess = isLoading && poster && openFor.get(poster) ? OPEN_GUESS : null;

  return { tips: enabled ? data ?? guess : null, waiting: unknown && held, addTip };
}
