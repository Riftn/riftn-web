// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEHUB_PLATFORM_KNOWLEDGE } from '../../supabase/functions/_shared/dehub-platform-knowledge';
import { priceOf, tokensCostUsd } from '../../supabase/functions/_shared/model-prices';
import { splitGuide } from '../../supabase/functions/general-ai-chat/guide';

declare global { var Deno: { env: { get: (name: string) => string | undefined } }; }

let spent: Record<string, unknown>[] | null;
let env: Record<string, string>;
let answer: (who: 'house' | 'responses' | 'chat' | 'free', body: any) => Response;
let asked: Array<{ who: string; body: any }>;

const chat = (model: string, message: Record<string, unknown> = { content: 'answer' }) =>
  Response.json({ model, choices: [{ message, finish_reason: message.tool_calls ? 'tool_calls' : 'stop' }], usage: { prompt_tokens: 5, completion_tokens: 3 } });
const responses = (output: unknown[]) => Response.json({ model: 'gpt-6.2-sol', status: 'completed', output, usage: { input_tokens: 5, output_tokens: 3 } });
const saying = (text: string) => ({ type: 'message', content: [{ type: 'output_text', text }] });
const strongCost = (usd: number) => [{ provider: 'openai', served_model: 'gpt-6.2-sol', attempts: 1, input_tokens: 0, output_tokens: usd * 1e5, cached_tokens: 0 }];
const no = (status: number) => new Response('{"error":{"message":"no"}}', { status });
const tools = [{ type: 'function', function: { name: 'web_search', description: 'Search', parameters: { type: 'object', properties: {} } } }];
const call = { signal: new AbortController().signal, feature: 'assistant-public-chat', publicContent: true };
const body = { model: 'assistant/strong', max_completion_tokens: 700, messages: [{ role: 'system', content: 'rules' }, { role: 'system', content: 'now' }, { role: 'user', content: 'hi' }] };

const ask = async (request: Record<string, unknown> = body) => {
  const { assistantCompletion } = await import('../../supabase/functions/_shared/assistant-models');
  return assistantCompletion(request, call);
};
const who = () => asked.map((a) => a.who);

