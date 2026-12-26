/**
 * The first post waited for the phone's own trip to the API in London: look
 * up, connect, ask. The edge now asks when the page is asked for and sends
 * the answer in the same document (CLOUDFLARE_WORKER_SEO.js).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker, { firstAnswers, withFirstAnswers } from '../../CLOUDFLARE_WORKER_SEO.js';

const SHELL = '<!doctype html><html lang="en"><head><title>Riftn</title></head><body><div id="root"></div></body></html>';
const FEED = 'feed?page=1&limit=10&sortBy=createdAt&sortOrder=desc&status=all';

let waits: Promise<unknown>[];
let asked: string[];
let answers: Record<string, unknown>;
const ctx = { waitUntil: (p: Promise<unknown>) => { waits.push(p); } };
const env = { ASSETS: { fetch: async () => new Response(SHELL, { headers: { 'Content-Type': 'text/html', ETag: 'app' } }) } };
const open = (path: string, headers = {}) => worker.fetch(new Request('https://riftn.com' + path, {
  headers: { Accept: 'text/html', 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) Chrome/143 Mobile Safari/537.36', ...headers },
}), env as never, ctx as never) as Promise<Response>;

/** Runs the scripts a page came with, as a browser would. */
const run = (html: string, storage: Record<string, string> = {}, opened = 'navigate') => {
  const page = {
    localStorage: { getItem: (key: string) => storage[key] ?? null },
    performance: { getEntriesByType: () => [{ type: opened }] },
  } as unknown as Record<string, (...args: unknown[]) => unknown>;
  const document = { addEventListener: () => {} };
  for (const [, code] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
    new Function('window', 'document', '__firstAnswers', '__olderAnswers', code)(page, document,
      (...sent: unknown[]) => page.__firstAnswers(...sent), (...sent: unknown[]) => page.__olderAnswers(...sent));
  }
  return page;
};
const read = (...visit: Parameters<typeof run>) => {
  const page = run(...visit);
  return (path: string, drawing?: boolean) => page.__firstAnswer(path, drawing) as Promise<unknown> | null;
};

const lastOf = (html: string, opened?: string) => run(html, {}, opened).__lastAnswers as unknown as Record<string, unknown> | undefined;

