import { useEffect, useMemo, useRef, useState } from 'react';
import { extendShortsDraw, readShortsHistory, rememberShorts, shortsId, type ShortsCandidate } from '@/lib/shorts-rotation';

export type ShortsHistoryStore = {
  read: (key: string) => Promise<string | null>;
  write: (key: string, value: string) => Promise<void>;
};

type Draw = { visit: string; seed: string; recent: string[]; rows: string[][]; drawn?: boolean };

export function useShortsRotation<T extends ShortsCandidate>(
  candidates: readonly T[], count: number, visit: string, historyKey: string,
  store: ShortsHistoryStore, ready: boolean, exhausted: boolean,
) {
  const [draw, setDraw] = useState<Draw | null>(null);
  const sequence = useRef(0);
  useEffect(() => {
    const sequenceId = ++sequence.current;
    void store.read(historyKey).catch(() => null).then(raw => {
      if (sequence.current !== sequenceId) return;
      setDraw({ visit, seed: `${Date.now()}:${Math.random()}`, recent: readShortsHistory(raw), rows: [] });
    });
    return () => { sequence.current++; };
  }, [visit, historyKey, store]);

  useEffect(() => {
    if (!ready || !draw || draw.visit !== visit) return;
    const rows = extendShortsDraw(draw.rows, candidates, count, draw.seed, draw.recent, exhausted);
    if (rows.length === draw.rows.length) {
      if (!draw.drawn) setDraw({ ...draw, drawn: true });
      return;
    }
    setDraw({ ...draw, rows, drawn: true });
    void store.write(historyKey, JSON.stringify(rememberShorts(draw.recent, rows))).catch(() => {});
  }, [candidates, count, ready, exhausted, draw, visit, historyKey, store]);

  const rows = draw?.visit === visit ? draw.rows : undefined;
  const hasRows = !!rows?.length;
  const byId = useMemo(() => {
    const index = new Map<string, T>();
    if (hasRows) for (const item of candidates) index.set(shortsId(item), item);
    return index;
  }, [candidates, hasRows]);
  const batches = useMemo(() => {
    if (!rows) return [];
    return rows.map(row => row.flatMap(id => {
      const item = byId.get(id);
      return item ? [item] : [];
    }));
  }, [byId, rows]);
  const allocated = useMemo(() => rows?.reduce((total, row) => total + row.length, 0) ?? 0, [rows]);
  // Until the first draw has run nobody knows whether a row is coming, so the
  // feed holds its place instead of letting it push posts down when it lands.
  const pending = count > 0 && !(draw?.visit === visit && draw.drawn);
  return { batches, allocated, generation: draw?.seed ?? visit, pending };
}
