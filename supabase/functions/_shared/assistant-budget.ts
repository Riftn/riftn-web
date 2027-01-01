// What @assistant may spend in a day, over every paid provider together.
// Read from the same daily counters the finance page uses, so nothing new has
// to be kept. An isolate looks at most once a minute.

import { priceOf, tokensCostUsd } from './model-prices.ts';

/** The HQ team has $2 a day of its own on top, kept by the API: $10 in all. */
export const DAY_USD = 8;
/** From here on Public Chat is answered by the small model as well. */
export const STRONG_USD = 5.5;
const LOOK_AGAIN_MS = 60_000;

export type Allowance = 'strong' | 'small' | 'none';

interface SpentRow { provider: string; served_model: string; attempts: number; input_tokens: number; output_tokens: number; cached_tokens: number }

let known: { until: number; day: string; spent: Promise<number | null> } | undefined;

async function spentOn(day: string): Promise<number | null> {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return null;
  try {
    const res = await fetch(
      `${url.replace(/\/$/, '')}/rest/v1/ai_provider_usage_daily?day=eq.${day}&feature=like.assistant-*&provider=in.(openai,house)`
        + '&select=provider,served_model,attempts,input_tokens,output_tokens,cached_tokens',
      { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(2500) },
    );
    if (!res.ok) { await res.body?.cancel(); return null; }
    const rows = await res.json() as SpentRow[];
    // A model without a price counts as the strong one, never as free.
    return rows.reduce((sum, row) => sum + tokensCostUsd(priceOf(row.served_model) ?? priceOf('gpt-6.2-sol')!, row), 0);
  } catch {
    return null;
  }
}

/** When the counters can't be read only the small model is allowed: it stays cheap even without a limit. */
export async function allowance(now = Date.now()): Promise<Allowance> {
  const day = new Date(now).toISOString().slice(0, 10);
  if (!known || known.until <= now || known.day !== day) known = { until: now + LOOK_AGAIN_MS, day, spent: spentOn(day) };
  const spent = await known.spent;
  if (spent == null) return 'small';
  return spent >= DAY_USD ? 'none' : spent >= STRONG_USD ? 'small' : 'strong';
}
