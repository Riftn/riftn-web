// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

declare global { var Deno: { env: { get: (name: string) => string | undefined } }; }

let env: Record<string, string>;
let provider: (url: string, body: any) => Promise<Response>;
let requests: Array<{ url: string; body: any; headers: Headers }>;
const completed = (model: string) =>
  Response.json({ model, choices: [{ message: { content: 'answer' } }], usage: { prompt_tokens: 5, completion_tokens: 3 } });
const body = {
  model: 'openai/chat',
  max_completion_tokens: 700,
  messages: [
    { role: 'user', content: 'btc price?' },
    { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'web_search', arguments: '{}' } }] },
    { role: 'tool', tool_call_id: 'c1', name: 'web_search', content: '{"result":"$97K"}' },
  ],
};

beforeEach(() => {
  vi.resetModules(); requests = [];
  env = { SUPABASE_URL: 'https://fixture.invalid', SUPABASE_SERVICE_ROLE_KEY: 'fixture-service-key', OPENAI_API_KEY: 'fixture-openai-key' };
  vi.stubGlobal('Deno', { env: { get: (name: string) => env[name] } });
  vi.stubGlobal('EdgeRuntime', { waitUntil: () => {} });
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  provider = async (_url, request) => completed(request.model);
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    if (url.includes('/rpc/')) return new Response(null, { status: 204 });
    const request = JSON.parse(String(init.body));
    requests.push({ url, body: request, headers: new Headers(init.headers) });
    return provider(url, request);
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('answers the room bot on OpenAI with clean tool messages and a reasoning budget', async () => {
  const { postCompletion } = await import('../../supabase/functions/_shared/assistant-agent');
  const response = await postCompletion(body, 'fixture-gateway-key', new AbortController().signal);
  expect((await response.json()).choices[0].message.content).toBe('answer');
  expect(requests).toHaveLength(1);
  expect(requests[0].url).toBe('https://api.openai.com/v1/chat/completions');
  expect(requests[0].headers.get('authorization')).toBe('Bearer fixture-openai-key');
  expect(requests[0].body.model).toBe('gpt-6.1-sol');
  expect(requests[0].body.reasoning_effort).toBe('low');
  expect(requests[0].body.max_completion_tokens).toBe(2000);
  expect(requests[0].body.messages[2]).toEqual({ role: 'tool', tool_call_id: 'c1', content: '{"result":"$97K"}' });
});

it('asks a model that takes tools here when the round carries tools', async () => {
  const { postCompletion } = await import('../../supabase/functions/_shared/assistant-agent');
  const tools = [{ type: 'function', function: { name: 'web_search', parameters: { type: 'object', properties: {} } } }];
  await postCompletion({ ...body, tools }, 'fixture-gateway-key', new AbortController().signal);
  expect(requests.map(r => r.body.model)).toEqual(['gpt-5.5']);
  expect(requests[0].body).not.toHaveProperty('reasoning_effort');
  expect(requests[0].body.tools).toEqual(tools);
});

it('skips a model the account cannot use and keeps going down the ladder', async () => {
  provider = async (_url, request) => request.model === 'gpt-6.1-sol'
    ? Response.json({ error: { code: 'model_not_found' } }, { status: 404 })
    : completed(request.model);
  const { postCompletion } = await import('../../supabase/functions/_shared/assistant-agent');
  await postCompletion(body, 'fixture-gateway-key', new AbortController().signal);
  expect(requests.map(r => r.body.model)).toEqual(['gpt-6.1-sol', 'gpt-5.5']);
});

it('falls back to Pro on the Gemini key, never the free tiers or Lovable, when OpenAI is unavailable', async () => {
  delete env.OPENAI_API_KEY;
  env.GROQ_API_KEY = 'fixture-groq-key';
  env.GEMINI_API_KEY = 'fixture-google-key';
  const { postCompletion } = await import('../../supabase/functions/_shared/assistant-agent');
  await postCompletion(body, 'fixture-gateway-key', new AbortController().signal);
  expect(requests.some(r => r.url.includes('openai.com'))).toBe(false);
  expect(requests.some(r => r.url.includes('groq.com'))).toBe(false);
  expect(requests.some(r => r.url.includes('lovable'))).toBe(false);
  expect(requests.at(-1)?.url).toContain('googleapis');
  expect(requests.at(-1)?.body.model).toBe('gemini-2.5-pro');
});

it('reads the model ladder from CHAT_OPENAI_MODELS', async () => {
  const { chatModelLadder } = await import('../../supabase/functions/_shared/openai-chat');
  expect(chatModelLadder(k => (k === 'CHAT_OPENAI_MODELS' ? 'gpt-5.5, gpt-5.4' : undefined))).toEqual(['gpt-5.5', 'gpt-5.4']);
  expect(chatModelLadder(() => undefined)[0]).toBe('gpt-6.1-sol');
});
