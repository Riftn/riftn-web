// @vitest-environment node
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOME_START_CACHE, HOME_START_ID, HOME_START_KEY, homeStart } from '@/boot/home-start';
import { FIRST_POSTS_KEY } from '@/boot/first-posts-record';
import { compactBootHead } from '@/build/boot-html';
import { bundleFirstPosts } from '@/build/first-posts-plugin';
import { keepHomeStart } from '@/lib/keep-home-start';

/** The page the way the build makes it, as far as the start looks at it. */
let page = '';
beforeAll(async () => {
  const code = await bundleFirstPosts(process.cwd());
  page = compactBootHead(readFileSync('index.html', 'utf8')).replace('<!-- first-posts -->', () => `<script data-first-posts-code>try{${code}}catch(e){}</script>`);
});

const post = (tokenId: number) => ({
  tokenId, minter: '0x' + String(tokenId).padStart(40, 'a'), minterUsername: 'person' + tokenId, minterDisplayName: 'Person ' + tokenId,
  postType: 'feed-simple', name: '', description: 'Words of ' + tokenId, createdAt: new Date().toISOString(),
});

/** A phone that has these posts of the last visit, reading `html`. */
async function read(html: string, url = 'https://riftn.com/') {
  const dom = new JSDOM(html, {
    url, runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) {
      Object.assign(w, { matchMedia: (media: string) => ({ matches: /max-width/.test(media), media, addEventListener() {}, removeEventListener() {} }), fetch: () => new Promise(() => {}) });
      w.localStorage.setItem('dehub.homeIntroDismissed', '1');
      w.localStorage.setItem(FIRST_POSTS_KEY, JSON.stringify({ viewer: null, at: Date.now(), rows: [post(1), post(2)], hidden: [] }));
    },
  });
  await new Promise(resolve => setTimeout(resolve, 50));
  return dom.window.document;
}
const drawn = (where: ParentNode | null) => [...where?.querySelectorAll('[data-first-post]') ?? []].map(card => card.getAttribute('data-first-post'));

it('draws the last posts before any page is there, with what the last page brought', async () => {
  const start = (await read(homeStart(page)!)).getElementById(HOME_START_ID)!;
  expect(drawn(start)).toEqual(['1', '2']);
  expect(start.textContent).toContain('Words of 1');
});

it('lets nothing of the page shine through, also in a look whose own ground is clear', async () => {
  const winter = page.replace(/<style[\s\S]*?<\/style>/g, '').replace('</head>', '<style>html { background: rgb(7, 20, 35) } #root { background: transparent !important }</style></head>');
  const start = (await read(homeStart(winter)!)).getElementById(HOME_START_ID)!;
  expect(start.style.cssText).toBe('background: rgb(7, 20, 35) !important;');
});

it('leaves only the page behind once that is there', async () => {
  const document = await read(homeStart(page)! + page);
  expect(document.querySelectorAll('body, #root')).toHaveLength(2);
  await vi.waitFor(() => expect(drawn(document.getElementById('root'))).toEqual(['1', '2']), 3000);
  await vi.waitFor(() => expect(document.querySelector('[data-home-start]')).toBeNull(), 3000);
  expect(document.head.querySelector('title')?.textContent).toBeTruthy();
});

it('goes as well when the page behind it does not know of it', async () => {
  const other = page.replace(/<script data-first-posts-code>[\s\S]*?<\/script>/, '');
  const document = await read(homeStart(page)! + other);
  expect(drawn(document.getElementById(HOME_START_ID))).toEqual(['1', '2']);
  document.querySelector('#root > .bskel')!.remove();
  await vi.waitFor(() => expect(document.querySelector('[data-home-start]')).toBeNull());
});

it('stays away from a Home with a filter in its address', async () => {
  expect((await read(homeStart(page)!, 'https://riftn.com/?tab=live')).getElementById(HOME_START_ID)).toBeNull();
});

it.each(['<script data-look>', '<script data-boot-path>', '<script data-first-posts-code>', '<div id="root">'])('is not made from a page without %s', part => {
  expect(homeStart(page.replace(part, '<i>'))).toBeNull();
});

describe('kept on the phone', () => {
  let shell: Response & { url: string } | undefined;
  const kept = new Map<string, Response>();
  const forget = vi.fn(async () => true);
  const lastPage = (text: string, url = 'https://riftn.com/') =>
    Object.defineProperty(new Response(text, { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': 'frame-ancestors none', etag: 'x', 'cf-ray': 'x' } }), 'url', { value: url });
  const phone = (engine: object, waiting: Element | null = null) => {
    vi.stubGlobal('navigator', engine);
    vi.stubGlobal('document', { querySelector: () => waiting });
  };
  beforeEach(() => {
    kept.clear();
    forget.mockClear();
    shell = lastPage(page);
    phone({ userAgentData: {} });
    vi.stubGlobal('location', { origin: 'https://riftn.com' });
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    vi.stubGlobal('caches', { match: async () => shell, delete: forget, open: async () => ({ put: async (key: string, res: Response) => void kept.set(key, res) }) });
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('with what the page says of itself, not of that one answer', async () => {
    await keepHomeStart();
    const start = kept.get(HOME_START_KEY)!;
    expect(Object.fromEntries(start.headers)).toEqual({ 'content-type': 'text/html; charset=utf-8', 'content-security-policy': 'frame-ancestors none' });
    expect(await start.text()).toBe(homeStart(page));
  });

  it('only from Home itself, by an app that has started, where it was tried', async () => {
    shell = lastPage(page, 'https://riftn.com/post/1');
    await keepHomeStart();
    shell = undefined;
    await keepHomeStart();
    shell = lastPage(page);
    phone({ userAgentData: {} }, {} as Element);
    await keepHomeStart();
    phone({});
    await keepHomeStart();
    expect(kept.size).toBe(0);
  });

  it('and not at all once pages are made another way', async () => {
    shell = lastPage('<!DOCTYPE html><html><head></head><body></body></html>');
    await keepHomeStart();
    expect(kept.size).toBe(0);
    expect(forget).toHaveBeenCalledWith(HOME_START_CACHE);
  });
});
