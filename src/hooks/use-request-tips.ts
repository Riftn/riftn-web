/**
 * Tips on Build requests: which ones take tips, what each has received, and
 * the poster's own Shipped count. The server decides all of it.
 *
 * Every card asks for itself; asks made within one tick go out as one read.
 */
import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getRequestTips, type RequestTips } from '@/lib/api/dehub/app-tokens';
import { useAppTokensEnabled } from '@/hooks/use-app-tokens';
import { useAuth } from '@/contexts/AuthContext';

const PER_READ = 50;
type Answer = (RequestTips & { needed: number }) | null;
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

export function useRequestTips(requestId: string) {
  const { walletAddress } = useAuth();
  const viewer = walletAddress?.toLowerCase() ?? null;
  const enabled = useAppTokensEnabled();
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ['request-tips', requestId, viewer],
    queryFn: () => readTips(requestId),
    enabled,
    staleTime: 60_000,
    retry: false,
  });

  /** A tip just landed: move the figure now, ask the server on the next look. */
  const addTip = useCallback((amount: number) => {
    const queryKey = ['request-tips', requestId, viewer];
    queryClient.setQueryData<Answer>(queryKey, old => (old ? { ...old, total: old.total + amount, mine: true } : old));
    void queryClient.invalidateQueries({ queryKey, refetchType: 'none' });
  }, [queryClient, requestId, viewer]);

  return { tips: enabled ? data ?? null : null, addTip };
}
