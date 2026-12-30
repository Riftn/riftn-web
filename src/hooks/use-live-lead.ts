import { useEffect, useState } from 'react';

/** How long the first shorts may wait for the live tiles that go on top of them. */
export const LIVE_LEAD_HOLD_MS = 900;

/**
 * Streams on air lead the Shorts grid. Their list is asked for separately, and
 * when it landed a moment later the whole grid jumped down one row.
 *
 * `holding` keeps the placeholders up for a moment while that list is on its
 * way. Once the grid shows, no stream is added on top of it: a new one joins
 * on the next refresh or visit. One that ends still leaves.
 */
export function useLiveLead<T extends { id: string | number }>(streams: T[], ready: boolean, loading: boolean) {
  const [waited, setWaited] = useState(false);
  const [lead, setLead] = useState<Set<string> | null>(null);
  const holding = ready && loading && !waited;

  useEffect(() => {
    if (!holding) return;
    const timer = setTimeout(() => setWaited(true), LIVE_LEAD_HOLD_MS);
    return () => clearTimeout(timer);
  }, [holding]);

  if (!ready && lead) setLead(null);
  if (ready && !holding && !lead) setLead(new Set(streams.map((stream) => String(stream.id))));

  return { holding, live: ready && lead ? streams.filter((stream) => lead.has(String(stream.id))) : streams };
}
