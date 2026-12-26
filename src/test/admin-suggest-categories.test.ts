// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

let handle: (req: Request) => Promise<Response>;
let requests: Array<{ url: string; body: any }>;
let role: string;
let paid: () => Response;
const verdict = () => Response.json({ model: 'gpt-6-luna', choices: [{ message: { tool_calls: [{ function: {
  name: 'categorize_post', arguments: JSON.stringify({ categories: ['Science', 'Invented'], confidence: 0.9, reasoning: 'Lesson' }),
} }] } }] });
const ask = (body: unknown, token = 'Bearer panel-token') => handle(new Request('https://fixture.invalid/admin-suggest-categories', {
  method: 'POST', headers: token ? { Authorization: token } : {}, body: JSON.stringify(body),
}));
const post = { title: 'Science lesson', imageUrl: 'https://cdn.example/a.jpg', availableCategories: ['Science', 'Sports'] };

beforeEach(async () => {
  vi.resetModules(); requests = []; role = 'MODERATOR'; paid = verdict;
  const env: Record<string, string> = { SUPABASE_URL: 'https://fixture.invalid', SUPABASE_SERVICE_ROLE_KEY: 'fixture-service', OPENAI_API_KEY: 'fixture-openai', LOVABLE_API_KEY: 'fixture-lovable' };
  vi.stubGlobal('Deno', { env: { get: (name: string) => env[name] }, serve: () => {} });
  vi.stubGlobal('EdgeRuntime', { waitUntil: () => {} });
  for (const level of ['log', 'warn', 'error'] as const) vi.spyOn(console, level).mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    if (url.endsWith('/api/admin/me')) return Response.json({ admin: { _id: '1', role, isActive: true } });
    if (url.includes('/rpc/')) return new Response(null, { status: 204 });
    requests.push({ url, body: JSON.parse(String(init.body)) });
    return paid();
  }));
  handle = (await import('../../supabase/functions/admin-suggest-categories/index')).handle;
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('answers on the OpenAI account when no free model can, keeping only listed categories', async () => {
  const response = await ask(post);
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ categories: ['Science'], confidence: 0.9 });
  expect(requests).toHaveLength(1);
  expect(requests[0].url).toContain('api.openai.com');
  expect(requests[0].body).toMatchObject({ model: 'gpt-6-luna', reasoning_effort: 'none' });
});

it('refuses callers without an admin role before any model is asked', async () => {
  expect((await ask(post, '')).status).toBe(401);
  role = 'VIEWER';
  expect((await ask(post)).status).toBe(403);
  expect(requests).toHaveLength(0);
});

it('reports busy models as a retryable 503', async () => {
  paid = () => new Response('{"error":{"message":"quota"}}', { status: 429 });
  expect((await ask(post)).status).toBe(503);
});

it('needs a category list', async () => {
  expect((await ask({ title: 'x' })).status).toBe(400);
});
