import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { pokerGet, pokerNumber, type PokerHandView, type PokerTable } from '@/lib/api/dehub/poker';

/** The number this device put into a shuffle, and the sealed deck it was shown before sending it. */
export interface OwnNumber { hand: number; root: string; number: string }
const KEEP = 'riftn.poker.numbers';
const readNumbers = (): Record<string, OwnNumber> => {
  try { return JSON.parse(sessionStorage.getItem(KEEP) || '{}'); } catch { return {}; }
};
export const ownNumber = (table: string, hand: number): OwnNumber | null => {
  const kept = readNumbers()[`${table}:${hand}`];
  return kept ?? null;
};
function keepNumber(table: string, own: OwnNumber) {
  const rows = Object.entries(readNumbers()).slice(-5);
  try { sessionStorage.setItem(KEEP, JSON.stringify(Object.fromEntries([...rows, [`${table}:${own.hand}`, own]]))); } catch { /* full or blocked: the check says it does not know */ }
}

export function usePokerTable(id: string, wallet: string | null) {
  const queryClient = useQueryClient();
  const key = useMemo(() => ['poker-table', id, wallet], [id, wallet]);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const query = useQuery({
    queryKey: key,
    queryFn: () => pokerGet(id, !!wallet),
    refetchInterval: (q) => (q.state.data?.table.status === 'playing' ? 1200 : 3000),
  });
  const table = query.data?.table;

  const run = useCallback(async (work: () => Promise<unknown>) => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    try {
      const next = await work() as { table?: PokerTable };
      await queryClient.cancelQueries({ queryKey: key, exact: true });
      if (next?.table) queryClient.setQueryData(key, next);
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
      void queryClient.invalidateQueries({ queryKey: key });
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [key, queryClient]);

  // Every device adds a number of its own to the next shuffle, once the deck for it is sealed.
  const root = table?.next.root, seated = table?.mySeat != null, sent = table?.next.sent, hand = (table?.hand?.number ?? 0) + 1;
  const asked = useRef('');
  useEffect(() => {
    if (!root || !seated || sent || asked.current === root) return;
    asked.current = root;
    const number = [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    pokerNumber(id, root, number).then(({ used }) => { if (used) keepNumber(id, { hand, root, number }); }).catch(() => { asked.current = ''; });
  }, [hand, id, root, seated, sent]);

  return { ...query, table, busy, run };
}

/**
 * When everybody is all in the rest of the table comes at once. This turns it
 * a card at a time, and says when the result may be shown.
 */
export function useRunOut(hand: PokerHandView | null, loaded: boolean): { board: number[]; settled: boolean } {
  const [turned, setTurned] = useState(0);
  const watched = useRef<number | null | undefined>(undefined);
  const number = hand?.number ?? null, full = hand?.board.length ?? 0, from = full - (hand?.runOut ?? 0);
  const done = hand?.street === 'done';
  // Not for a hand that was already over when the page opened.
  const live = useRef(false);
  if (loaded && watched.current !== number) { live.current = watched.current !== undefined; watched.current = number; }
  if (hand && !done) live.current = true;
  const animate = done && !!hand?.runOut && live.current;
  useEffect(() => {
    setTurned(0);
    if (!animate) return;
    let shown = from;
    const timer = window.setInterval(() => {
      shown = shown < 3 ? 3 : shown + 1;
      setTurned(shown);
      // One more beat to look at the last card before anybody is paid.
      if (shown > full) window.clearInterval(timer);
    }, 900);
    return () => window.clearInterval(timer);
  }, [animate, from, full, number]);
  if (!hand) return { board: [], settled: true };
  const shown = animate ? Math.max(from, turned) : full + 1;
  return { board: hand.board.slice(0, shown), settled: shown > full };
}

/** Seconds until `at` on the server's clock. */
export function useSecondsTo(at: number | null | undefined, offset: number): number | null {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!at) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [at]);
  return at ? Math.max(0, Math.ceil((at - now - offset) / 1000)) : null;
}
