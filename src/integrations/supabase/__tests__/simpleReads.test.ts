import { describe, expect, it, vi } from 'vitest';
import { holdPageRead } from '@/lib/page-posts';
import { withSimpleAnonReads } from '../simpleReads';

const KEY = 'anon-key';
const BASE = 'https://x.supabase.co';

function setup() {
  const next = vi.fn(async (..._args: unknown[]) => new Response('[]'));
  return { next, fetchFn: withSimpleAnonReads(next, KEY) };
}

const anonHeaders = () => ({ apikey: KEY, Authorization: `Bearer ${KEY}`, 'X-Client-Info': 'supabase-js-web/2', Accept: 'application/json' });

describe('withSimpleAnonReads', () => {
  it('moves the key into the URL and drops custom headers on an anon table read', async () => {
    const { next, fetchFn } = setup();
    await fetchFn(`${BASE}/rest/v1/posts?select=id`, { method: 'GET', headers: { ...anonHeaders(), 'Accept-Profile': 'public' } });
    const [url, init] = next.mock.calls[0] as [string, RequestInit];
    expect(new URL(url).searchParams.get('apikey')).toBe(KEY);
    expect(new URL(url).searchParams.get('select')).toBe('id');
    expect([...new Headers(init.headers).keys()]).toEqual(['accept']);
  });

  it('takes the answer the page asked for before the app was there, once, and asks itself when that failed', async () => {
    const { next, fetchFn } = setup();
    const url = `${BASE}/rest/v1/community_members?select=*&community_id=eq.c1`;
    const early = vi.fn(async () => new Response('[1]'));
    vi.stubGlobal('fetch', early);
    await expect(holdPageRead(`${url}&apikey=${KEY}`)).resolves.toEqual([1]);
    expect(await (await fetchFn(url, { headers: anonHeaders() })).json()).toEqual([1]);
    expect(next).not.toHaveBeenCalled();
    await fetchFn(url, { headers: anonHeaders() });
    expect(next).toHaveBeenCalledTimes(1);
    early.mockResolvedValueOnce(new Response('', { status: 503 }));
    await expect(holdPageRead(`${url}&apikey=${KEY}`)).resolves.toBeNull();
    expect(await (await fetchFn(url, { headers: anonHeaders() })).json()).toEqual([]);
    expect(next).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });

  it('leaves a signed-in read alone', async () => {
    const { next, fetchFn } = setup();
    const init = { headers: { ...anonHeaders(), Authorization: 'Bearer user-jwt' } };
    await fetchFn(`${BASE}/rest/v1/posts`, init);
    expect(next).toHaveBeenCalledWith(`${BASE}/rest/v1/posts`, init);
  });

  it('leaves reads that still need a preflight alone', async () => {
    const { next, fetchFn } = setup();
    const init = { headers: { ...anonHeaders(), Prefer: 'count=exact' } };
    await fetchFn(`${BASE}/rest/v1/posts`, init);
    expect(next).toHaveBeenCalledWith(`${BASE}/rest/v1/posts`, init);
  });

  it('sends a function that only reads the same way', async () => {
    const { next, fetchFn } = setup();
    await fetchFn(`${BASE}/rest/v1/rpc/fn?p_since=2026-12-18T00%3A00%3A00.000Z`, { headers: anonHeaders() });
    expect(next.mock.calls[0][0]).toBe(`${BASE}/rest/v1/rpc/fn?p_since=2026-12-18T00%3A00%3A00.000Z&apikey=${KEY}`);
  });

  it('leaves writes, rpc, functions and storage alone', async () => {
    const { next, fetchFn } = setup();
    const calls: [string, RequestInit][] = [
      [`${BASE}/rest/v1/posts`, { method: 'POST', body: '{}', headers: anonHeaders() }],
      [`${BASE}/rest/v1/rpc/fn`, { method: 'POST', body: '{}', headers: anonHeaders() }],
      [`${BASE}/functions/v1/fn`, { headers: anonHeaders() }],
      [`${BASE}/storage/v1/object/x`, { headers: anonHeaders() }],
    ];
    for (const [u, i] of calls) await fetchFn(u, i);
    calls.forEach(([u, i], n) => expect(next.mock.calls[n]).toEqual([u, i]));
  });
});
