// @vitest-environment node
/** The free voice tools: whose voice, which language, and how many runs a day. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const checkRateLimit = vi.fn();
const from = vi.fn();
vi.mock('../../supabase/functions/_shared/auth.ts', () => ({
  corsHeaders: {},
  callerIp: () => '203.0.113.7',
  serviceClient: () => ({ from }),
  jsonResponse: (body: unknown, status = 200) => Response.json(body, { status }),
  guardPaidEndpoint: vi.fn(async () => ({ ok: true, wallet: '0xme' })),
  rateLimitByIp: vi.fn(async () => null),
  checkRateLimit: (...args: unknown[]) => checkRateLimit(...args),
}));
const userProviderKey = vi.fn();
vi.mock('../../supabase/functions/_shared/byok.ts', () => ({ userProviderKey: (...args: unknown[]) => userProviderKey(...args) }));
vi.mock('../../supabase/functions/_shared/generation-terminal.ts', () => ({ refundJournalledGeneration: vi.fn(), transitionGeneration: vi.fn() }));

const TOOL = { kind: 'tool' as const, modelId: 'elevenlabs-dialogue', actionType: 'elevenlabs-dialogue', rateLimit: { limit: 40, windowMs: 1 }, free: true, freePerDay: 2, ownKeyProvider: 'elevenlabs' };
const request = () => new Request('https://edge.test/tool', { method: 'POST', body: '{}' });

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('Deno', { env: { get: () => 'test' } });
  checkRateLimit.mockReset().mockResolvedValue({ allowed: true });
  userProviderKey.mockReset().mockResolvedValue(null);
  from.mockReset();
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('counts a free run for the account and for the connection it came from', async () => {
  const { chargeForJob } = await import('../../supabase/functions/_shared/ai-payment-guard');
  expect((await chargeForJob(request(), TOOL)).ok).toBe(true);
  expect(checkRateLimit.mock.calls.map((c) => [c[1], c[2], c[3].limit])).toEqual([
    ['0xme', 'elevenlabs-dialogue-day', 2],
    ['ip:203.0.113.7', 'elevenlabs-dialogue-day', 6],
  ]);
});
it('says so when the day is used up', async () => {
  checkRateLimit.mockImplementation(async (_db: unknown, bucket: string) => ({ allowed: bucket !== '0xme' }));
  const { chargeForJob } = await import('../../supabase/functions/_shared/ai-payment-guard');
  const charged = await chargeForJob(request(), TOOL);
  expect(charged.ok).toBe(false);
  if (!charged.ok) {
    expect(charged.response.status).toBe(429);
    expect(await charged.response.json()).toMatchObject({ code: 'DAILY_LIMIT' });
  }
});
it('takes nothing from the day when the creator pays with their own key', async () => {
  userProviderKey.mockResolvedValue('own');
  const { chargeForJob } = await import('../../supabase/functions/_shared/ai-payment-guard');
  expect(await chargeForJob(request(), TOOL)).toMatchObject({ ok: true, ownKey: 'own' });
  expect(checkRateLimit).not.toHaveBeenCalled();
});
it('counts long speech by the thousand characters', async () => {
  const { freeAllowanceSpent } = await import('../../supabase/functions/_shared/free-allowance');
  expect(await freeAllowanceSpent(request(), '0xme', 'elevenlabs-tts', 200, 3)).toBeNull();
  expect(checkRateLimit).toHaveBeenCalledTimes(6);
});
it('asks the register about real voice ids only', async () => {
  const { refuseForeignVoice } = await import('../../supabase/functions/_shared/voice-ownership');
  for (const id of ['../voices', 'JBFqnCBsd6RMkjVDRZzb/with-timestamps', 'JBFqnCBsd6RMkjVDRZzb?x=1', 'short']) {
    expect((await refuseForeignVoice([id], '0xme'))?.status).toBe(403);
  }
  expect(from).not.toHaveBeenCalled();
  from.mockReturnValue({ select: () => ({ in: async () => ({ data: [], error: null }) }) });
  expect(await refuseForeignVoice(['JBFqnCBsd6RMkjVDRZzb'], '0xme')).toBeNull();
});
it('collects a dub only under a language code', async () => {
  let handler!: (request: Request) => Promise<Response>;
  vi.stubGlobal('Deno', { env: { get: () => 'test' }, serve: (value: typeof handler) => { handler = value; } });
  from.mockReturnValue({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { wallet_address: '0xme' }, error: null }) }) }) });
  const upstream = vi.fn(async () => new Response(new Uint8Array([1])));
  vi.stubGlobal('fetch', upstream);
  const path = '../../supabase/functions/elevenlabs-dub/index.ts';
  await import(/* @vite-ignore */ path);
  const collect = (targetLang: string) => handler(new Request('https://edge.test/dub', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'result', dubbingId: 'mine', targetLang }) }));
  for (const lang of ['../../../voices', 'en/../x', 'en?x=1', 'english please']) expect((await collect(lang)).status).toBe(400);
  expect(upstream).not.toHaveBeenCalled();
  for (const lang of ['en', 'fil', 'pt-br', 'zh-CN']) expect((await collect(lang)).status).toBe(200);
  expect(upstream).toHaveBeenLastCalledWith('https://api.elevenlabs.io/v1/dubbing/mine/audio/zh-CN', expect.anything());
});
