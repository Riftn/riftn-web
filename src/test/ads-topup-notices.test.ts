// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock('https://esm.sh/@supabase/supabase-js@2', () => ({ createClient: () => db }));

// A variable path keeps the server file, which needs Deno's own types, out of the app type check.
const entry = '../../supabase/functions/ads-topup/index';
let handler: (req: Request) => Promise<Response>;
let waiting: Array<{ id: string; campaign_id: string; kind: string }>;

const ask = (body: unknown, secret?: string) => handler(new Request('https://ads.invalid', {
  method: 'POST',
  headers: secret ? { 'x-internal-secret': secret } : {},
  body: JSON.stringify(body),
}));

beforeEach(async () => {
  vi.resetModules();
  const env: Record<string, string> = {
    SUPABASE_URL: 'https://db.invalid', SUPABASE_SERVICE_ROLE_KEY: 'fixture', INTERNAL_SERVICE_SECRET: 'fixture-secret',
  };
  vi.stubGlobal('Deno', {
    env: { get: (name: string) => env[name] },
    serve: (fn: typeof handler) => { handler = fn; },
  });
  waiting = [{ id: 'n1', campaign_id: 'c1', kind: 'submitted' }];
  db.from.mockReset().mockImplementation((table: string) => table === 'ad_notices'
    ? { update: () => ({ is: () => ({ select: async () => ({ data: waiting.splice(0), error: null }) }) }) }
    : { select: () => ({ in: async () => ({ data: [
      { id: 'c1', wallet_address: '0xabc', name: 'Coffee', total_budget_usd: '70', review_note: null },
    ] }) }) });
  await import(/* @vite-ignore */ entry);
});
afterEach(() => { vi.unstubAllGlobals(); });

it('hands each waiting review alert to the API once', async () => {
  const first = await ask({ action: 'notices' }, 'fixture-secret');
  expect(first.status).toBe(200);
  expect(await first.json()).toEqual({ ok: true, notices: [
    { id: 'n1', kind: 'submitted', wallet: '0xabc', name: 'Coffee', budgetUsd: 70, note: null },
  ] });
  expect(await (await ask({ action: 'notices' }, 'fixture-secret')).json()).toEqual({ ok: true, notices: [] });
});

it.each(['notices', 'app-check', 'app-credit'])('keeps %s closed to everyone but the API', async (action) => {
  expect((await ask({ action })).status).toBe(403);
  expect((await ask({ action }, 'wrong-secret!!')).status).toBe(403);
  expect(db.from).not.toHaveBeenCalled();
});
