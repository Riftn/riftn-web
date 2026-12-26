import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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
  runInNewContext(readFileSync('public/sw.js', 'utf8'), { self, caches, fetch, Response, URL, URLSearchParams, Promise, setTimeout, clearTimeout, TransformStream, TextEncoder });
  const waits: Promise<unknown>[] = [];
  const visit = (path: string, preloadResponse?: Promise<Response | undefined>, cache = 'default') => {
    let answer!: Promise<Response>;
    handlers.fetch({
      request: { method: 'GET', mode: 'navigate', cache, url: 'https://riftn.com' + path }, preloadResponse,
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

describe('Home from the phone\'s own memory', () => {
  const later = <T,>(value: T | Error, ms = 400) => new Promise<T>((resolve, reject) => setTimeout(() => value instanceof Error ? reject(value) : resolve(value), ms));
  const kept = async () => (await sw.caches.match('/home-start'))?.text();
  beforeEach(async () => { await (await sw.caches.open('riftn-home-start')).put('/home-start', new Response('last posts, ')); });

  it('goes ahead of a page that is late, once', async () => {
    expect(await sw.visit('/', later(page('the page')))).toBe('last posts, the page');
    expect(await kept()).toBeUndefined();
    expect(await sw.visit('/app', later(page('the page')))).toBe('the page');
    await Promise.all(sw.waits);
    expect(await sw.visit('/', Promise.reject(new TypeError('offline')))).toBe('the page');
  });

  it('is left alone when the page is there in no time', async () => {
    expect(await sw.visit('/', Promise.resolve(page('the page')))).toBe('the page');
    expect(await kept()).toBe('last posts, ');
  });

  it('is only for opening Home, not for another page, a filter or a reload', async () => {
    for (const [path, cache] of [['/post/1'], ['/?tab=live'], ['/', 'no-cache'], ['/', 'force-cache']]) expect(await sw.visit(path, later(page('the page')), cache)).toBe('the page');
    expect(await kept()).toBe('last posts, ');
  });

  it('is followed by the last page when the line breaks', async () => {
    await sw.visit('/ann', Promise.resolve(page('the last page')));
    expect(await sw.visit('/', later<Response>(new TypeError('offline')))).toBe('last posts, the last page');
  });

  it('makes room for an answer that is not our page', async () => {
    expect(await sw.visit('/', later(page('are you a person?', 403)))).toBe('last posts, <script>location.reload()</script>');
  });

  it('does not wait for ever when there is no line and no last page either', async () => {
    sw.fetch.mockRejectedValueOnce(new TypeError('offline'));
    expect(await sw.visit('/', later<Response>(new TypeError('offline')))).toBe('last posts, <script>location.reload()</script>');
  });
});
