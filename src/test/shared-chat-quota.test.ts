// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

it('parks a project-wide billing refusal across fresh instances and permits a recovery probe', async () => {
  const env: Record<string, string> = {
    SUPABASE_URL: 'https://db.invalid', SUPABASE_SERVICE_ROLE_KEY: 'test',
    GEMINI_API_KEY: 'test', OPENAI_API_KEY: 'test',
  };
  vi.stubGlobal('Deno', { env: { get: (name: string) => env[name] } });
  vi.stubGlobal('EdgeRuntime', { waitUntil: () => {} });
  const finishes: Array<Record<string, unknown>> = [];
  let googleCalls = 0;
  let blocked = false;
  let probe = false;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    if (url.endsWith('claim_provider_attempt')) {
      return Response.json({ allowed: !blocked, probe });
    }
    if (url.endsWith('finish_provider_attempt')) {
      const body = JSON.parse(String(init.body));
      finishes.push(body);
      blocked = body.p_cooldown_seconds > 0;
      return new Response(null, { status: 204 });
    }
    if (url.includes('/rpc/')) return new Response(null, { status: 204 });
    if (url.includes('googleapis.com') && ++googleCalls === 1) return new Response(null, { status: 402 });
    return Response.json({ choices: [{ message: { content: 'ok' } }], usage: { prompt_tokens: 1, completion_tokens: 1 } });
  }));
  async function freshRequest() {
    vi.resetModules();
    const { aiChat } = await import('../../supabase/functions/_shared/ai-chat');
    const response = await aiChat({ model: 'google/gemini-2.5-pro', messages: [{ role: 'user', content: 'hello' }] }, { noFree: true });
    expect(response.ok).toBe(true);
  }
  await freshRequest();
  await freshRequest();
  expect(googleCalls).toBe(1);
  expect(finishes).toEqual([expect.objectContaining({ p_provider: 'chat:google:project', p_cooldown_seconds: 3600 })]);
  blocked = false;
  probe = true;
  await freshRequest();
  expect(googleCalls).toBe(2);
  expect(finishes[1]).toMatchObject({ p_probe: true, p_cooldown_seconds: 0 });
});
