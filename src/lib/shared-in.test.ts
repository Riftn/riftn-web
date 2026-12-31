import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  forgetSharedIn, groupCanTake, handOverShare, isBareShareUrl, keepShareLink, onShareHandedOver, postCanTake, readSharedIn, sharedWords, shareLinkWords, takeShareFor,
} from './shared-in';

/** Just enough of the browser's Cache Storage for a put on one side and a match on the other. */
function fakeCaches() {
  const stores = new Map<string, Map<string, Response>>();
  return {
    open: async (name: string) => {
      const store = stores.get(name) ?? stores.set(name, new Map()).get(name)!;
      return {
        put: async (key: string, res: Response) => { store.set(key, res); },
        match: async (key: string) => store.get(key)?.clone(),
        add: async () => {},
      };
    },
    delete: async (name: string) => stores.delete(name),
    keys: async () => [...stores.keys()],
    match: async () => undefined,
  };
}

/** jsdom's File is not one Node's Response can read, so the copy is kept as it came. */
function kept(body: File | string) {
  const copy = { clone: () => copy, blob: async () => body, json: async () => JSON.parse(String(body)) };
  return copy as unknown as Response;
}

type Handler = (event: unknown) => void;
function worker(cacheStorage: ReturnType<typeof fakeCaches>) {
  const handlers: Record<string, Handler> = {};
  const self = { addEventListener: (type: string, fn: Handler) => { handlers[type] = fn; }, location: { origin: 'https://riftn.com' }, skipWaiting() {}, clients: { claim: async () => {} } };
  runInNewContext(readFileSync('public/sw.js', 'utf8'), {
    self, caches: cacheStorage, Response: Object.assign(function R(body: File | string) { return kept(body); }, { redirect: (url: string, status: number) => ({ url, status }) }),
    URL, URLSearchParams, JSON, Date, String, setTimeout, clearTimeout,
  });
  return handlers;
}

async function share(handlers: Record<string, Handler>, fields: [string, string | File][]) {
  let answer: Promise<{ url: string; status: number }> | undefined;
  handlers.fetch({
    request: { method: 'POST', url: 'https://riftn.com/app/share-in', formData: async () => ({
      get: (key: string) => fields.find(([k]) => k === key)?.[1] ?? null,
      getAll: (key: string) => fields.filter(([k]) => k === key).map(([, v]) => v),
    }) },
    respondWith: (value: typeof answer) => { answer = value; },
  });
  return answer;
}

describe('something shared from the phone into the installed site', () => {
  let store: ReturnType<typeof fakeCaches>;
  beforeEach(() => { store = fakeCaches(); vi.stubGlobal('caches', store); });

  it('is kept by the worker, opened by the page, and gone once read', async () => {
    const answer = await share(worker(store), [
      ['title', 'Riftn'], ['text', ''], ['url', 'https://riftn.com/'],
      ['files', new File(['abc'], 'pier.jpg', { type: 'image/jpeg' })], ['files', new File([], 'empty.jpg', { type: 'image/jpeg' })],
    ]);
    expect(answer).toMatchObject({ url: '/app/messages?sharedIn=1', status: 303 });
    const got = await readSharedIn();
    expect(got?.text).toBe('Riftn\nhttps://riftn.com/');
    expect(got?.files.map((f) => [f.name, f.type, f.size])).toEqual([['pier.jpg', 'image/jpeg', 3]]);
    await forgetSharedIn();
    expect(await readSharedIn()).toBeNull();
  });

  it('survives the worker being replaced while the person signs in', async () => {
    const handlers = worker(store);
    await share(handlers, [['text', 'hello']]);
    let done: Promise<unknown> | undefined;
    handlers.activate({ waitUntil: (p: Promise<unknown>) => { done = p; } });
    await done;
    expect((await readSharedIn())?.text).toBe('hello');
  });

  it('is what the manifest promises the phone', () => {
    const { share_target: target } = JSON.parse(readFileSync('public/manifest.json', 'utf8'));
    expect(target).toMatchObject({ action: '/app/share-in', method: 'POST', enctype: 'multipart/form-data' });
    expect(target.params.files[0].name).toBe('files');
  });
});

it('uses a single preview line only for a bare share URL', () => {
  const url = 'https://x.com/example/status/1234567890123456789?s=09';
  expect(isBareShareUrl(sharedWords({ url }))).toBe(true);
  expect(sharedWords({ url })).toBe(url);
  expect(isBareShareUrl(sharedWords({ url, title: 'Page title' }))).toBe(false);
  expect(isBareShareUrl(`${url} with a caption`)).toBe(false);
  expect(isBareShareUrl('')).toBe(false);
});

it('joins a title, words and a link without repeating the link', () => {
  expect(sharedWords({ text: 'look https://a.b/c', url: 'https://a.b/c' })).toBe('look https://a.b/c');
  expect(sharedWords({ title: 'Page', text: 'https://a.b/c' })).toBe('Page\nhttps://a.b/c');
  expect(sharedWords({ title: 'Page', text: 'words' })).toBe('words');
});

it('knows what a group and a post can hold', () => {
  const pdf = { text: '', files: [new File(['a'], 'a.pdf', { type: 'application/pdf' })] };
  const photo = { text: '', files: [new File(['a'], 'a.png', { type: 'image/png' })] };
  expect([groupCanTake(pdf), postCanTake(pdf), groupCanTake(photo), postCanTake(photo)]).toEqual([false, false, true, true]);
});

it('goes to the chosen chat only, once, even when that chat is already open', () => {
  const told = vi.fn();
  const stop = onShareHandedOver(told);
  handOverShare('public', { text: 'hi', files: [] });
  expect(told).toHaveBeenCalledTimes(1);
  expect(takeShareFor('dm:0x1')).toBeNull();
  expect(takeShareFor('public')?.text).toBe('hi');
  expect(takeShareFor('public')).toBeNull();
  stop();
});

describe('a riftn.com/share link', () => {
  afterEach(() => forgetSharedIn());

  it('takes a page, words and a title, and nothing that is not a web address', () => {
    expect(shareLinkWords('?url=https%3A%2F%2Fa.b%2Fc&title=Page&text=Look')).toEqual({ url: 'https://a.b/c', title: 'Page', text: 'Look' });
    expect(shareLinkWords('?url=javascript%3Aalert(1)')).toBeNull();
    expect(shareLinkWords('?url=a.b')).toBeNull();
    expect(shareLinkWords('?title=Only+a+title')).toBeNull();
    expect(shareLinkWords('')).toBeNull();
    expect(shareLinkWords(`?text=${'a'.repeat(900)}`)?.text).toHaveLength(500);
  });

  it('waits in the tab until it is used', async () => {
    keepShareLink({ url: 'https://a.b/c', title: 'Page', text: '' });
    expect(await readSharedIn()).toEqual({ text: 'Page\nhttps://a.b/c', files: [] });
    await forgetSharedIn();
    expect(await readSharedIn()).toBeNull();
  });
});
