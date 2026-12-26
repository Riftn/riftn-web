import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { beforeEach, expect, it, vi } from 'vitest';

type Handler = (event: Record<string, unknown>) => void;

/** public/sw.js on its own, with just enough of the browser around it. */
function worker() {
  const handlers: Record<string, Handler> = {};
  const stores = new Map<string, Map<string, Response>>();
  const open = async (name: string) => {
    const store = stores.get(name) ?? stores.set(name, new Map()).get(name)!;
    return { put: async (key: string, res: Response) => void store.set(key, res), match: async (key: string) => store.get(key)?.clone(), delete: async (key: string) => store.delete(key), add: async () => {} };
  };
  const caches = {
    open, keys: async () => [...stores.keys()], delete: async (name: string) => stores.delete(name),
    match: async (key: string) => [...stores.values()].map(store => store.get(key)?.clone()).find(Boolean),
  };
  const enable = vi.fn(async () => {});
  const fetch = vi.fn(async () => page('asked by the worker'));
  const self = {
    addEventListener: (type: string, fn: Handler) => { handlers[type] = fn; }, location: { origin: 'https://riftn.com' },
    skipWaiting() {}, clients: { claim: async () => {} }, registration: { navigationPreload: { enable } },
  };
  runInNewContext(readFileSync('public/sw.js', 'utf8'), { self, caches, fetch, Response, URL, URLSearchParams, Promise, setTimeout, clearTimeout });
  const waits: Promise<unknown>[] = [];
  const visit = (path: string, preloadResponse?: Promise<Response | undefined>) => {
    let answer!: Promise<Response>;
    handlers.fetch({
      request: { method: 'GET', mode: 'navigate', cache: 'default', url: 'https://riftn.com' + path }, preloadResponse,
      respondWith: (res: Promise<Response>) => { answer = Promise.resolve(res); }, waitUntil: (work: Promise<unknown>) => { waits.push(work); },
    });
    return answer.then(res => res.text());
  };
  const start = async () => { let done!: Promise<unknown>; handlers.activate({ waitUntil: (work: Promise<unknown>) => { done = work; } }); await done; };
  return { visit, start, enable, fetch, caches, waits };
}

/** A page as the site sends it. `type` is read-only on a Response made by hand. */
function page(text: string, status = 200) {
  const res = new Response(text, { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  const typed = (r: Response): Response => Object.defineProperties(r, { type: { value: 'basic' }, clone: { value: () => typed(Response.prototype.clone.call(r)) } });
  return typed(res);
}

let sw: ReturnType<typeof worker>;
beforeEach(() => { sw = worker(); });

it('has the page asked for while it is still starting, and takes that answer', async () => {
  await sw.start();
  expect(sw.enable).toHaveBeenCalledOnce();
  expect(await sw.visit('/', Promise.resolve(page('asked meanwhile')))).toBe('asked meanwhile');
  expect(sw.fetch).not.toHaveBeenCalled();
});

it('asks itself where the browser does not', async () => {
  expect(await sw.visit('/')).toBe('asked by the worker');
  expect(await sw.visit('/', Promise.resolve(undefined))).toBe('asked by the worker');
});

it('has the last page for when there is no connection, never an error page', async () => {
  await sw.visit('/ann', Promise.resolve(page('the last page')));
  await sw.visit('/', Promise.resolve(page('broken', 500)));
  expect(await sw.visit('/', Promise.reject(new TypeError('offline')))).toBe('the last page');
  sw.fetch.mockRejectedValueOnce(new TypeError('offline'));
  expect(await sw.visit('/post/1')).toBe('the last page');
});
