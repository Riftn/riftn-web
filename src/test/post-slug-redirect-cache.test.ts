/**
 * /app/post/<number> 301s to the post's slug. Working that out rendered the
 * whole page first, so every numbered link (shares, notifications, pushes)
 * waited 300-600 ms before being told where to go. The answer is now held at
 * the edge and served before any rendering.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { postSlugCacheGet, postSlugCachePut } from '../../CLOUDFLARE_WORKER_SEO.js';

const WORKER = readFileSync(resolve(__dirname, '../../CLOUDFLARE_WORKER_SEO.js'), 'utf8');

function fakeCache() {
  const store = new Map<string, Response>();
  (globalThis as any).caches = {
    default: {
      match: async (req: Request) => store.get(req.url)?.clone(),
      put: async (req: Request, res: Response) => { store.set(req.url, res); },
    },
  };
  return store;
}

afterEach(() => { delete (globalThis as any).caches; });

describe('numbered post links', () => {
  it('remember the slug a number moved to', async () => {
    const store = fakeCache();
    const waits: Promise<unknown>[] = [];
    postSlugCachePut({ waitUntil: (p: Promise<unknown>) => waits.push(p) }, '9679', 'invite-your-friends');
    await Promise.all(waits);
    expect(store.size).toBe(1);
    expect(await postSlugCacheGet('9679')).toBe('invite-your-friends');
    expect(await postSlugCacheGet('9680')).toBeNull();
  });

  it('never hand back something that is not a slug', async () => {
    const store = fakeCache();
    store.set('https://riftn.com/__dh_post_slug/1', new Response('https://evil.example/'));
    store.set('https://riftn.com/__dh_post_slug/2', new Response('12345'));
    expect(await postSlugCacheGet('1')).toBeNull();
    expect(await postSlugCacheGet('2')).toBeNull();
  });

  it('work with no cache at all', async () => {
    expect(await postSlugCacheGet('9679')).toBeNull();
    expect(() => postSlugCachePut(undefined, '9679', 'x')).not.toThrow();
  });

  it('are answered before the page is rendered, for /post and /app/post only (never /newpost, whose number is not the post)', () => {
    const early = WORKER.indexOf('const numberedPost = pathname.match(');
    const render = WORKER.indexOf('const record = await fetchPostRecord(proxiedPostId);');
    expect(early).toBeGreaterThan(0);
    expect(early).toBeLessThan(render);
    expect(WORKER).toContain('const numberedPost = pathname.match(/^\\/(?:app\\/)?post\\/(\\d+)\\/?$/);');
  });
});