beforeEach(() => {
  vi.resetModules();
  asked = []; spent = [];
  env = { SUPABASE_URL: 'https://fixture.invalid', SUPABASE_SERVICE_ROLE_KEY: 'k', OPENAI_API_KEY: 'k', GROQ_API_KEY: 'k', ASSISTANT_SERVICE_SECRET: 's' };
  answer = (from, request) => from === 'responses' ? responses([saying('answer')]) : chat(request.model ?? 'house-strong');
  vi.stubGlobal('Deno', { env: { get: (name: string) => env[name] } });
  vi.stubGlobal('EdgeRuntime', { waitUntil: () => {} });
  for (const level of ['log', 'warn', 'error'] as const) vi.spyOn(console, level).mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn(async (input: string, init: RequestInit = {}) => {
    const url = String(input);
    if (url.includes('/rpc/claim_provider_attempt')) return Response.json({ allowed: true });
    if (url.includes('/rpc/')) return new Response(null, { status: 204 });
    if (url.includes('/ai_provider_usage_daily')) return spent ? Response.json(spent) : no(500);
    if (url.endsWith('/tools') || !init.body) return Response.json({ tools: [] });
    const request = JSON.parse(String(init.body));
    const from = url.endsWith('/assistant/complete') ? 'house' : url.endsWith('/v1/responses') ? 'responses' : url.includes('openai.com/v1/chat') ? 'chat' : 'free';
    asked.push({ who: from, body: request });
    return answer(from, request);
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('who answers', () => {
  it('asks our own API first, with the size and without the sentinel name', async () => {
    expect((await (await ask()).json()).choices[0].message.content).toBe('answer');
    expect(who()).toEqual(['house']);
    expect(asked[0].body).toMatchObject({ strong: true, messages: body.messages });
    expect(asked[0].body).not.toHaveProperty('model');
  });

  it('goes to OpenAI without it, and leaves a service without credit alone for a while', async () => {
    answer = (from) => from === 'house' ? no(402) : responses([saying('answer')]);
    await ask(); await ask();
    expect(who()).toEqual(['house', 'responses', 'responses']);
  });

  it('asks the free tiers when nobody can be paid, in words they all understand', async () => {
    answer = (from, request) => from === 'free' ? chat(request.model) : no(from === 'house' ? 503 : 429);
    expect((await ask({ ...body, tools, tool_choice: 'none' })).ok).toBe(true);
    expect(who()).toEqual(['house', 'responses', 'free']);
    expect(asked[2].body.messages[0]).toEqual({ role: 'system', content: 'rules\n\nnow' });
    expect(asked[2].body.tools).toBeUndefined();
  });

  it('survives a provider that cannot be reached', async () => {
    answer = (from, request) => { if (from === 'house') throw new TypeError('network'); return from === 'responses' ? no(500) : chat(request.model); };
    await ask();
    expect(who()).toEqual(['house', 'responses', 'chat']);
    expect(asked[2].body.model).toBe('gpt-6-luna');
  });
});

describe('the daily limit', () => {
  it.each([
    [3.9, ['house'], true],
    [4.1, ['house'], false],
    [6, ['free'], undefined],
  ])('after $%s today', async (usd, order, strong) => {
    spent = strongCost(usd as number);
    await ask();
    expect(who()).toEqual(order);
    expect(asked[0].body.strong).toBe(strong);
  });

  it('allows only the small model when the counters cannot be read', async () => {
    spent = null;
    await ask();
    expect(asked[0].body.strong).toBe(false);
  });

  it('counts cached text at its own price', () => {
    expect(tokensCostUsd(priceOf('openai/gpt-6.2-sol-2026-12-01')!, { input_tokens: 1e6, cached_tokens: 9e5, output_tokens: 0 })).toBeCloseTo(0.29);
  });
});

it.each([undefined, 'https://api.dehub.io', 'https://api.dehub.io/', 'https://api.dehub.io/api', 'https://api.dehub.io/api/'])('finds our API whatever the setting looks like: %s', async (setting) => {
  const { apiBase } = await import('../../supabase/functions/_shared/api-base');
  expect(apiBase(setting)).toBe('https://api.dehub.io/api');
});

it('hands the strong model its own turn back untouched and keeps the tools listed on the last round', async () => {
  delete env.ASSISTANT_SERVICE_SECRET;
  const turn = [{ type: 'reasoning', id: 'r1', encrypted_content: 'x' }, { type: 'function_call', call_id: 'c1', name: 'web_search', arguments: '{"query":"btc"}' }];
  answer = () => asked.length === 1 ? responses(turn) : responses([saying('97K')]);
  const { runAgentLoop } = await import('../../supabase/functions/_shared/assistant-agent');
  const result = await runAgentLoop({
    messages: [{ role: 'user', content: 'btc?' }], systemPrompt: 'rules', livePrompt: 'now', feature: 'assistant-public-chat', publicContent: true,
    surface: 'chat', userToken: null, lovableApiKey: '', model: 'assistant/strong', maxRounds: 2,
  });
  expect(result.text).toBe('97K');
  expect(asked[0].body.input.slice(0, 2)).toEqual([{ role: 'system', content: 'rules' }, { role: 'system', content: 'now' }]);
  expect(asked[1].body.input.slice(3, 5)).toEqual(turn);
  expect(asked[1].body.input[5]).toMatchObject({ type: 'function_call_output', call_id: 'c1' });
  expect(asked[1].body.tools).toEqual(asked[0].body.tools);
  expect(asked[1].body.tool_choice).toBe('none');
});

describe('help texts by topic', () => {
  const guide = splitGuide(DEHUB_PLATFORM_KNOWLEDGE);

  it('loses nothing and leaves most of it out of the instructions', () => {
    const all = Object.values(guide.topics).join('\n') + guide.opening;
    for (const line of DEHUB_PLATFORM_KNOWLEDGE.split('\n').filter((l) => l.startsWith('- '))) expect(all).toContain(line.trim());
    expect(guide.opening.length).toBeLessThan(DEHUB_PLATFORM_KNOWLEDGE.length / 4);
    expect(Object.keys(guide.topics).some((topic) => topic.startsWith('CHECKED RULES'))).toBe(true);
  });

  it('opens the topics asked for and names them when one does not exist', async () => {
    const { readGuide } = await import('../../supabase/functions/_shared/assistant-agent');
    const topic = Object.keys(guide.topics)[0];
    expect(readGuide(guide.topics, [topic])).toEqual({ text: guide.topics[topic] });
    expect(readGuide(guide.topics, ['toString'])).toMatchObject({ error: 'No such topic' });
  });
});
