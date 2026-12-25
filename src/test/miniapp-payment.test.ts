// @vitest-environment node
/** A mini app payment counts only for the person who sent it, right after they sent it. */
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';

const ME = `0x${'a'.repeat(40)}`;
const SOMEBODY = `0x${'b'.repeat(40)}`;
const OWNER = `0x${'c'.repeat(40)}`;
const HASH = `0x${'1'.repeat(64)}`;
const insert = vi.fn(async () => ({ error: null }));
const row = (data: unknown) => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data }) }) }), insert });
const from = vi.fn((table: string) => table === 'miniapp_apps'
  ? row({ id: 'app', slug: 'game', domain: 'game.test', name: 'Game', owner_wallet: OWNER, submitted_by: OWNER, status: 'live', manifest: null })
  : row(null));
vi.mock('../../supabase/functions/_shared/auth.ts', () => ({
  jsonResponse: (body: unknown, status = 200) => Response.json(body, { status }),
  requireDeHubAuth: async () => ({ ok: true, wallet: ME }),
  checkRateLimit: async () => ({ allowed: true }),
  serviceClient: () => ({ from }),
}));
vi.mock('../../supabase/functions/_shared/miniapp-jwt.ts', () => ({ signMiniAppToken: async () => 'receipt' }));
vi.mock('../../supabase/functions/_shared/miniapp-webhook.ts', () => ({ deliverWebhook: async () => {} }));

let handler: (request: Request) => Promise<Response>;
let sender = ME;
let minedAt = 0;
const topic = (address: string) => `0x${address.slice(2).padStart(64, '0')}`;
beforeAll(async () => {
  vi.stubGlobal('Deno', { serve: (value: typeof handler) => { handler = value; }, env: { get: () => 'test' } });
  const path = '../../supabase/functions/miniapp-user/index.ts';
  await import(/* @vite-ignore */ path);
});
beforeEach(() => {
  sender = ME;
  minedAt = Date.now() / 1000 - 60;
  insert.mockClear();
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
    const { method } = JSON.parse(String(init.body));
    return Response.json({ result: method === 'eth_getBlockByNumber' ? { timestamp: `0x${Math.floor(minedAt).toString(16)}` } : {
      status: '0x1', blockNumber: '0x10',
      logs: [{
        address: '0xD20ab1015f6a2De4a6FdDEbAB270113F689c2F7c', data: `0x${(50n * 10n ** 18n).toString(16)}`,
        topics: ['0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef', topic(sender), topic(OWNER)],
      }],
    } });
  }));
});
afterAll(() => vi.unstubAllGlobals());
const report = () => handler(new Request('https://edge.test/miniapp-user', { method: 'POST', body: JSON.stringify({ action: 'payment', slug: 'game', txHash: HASH, chainId: 8453, amount: 50 }) }));

it('records the payer\'s own fresh transfer', async () => {
  expect(await (await report()).json()).toMatchObject({ amount: 50, receipt: 'receipt' });
  expect(insert).toHaveBeenCalledWith(expect.objectContaining({ payer_wallet: ME, payer_account: ME, amount_dhb: 50 }));
});
it('does not take a transfer somebody else sent', async () => {
  sender = SOMEBODY;
  expect((await report()).status).toBe(422);
  expect(insert).not.toHaveBeenCalled();
});
it('does not take a transfer from last month', async () => {
  minedAt = Date.now() / 1000 - 30 * 24 * 3600;
  expect((await report()).status).toBe(422);
  expect(insert).not.toHaveBeenCalled();
});
