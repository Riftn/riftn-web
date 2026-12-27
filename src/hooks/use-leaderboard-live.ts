import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Socket } from 'socket.io-client';
import { DEHUB_API_BASE } from '@/lib/api/dehub/core';

/**
 * While a leaderboard is on screen, listen for "a board changed" from the
 * API and reload just those boards. The minute poll stays as the backstop.
 */
export function useLeaderboardLive(enabled: boolean) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled) return;
    let socket: Socket | null = null;
    let disposed = false;
    // Loaded on demand so the socket code never lands in the boot file.
    void import('socket.io-client').then(({ io }) => {
      if (disposed) return;
      socket = io(`${DEHUB_API_BASE}/leaderboard`, {
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionDelay: 2_000,
        reconnectionDelayMax: 10_000,
      });
      socket.on('leaderboard:changed', (payload: { sorts?: string[] }) => {
        const sorts = new Set(payload?.sorts ?? []);
        if (!sorts.size) return;
        void queryClient.invalidateQueries({
          predicate: (query) => query.queryKey[0] === 'leaderboard' && sorts.has(String(query.queryKey[1])),
        });
      });
    }).catch(() => { /* live updates are a bonus; the poll still runs */ });

    return () => {
      disposed = true;
      socket?.disconnect();
    };
  }, [enabled, queryClient]);
}