beforeEach(() => {
  waits = [];
  asked = [];
  answers = {
    [FEED]: { result: [{ tokenId: 7, name: '</script><b>' }] },
    'superpowers/slots': { result: [{ tokenId: 9, endsAt: '2999-01-01' }] },
    'nft_info/9': { result: { tokenId: 9 } },
    'nft_info/42': { result: { tokenId: 42 } },
    'account_info/ann': { result: { username: 'ann' } },
  };
  const store = new Map<string, { body: string; at: string }>();
  vi.stubGlobal('caches', { default: {
    match: async (key: Request) => { const row = store.get(key.url); return row && new Response(row.body, { headers: { 'x-dh-read-at': row.at } }); },
    delete: async (key: Request) => store.delete(key.url),
    put: async (key: Request, answer: Response) => { store.set(key.url, { body: await answer.text(), at: answer.headers.get('x-dh-read-at') || '' }); },
  } });
  vi.stubGlobal('fetch', vi.fn(async (input: string | Request) => {
    const address = String((input as Request).url ?? input);
    const path = address.split('api.dehub.io/api/')[1] ?? address.split('/functions/v1/')[1];
    asked.push(path);
    await new Promise(next => setTimeout(next, 10));
    return path in answers ? Response.json(answers[path]) : new Response('', { status: 404 });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); });

it('sends Home with its posts and the boosted one, at the end first and at the top once held', async () => {
  const first = await (await open('/')).text();
  expect(first.indexOf('"tokenId":7')).toBeGreaterThan(first.indexOf('</html>'));
  expect(first).not.toContain('</script><b>');
  await Promise.all(waits);
  const held = await (await open('/')).text();
  expect(held.indexOf('"tokenId":7')).toBeLessThan(held.indexOf('<title>'));
  expect(asked.filter(path => path === FEED)).toHaveLength(1);
  for (const html of [first, held]) {
    const answer = read(html);
    expect(await answer(FEED)).toEqual(answers[FEED]);
    expect(await answer('superpowers/slots')).toEqual(answers['superpowers/slots']);
    expect(await answer('nft_info/9')).toEqual(answers['nft_info/9']);
    expect(answer('nft_info/8')).toBeNull();
  }
});

it('does not take an hour-old copy, shown again by Back, for the latest posts', async () => {
  const html = await (await open('/')).text();
  expect(await read(html, {}, 'back_forward')(FEED)).toEqual(answers[FEED]);
  vi.useFakeTimers({ now: Date.now() + 3600_000 });
  try {
    expect(read(html, {}, 'back_forward')(FEED)).toBeNull();
    // A phone whose clock is wrong still gets them on a visit.
    expect(read(html)(FEED)).not.toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

it('leaves signed-in people and kids mode to their own requests', async () => {
  const html = await (await open('/')).text();
  expect(read(html, { dehub_token: 'x' })(FEED)).toBeNull();
  expect(read(html, { dhb_kids_mode: '1' })(FEED)).toBeNull();
  // A member's first cards are drawn from it all the same.
  expect(await read(html, { dehub_token: 'x' })(FEED, true)).toEqual(answers[FEED]);
  expect(read(html, { dehub_token: 'x', dhb_kids_mode: '1' })(FEED, true)).toBeNull();
});

it('sends a post and a profile with their page, asking for the profile once', async () => {
  expect(await read(await (await open('/post/42')).text())('nft_info/42')).toEqual(answers['nft_info/42']);
  expect(await read(await (await open('/ann')).text())('account_info/ann')).toEqual(answers['account_info/ann']);
  expect(asked.filter(path => path === 'account_info/ann')).toHaveLength(1);
});

describe('a live opened by the id of its stream', () => {
  const ID = '6b3010253f6ac3994db0050a';
  const LIVE = `live/${ID}?activities=0`;
  const robot = { 'User-Agent': 'Twitterbot/1.0' };
  beforeEach(() => {
    answers[LIVE] = { _id: ID, status: 'LIVE', tokenId: 42, activities: [{ status: 'JOINED' }] };
  });

  it('comes with its page, without what happened in the room, and is no page of its own to search engines', async () => {
    const page = await open('/app/post/' + ID);
    expect(page.status).toBe(200);
    expect(page.headers.get('X-Robots-Tag')).toContain('noindex');
    const answer = read(await page.text());
    expect(await answer(LIVE)).toEqual({ _id: ID, status: 'LIVE', tokenId: 42 });
    expect(await answer('nft_info/42')).toEqual(answers['nft_info/42']);
  });

  it('is not sent as it was hours ago: it can be over', async () => {
    await (await open('/app/post/' + ID)).text();
    await Promise.all(waits);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 3600_000 });
    const later = await (await open('/app/post/' + ID)).text();
    vi.useRealTimers();
    expect(later.split('__olderAnswers({')[1] ?? '').not.toContain(ID);
  });

  it('sends link cards and search engines to its post', async () => {
    const page = await open(`/app/post/${ID}?ref=ann`, robot);
    expect(page.status).toBe(301);
    expect(page.headers.get('Location')).toMatch(/\/app\/post\/42\?ref=ann$/);
    delete answers[LIVE];
    expect((await open('/app/post/6b3010253f6ac3994db0050b', robot)).status).toBe(404);
  });
});

it('sends what the first links lead to, once that is known, and signed in too', async () => {
  answers['nft_info/42'] = { result: { tokenId: 42, postType: 'feed-simple', description: 'Read https://example.com/a' } };
  answers['fetch-link-preview'] = { url: 'https://example.com/a', title: 'A', image: null };
  const open42 = async () => { const html = await (await open('/post/42')).text(); await Promise.all(waits); return html; };
  expect(await open42()).not.toContain('"links"');
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 11_000 });
  await open42();
  const html = await open42();
  vi.useRealTimers();
  expect(html).toContain('"links":{"https://example.com/a":{"title":"A","image":null}}');
  expect(asked.filter(path => path === 'fetch-link-preview')).toHaveLength(1);
});

describe('what it sent hours ago', () => {
  const OLDER = '__olderAnswers({';
  /** Opens `path` an hour later, when the server answers with `status`, or not at all. */
  const anHourLater = async (path: string, status?: number) => {
    await (await open(path)).text();
    await Promise.all(waits);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 3600_000 });
    vi.stubGlobal('fetch', async () => { if (status) return new Response('', { status }); throw new Error('timeout'); });
    const html = await (await open(path)).text();
    await Promise.all(waits);
    const again = await (await open(path)).text();
    vi.useRealTimers();
    return [html, again];
  };

  it('comes with Home at the top when nothing newer is held, only to draw from', async () => {
    answers[FEED] = { result: [1, 2, 3, 4, 5].map(tokenId => ({ tokenId })) };
    expect(await (await open('/')).text()).not.toContain(OLDER);
    await Promise.all(waits);
    expect(await (await open('/')).text()).not.toContain(OLDER);
    const [html] = await anHourLater('/');
    expect(html.indexOf(OLDER)).toBeLessThan(html.indexOf('<title>'));
    // Not an answer to anything: the page still asks itself.
    expect(await read(html)(FEED)).toBeNull();
    const last = lastOf(html)!;
    expect(last[FEED]).toEqual({ result: [1, 2, 3, 4].map(tokenId => ({ tokenId })) });
    expect(last['nft_info/9']).toEqual(answers['nft_info/9']);
    expect(lastOf(html, 'back_forward')).toBeUndefined();
  });

  it('leaves out what is locked, mature, hidden or for some people only', async () => {
    const rows = [
      { streamInfo: { isLockContent: true } }, { streamInfo: { isPayPerView: true } }, { plansDetails: [{}] }, { contentRating: 'mature' },
      { quotedPost: { contentRating: 'mature' } }, { spoilerText: 'x' }, { isHidden: true }, { visibility: 'followers' }, { stream: { privateLive: true } },
      { streamInfo: { isLockContent: false }, plansDetails: [], visibility: 'public', contentRating: 'safe' },
    ];
    answers[FEED] = { result: rows };
    answers['nft_info/9'] = { result: { tokenId: 9, streamInfo: { isLockContent: true } } };
    const last = lastOf((await anHourLater('/'))[0])!;
    expect(last[FEED]).toEqual({ result: rows.slice(-1) });
    expect(last).not.toHaveProperty('nft_info/9');
  });

  it.each([['/post/42', 'nft_info/42'], ['/ann', 'account_info/ann']])('comes with %s at the end, and only when the server gave no answer', async (path, name) => {
    for (const status of [undefined, 502]) {
      const [html] = await anHourLater(path, status);
      expect(html.indexOf(OLDER)).toBeGreaterThan(html.indexOf('</html>'));
      expect(lastOf(html)).toEqual({ [name]: answers[name] });
      expect(await read(html)(name)).toBeNull();
    }
  });

  it('is thrown away as soon as the server says that the post is gone', async () => {
    const [html, again] = await anHourLater('/post/42', 404);
    expect(html).not.toContain(OLDER);
    vi.stubGlobal('fetch', async () => { throw new Error('timeout'); });
    expect(again).not.toContain(OLDER);
    expect(await (await open('/post/42')).text()).not.toContain(OLDER);
  });
});

