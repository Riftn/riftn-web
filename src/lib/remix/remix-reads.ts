/**
 * Batched public reads of remix_links and the remix_counts view, shared by
 * every card chip that needs them (stitch credit and count, reaction credit
 * and count). Cards on screen ask within the same tick, so a feed page costs
 * one links request and one counts request in total, not one pair per feature.
 * The remix-links function is the only writer; these rows are public.
 */
import { supabase } from '@/integrations/supabase/client';

export interface RemixLinkRow {
  kind: string;
  sourceTokenId: number;
  sourceUsername: string | null;
  sourceAddress: string;
}

export interface RemixCountRow { duets: number; stitches: number; reactions: number }

const BATCH_MS = 30;
const MAX_IDS = 100;

function batcher<T>(load: (ids: number[]) => Promise<Record<string, T>>) {
  let pending = new Map<string, (value: T | null) => void>();
  /** Asked and not answered yet: another chip of the same card takes the same answer. */
  const asking = new Map<string, Promise<T | null>>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = async () => {
    const batch = pending;
    pending = new Map();
    timer = null;
    const ids = [...batch.keys()];
    for (let i = 0; i < ids.length; i += MAX_IDS) {
      const chunk = ids.slice(i, i + MAX_IDS);
      let found: Record<string, T> = {};
      let failed = false;
      try { found = await load(chunk.map(Number)); } catch { failed = true; }
      for (const id of chunk) batch.get(id)?.(failed ? (undefined as unknown as T) : (found[id] ?? null));
    }
  };
  /** null = none; undefined = the read failed (callers may ask again later). */
  return (tokenId: string | number) => {
    const id = String(tokenId);
    if (!/^\d{1,15}$/.test(id)) return Promise.resolve(null as T | null);
    const asked = asking.get(id);
    if (asked) return asked;
    const answer = new Promise<T | null>((resolve) => {
      pending.set(id, resolve);
      timer ??= setTimeout(() => void flush(), BATCH_MS);
    });
    asking.set(id, answer);
    void answer.then(() => asking.delete(id));
    return answer;
  };
}

/** What this post was made from (any kind), or null. */
export const loadRemixLink = batcher<RemixLinkRow>(async (ids) => {
  const { data, error } = await supabase.from('remix_links' as never)
    .select('remix_token_id, kind, source_token_id, source_username, source_address')
    .in('remix_token_id', ids);
  if (error) throw error;
  const rows = (data ?? []) as Array<{ remix_token_id: number; kind: string; source_token_id: number; source_username: string | null; source_address: string }>;
  return Object.fromEntries(rows.map(r => [String(r.remix_token_id), {
    kind: r.kind, sourceTokenId: Number(r.source_token_id), sourceUsername: r.source_username, sourceAddress: r.source_address,
  }]));
});

/** Duet, stitch and reaction counts for this post, or null when it has none. */
export const loadRemixCounts = batcher<RemixCountRow>(async (ids) => {
  const { data, error } = await supabase.from('remix_counts' as never)
    .select('source_token_id, duets, stitches, reactions')
    .in('source_token_id', ids);
  if (error) throw error;
  const rows = (data ?? []) as Array<{ source_token_id: number; duets: number; stitches: number; reactions: number }>;
  return Object.fromEntries(rows.map(r => [String(r.source_token_id), {
    duets: Number(r.duets) || 0, stitches: Number(r.stitches) || 0, reactions: Number(r.reactions) || 0,
  }]));
});
