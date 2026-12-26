/**
 * Pages used to wait on api.dehub.io before their first byte: 4 to 6 seconds
 * on /shorts, up to 2.8 s on a profile link far from London. edgeHeldRead
 * keeps those answers at the edge. These cover the four cases it promises:
 * fresh answers without asking, stale answers at once while it re-reads, a
 * cold read never holds a browser past its wait, and a failed read or a
 * short-lived "not there" is not kept.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { edgeHeldRead } from '../../CLOUDFLARE_WORKER_SEO.js';

type Stored = { body: string; at: string; expires: number };

function installCache() {
  const store = new Map<string, Stored>();
  (globalThis as { caches?: unknown }).caches = {
    default: {
      async match(key: Request) {
        const row = store.get(key.url);
        if (!row || row.expires <= Date.now()) return undefined;
        return new Response(row.body, { headers: { 'x-dh-read-at': row.at } });
      },
      async put(key: Request, resp: Response) {
        const keep = Number(/s-maxage=(\d+)/.exec(resp.headers.get('Cache-Control') || '')?.[1] || 0);
        store.set(key.url, { body: await resp.text(), at: resp.headers.get('x-dh-read-at') || '', expires: Date.now() + keep * 1000 });
      },
    },
  };
  return store;
}

function context() {
  const pending: Promise<unknown>[] = [];
  return { ctx: { waitUntil: (p: Promise<unknown>) => { pending.push(p); } }, settle: () => Promise.all(pending) };
}

describe('edgeHeldRead', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-30T12:00:00Z'));
    installCache();
  });
  afterEach(() => {
    vi.useRealTimers();
    delete (globalThis as { caches?: unknown }).caches;
  });

  it('asks once, then answers from the edge while fresh', async () => {
    const { ctx, settle } = context();
    const load = vi.fn(async () => ['a']);
    expect(await edgeHeldRead(ctx, 'feed:12:', load)).toEqual(['a']);
    await settle();
    vi.advanceTimersByTime(120_000);
    expect(await edgeHeldRead(ctx, 'feed:12:', load)).toEqual(['a']);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('answers a stale copy at once and re-reads behind it', async () => {
    const { ctx, settle } = context();
    let rows = ['old'];
    const load = vi.fn(async () => rows);
    await edgeHeldRead(ctx, 'feed:12:', load);
    await settle();
    rows = ['new'];
    vi.advanceTimersByTime(301_000);
    expect(await edgeHeldRead(ctx, 'feed:12:', load)).toEqual(['old']);
    await settle();
    expect(await edgeHeldRead(ctx, 'feed:12:', load)).toEqual(['new']);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('never holds a browser past its wait on a cold read, and keeps the answer for the next visit', async () => {
    const { ctx, settle } = context();
    const load = vi.fn(() => new Promise<string[]>((resolve) => setTimeout(() => resolve(['slow']), 5000)));
    const first = edgeHeldRead(ctx, 'feed:100:postType=video', load, { waitMs: 300 });
    await vi.advanceTimersByTimeAsync(300);
    expect(await first).toBeUndefined();
    await vi.advanceTimersByTimeAsync(5000);
    await settle();
    expect(await edgeHeldRead(ctx, 'feed:100:postType=video', load, { waitMs: 300 })).toEqual(['slow']);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('does not keep a read that failed', async () => {
    const { ctx, settle } = context();
    const load = vi.fn(async () => undefined as string[] | undefined);
    expect(await edgeHeldRead(ctx, 'feed:12:', load)).toBeUndefined();
    await settle();
    await edgeHeldRead(ctx, 'feed:12:', load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('rechecks "not there" after a minute instead of serving it stale', async () => {
    const { ctx, settle } = context();
    const hold = {
      freshSeconds: (there: boolean) => (there ? 600 : 60),
      keepSeconds: (there: boolean) => (there ? 86400 : 60),
    };
    let there = false;
    const load = vi.fn(async () => there);
    expect(await edgeHeldRead(ctx, 'profile:newname', load, hold)).toBe(false);
    await settle();
    there = true;
    vi.advanceTimersByTime(61_000);
    expect(await edgeHeldRead(ctx, 'profile:newname', load, hold)).toBe(true);
  });

  it('works with no edge cache at all', async () => {
    delete (globalThis as { caches?: unknown }).caches;
    const load = vi.fn(async () => ['a']);
    expect(await edgeHeldRead(undefined, 'feed:12:', load)).toEqual(['a']);
  });
});