it('says so when an answer does not come, so the page asks itself', async () => {
  delete answers[FEED];
  const html = await (await open('/')).text();
  expect(html).toContain('</html>');
  expect(await read(html)(FEED)).toBeNull();
});

it('sends nothing extra to search engines', async () => {
  const html = await (await open('/', { 'User-Agent': 'Googlebot/2.1 (+http://www.google.com/bot.html)' })).text();
  expect(html).not.toContain('__firstAnswer');
});

it('never holds the page for an answer, and finds the head across parts', async () => {
  let done!: (value: Record<string, unknown>) => void;
  const first = firstAnswers(ctx, 'slow', ['a'], () => new Promise((resolve) => { done = resolve; }));
  const parts = [SHELL.slice(0, 30), SHELL.slice(30)].map(part => new TextEncoder().encode(part));
  const shell = new Response(new ReadableStream({ start(c) { parts.forEach(part => c.enqueue(part)); c.close(); } }));
  const reader = (await withFirstAnswers(ctx, shell, first)).body!.getReader();
  const start = new TextDecoder().decode((await reader.read()).value);
  expect(start.startsWith('<!doctype html><html lang="en"><head><script>')).toBe(true);
  expect(start.endsWith('</html>')).toBe(true);
  done({ a: 1 });
  expect(new TextDecoder().decode((await reader.read()).value)).toMatch(/^<script>__firstAnswers\(\{"a":1\},\d+\)<\/script>$/);
  expect((await reader.read()).done).toBe(true);
});
