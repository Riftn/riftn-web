/**
 * A post's address waited for its whole search page (0.6 to 1.3 s) before the
 * first byte left, on every visit. The page is now held at the edge, and with
 * nothing held the app leaves first and the page follows in the same answer.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { heldPostDocument } from '../../CLOUDFLARE_WORKER_SEO.js';

const SHELL = '<html lang="en"><head><title>Riftn</title><meta name="robots" content="index"><meta property="og:title" content="Riftn"></head><body><div id="root"><i class="bskel"></i></div></body></html>';
const PAGE = '<html lang="en"><head><title>My post</title><meta property="og:title" content="My post"></head><body><p>Its words</p><script>location.reload()</script></body></html>';

const built = (over = {}) => Response.json(
  { html: PAGE, status: 200, headers: {}, post: { slug: 'my-post', id: '42' }, live: false, ...over },
  { headers: { 'x-dh-post-page': '1' } },
);
const shell = async () => new Response(SHELL, { headers: { 'Content-Type': 'text/html', ETag: 'app' } });
const url = new URL('https://riftn.com/app/post/my-post?ref=ann');

let waits: Promise<unknown>[];
const ctx = { waitUntil: (p: Promise<unknown>) => { waits.push(p); } };
const settle = async () => { while (waits.length) await Promise.all(waits.splice(0)); };
const open = (render: () => Promise<Response>) => heldPostDocument(ctx, { url, slug: 'my-post', shell, render });

beforeEach(() => {
  waits = [];
  const store = new Map<string, { body: string; at: string }>();
  vi.stubGlobal('caches', { default: {
    match: async (key: Request) => { const row = store.get(key.url); return row && new Response(row.body, { headers: { 'x-dh-read-at': row.at } }); },
    put: async (key: Request, answer: Response) => { store.set(key.url, { body: await answer.text(), at: answer.headers.get('x-dh-read-at') || '' }); },
  } });
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ tokenId: 42 })));
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

it('sends the app before the page is built, then the page once', async () => {
  let finish!: (answer: Response) => void;
  const answer = await open(() => new Promise((resolve) => { finish = resolve; }));
  const reader = answer!.body!.getReader();
  const first = new TextDecoder().decode((await reader.read()).value);
  expect(first).toContain('<meta name="riftn-post" content="my-post:42">');
  expect(first).toContain('class="bskel"');
  expect(first).toContain('name="robots"');
  expect(first).not.toContain('<title>');
  finish(built());
  const rest = new TextDecoder().decode((await reader.read()).value);
  expect(rest).toContain('<title>My post</title>');
  expect(rest).toContain('<noscript><div class="edge-public-content"><p>Its words</p></div></noscript>');
  expect(rest).not.toContain('location.reload');
  expect(rest.endsWith('</body></html>')).toBe(true);
  expect(answer!.headers.get('ETag')).toBeNull();
});

it('gives the next visitor the held page, and builds it once', async () => {
  const render = vi.fn(async () => built());
  await (await open(render))!.text();
  await settle();
  const html = await (await open(render))!.text();
  expect(render).toHaveBeenCalledTimes(1);
  expect(html.match(/<title>[^<]*<\/title>/g)).toEqual(['<title>My post</title>']);
  expect(html).toContain('content="my-post:42"');
});

it('holds a post that has only a number for an address, apart from the slugs', async () => {
  const at = new URL('https://riftn.com/app/post/42');
  const page = (over = {}) => heldPostDocument(ctx, { url: at, number: '42', shell, render: async () => built(over) });
  const first = await (await page({ post: null }))!.text();
  expect(first).toContain('<title>My post</title>');
  expect(first).not.toContain('name="riftn-post"');
  await settle();
  const render = vi.fn(async () => built());
  expect(await (await heldPostDocument(ctx, { url: at, number: '42', shell, render }))!.text()).toContain('<title>My post</title>');
  expect(render).not.toHaveBeenCalled();
  // One that has a title after all moves to it.
  const titled = () => heldPostDocument(ctx, { url: new URL('https://riftn.com/app/post/43'), number: '43', shell,
    render: async () => new Response(null, { status: 301, headers: { Location: 'https://riftn.com/app/post/my-post' } }) });
  await (await titled())!.text();
  await settle();
  expect((await titled())!.headers.get('Location')).toBe('https://riftn.com/app/post/my-post');
});

it('keeps the site title when the page is too slow', async () => {
  vi.useFakeTimers();
  const opened = open(() => new Promise(() => {}));
  await vi.advanceTimersByTimeAsync(600);
  const text = (await opened)!.text();
  await vi.advanceTimersByTimeAsync(2000);
  expect((await text).match(/<title>[^<]*<\/title>/g)).toEqual(['<title>Riftn</title>']);
});

it('does not hold a live, a failure, or a post that moved out of reach', async () => {
  for (const render of [async () => built({ live: true }), async () => new Response(null, { status: 503 })]) {
    const counted = vi.fn(render);
    await (await open(counted))!.text();
    await settle();
    await (await open(counted))!.text();
    await settle();
    expect(counted).toHaveBeenCalledTimes(2);
  }
  const hidden = vi.fn(async () => new Response(null, { status: 200 }));
  await (await open(hidden))!.text();
  await settle();
  expect(await (await open(hidden))!.text()).toBe(SHELL);
});

it('answers a post taken down with its own status', async () => {
  await (await open(async () => built({ status: 410 })))!.text();
  await settle();
  expect((await open(async () => built({ status: 410 })))!.status).toBe(410);
});

it('sends a renamed post to its new address with the rest of the link', async () => {
  const moved = async () => new Response(null, { status: 301, headers: { Location: 'https://riftn.com/app/post/new-name' } });
  await (await open(moved))!.text();
  await settle();
  const answer = await open(moved);
  expect(answer!.status).toBe(301);
  expect(answer!.headers.get('Location')).toBe('https://riftn.com/app/post/new-name?ref=ann');
});

it('leaves an address nobody knows to the caller', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })));
  expect(await open(async () => built())).toBeNull();
});
