import { createClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sharedLock, readSessionQuickly } from '../quickSession';

const KEY = 'sb-db-auth-token';
const inAnHour = () => Math.floor(Date.now() / 1000) + 3600;
const session = (token: string, expires_at = inAnHour()) => ({ access_token: token, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at, user: { id: 'u' } });

/** A browser that is slow to hand its lock over: whoever asks is let in when `letIn` is called, one at a time. */
let line: (() => void)[] = [];
const letIn = async () => { for (let i = 0; i < 20; i++) { line.shift()?.(); await new Promise((resolve) => setTimeout(resolve)); } };
const locks = {
  held: Promise.resolve() as Promise<unknown>,
  request(_name: string, _options: unknown, run: (lock: object) => Promise<unknown>) {
    const turn = new Promise<void>((resolve) => line.push(resolve));
    const done = Promise.all([locks.held, turn]).then(() => run({}));
    locks.held = done.catch(() => {});
    return done;
  },
};

const asked: string[] = [];
async function client() {
  const db = createClient('https://db.example', 'anon', {
    auth: { storage: localStorage, storageKey: KEY, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false, lock: sharedLock },
    global: { fetch: async (_url, init) => { asked.push(new Headers(init?.headers).get('authorization')!); return new Response('[]', { headers: { 'content-type': 'application/json' } }); } },
  });
  readSessionQuickly(db, localStorage);
  await letIn();
  asked.length = 0;
  return db;
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

beforeEach(() => {
  line = [];
  locks.held = Promise.resolve();
  localStorage.clear();
  Object.defineProperty(navigator, 'locks', { configurable: true, value: locks });
});
afterEach(async () => { vi.restoreAllMocks(); await letIn(); Reflect.deleteProperty(navigator, 'locks'); });

describe('questions to the database', () => {
  it('leave at once with a sign-in that is good for a while', async () => {
    localStorage.setItem(KEY, JSON.stringify(session('mine')));
    const db = await client();
    void db.from('a').select().then(); void db.from('b').select().then(); void db.from('c').select().then();
    await settle();
    expect(asked).toEqual(['Bearer mine', 'Bearer mine', 'Bearer mine']);
    expect(line).toHaveLength(0);
  });

  it('leave at once when nobody is signed in', async () => {
    const db = await client();
    void db.from('a').select().then();
    await settle();
    expect(asked).toEqual(['Bearer anon']);
    expect((await db.auth.getSession()).data.session).toBeNull();
  });

  it('wait for a sign-in that is being changed, and go out as the new one', async () => {
    localStorage.setItem(KEY, JSON.stringify(session('old')));
    const db = await client();
    const jwt = ['{"alg":"HS256"}', JSON.stringify({ exp: inAnHour(), sub: 'u' }), 'x'].map((part) => btoa(part).replace(/=+$/, '')).join('.');
    vi.spyOn(db.auth, 'getUser');
    vi.stubGlobal('fetch', vi.fn());
    void db.auth.setSession({ access_token: jwt, refresh_token: 'r2' });
    void db.from('a').select().then();
    await settle();
    expect(asked.filter((token) => token === 'Bearer old')).toEqual([]);
    vi.unstubAllGlobals();
  });

  it('leave one that is about to run out to the library, which renews it', async () => {
    localStorage.setItem(KEY, JSON.stringify(session('fresh')));
    const db = await client();
    localStorage.setItem(KEY, JSON.stringify(session('stale', Math.floor(Date.now() / 1000) + 30)));
    void db.from('a').select().then();
    await settle();
    expect(asked).toEqual([]);
    expect(line).toHaveLength(1);
  });

  it('share one turn at the lock when they do need it, and still go one by one', async () => {
    const order: string[] = [];
    const step = (name: string) => sharedLock('l', -1, async () => { order.push(`${name} in`); await settle(); order.push(`${name} out`); return name; });
    const all = Promise.all([step('a'), step('b')]);
    await settle();
    expect(line).toHaveLength(1);
    line.shift()!();
    await settle();
    const late = step('c');
    expect(await all).toEqual(['a', 'b']);
    expect(await late).toBe('c');
    expect(order).toEqual(['a in', 'a out', 'b in', 'b out', 'c in', 'c out']);
    await settle();
    // Nobody is left: the next one asks again.
    void step('d');
    await settle();
    expect(line).toHaveLength(1);
  });

  it('tell everybody when one of them, or the lock itself, fails', async () => {
    const bad = sharedLock('l', -1, async () => { throw new Error('one'); });
    const good = sharedLock('l', -1, async () => 'fine');
    void letIn();
    await expect(bad).rejects.toThrow('one');
    await expect(good).resolves.toBe('fine');
    vi.spyOn(locks, 'request').mockRejectedValue(new Error('denied'));
    await expect(sharedLock('l', -1, async () => 1)).rejects.toThrow('denied');
    await expect(sharedLock('l', -1, async () => 1)).rejects.toThrow('denied');
  });

  it('take the lock over from a tab the phone froze', async () => {
    const timedOut = Object.assign(new Error('Lock timed out'), { name: 'AbortError' });
    const request = vi.spyOn(locks, 'request')
      .mockRejectedValueOnce(timedOut)
      .mockImplementationOnce(async (_name, _options, run) => run({}));
    await expect(sharedLock('l', -1, async () => 'mine')).resolves.toBe('mine');
    expect(request.mock.calls[1][1]).toEqual({ steal: true });
  });

  it('leave a saved sign-in they cannot read to the library', async () => {
    const db = await client();
    localStorage.setItem(KEY, '{broken');
    void db.auth.getSession().catch(() => {});
    await settle();
    expect(line).toHaveLength(1);
  });
});
