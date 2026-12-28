/**
 * How the crawler pages link to each other: every page reaches the main
 * guides, section pages reach the guides on their topic and the pages members
 * made in them, and no link lands on a redirect or a duplicate.
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import worker, { buildArchiveHtml, directoryListHtml, postArchiveHtml, stylePrerendered } from '../../CLOUDFLARE_WORKER_SEO.js';
import { SECTION_GUIDES } from '../../server/section-guides.js';
import { guideCompanions, guidesInTopic } from '@/components/blog/guide-companions.js';

const ROOT = resolve(__dirname, '../..');
const read = (path: string) => readFileSync(resolve(ROOT, path), 'utf8');
const table = JSON.parse(read('public/seo-i18n.json')) as Record<string, Record<string, { h1?: string; readerOnly?: boolean }>>;
const posts = JSON.parse(read('public/blog-manifest.json')) as { slug: string; publishedAt: string }[];
const published = new Map(posts.map(post => [post.slug, post]));
const MAIN = 'best-decentralised-social-media-platforms-2026';

const env = {
  ASSETS: {
    fetch: async (input: Request | URL | string) => {
      const { pathname } = new URL(typeof input === 'string' ? input : 'url' in input ? input.url : input.href);
      const file = resolve(ROOT, 'public' + decodeURIComponent(pathname));
      return existsSync(file) && pathname.endsWith('.json')
        ? new Response(readFileSync(file, 'utf8'), { headers: { 'Content-Type': 'application/json' } })
        : new Response('nope', { status: 404 });
    },
  },
};
async function crawl(path: string, rows: unknown[] = [], total = rows.length) {
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify(rows), { headers: { 'Content-Type': 'application/json', 'Content-Range': `0-0/${total}` } }));
  const response = await worker.fetch(new Request('https://riftn.com' + path, { headers: { 'User-Agent': 'Googlebot', Accept: 'text/html' } }), env, { waitUntil() {} });
  expect(response.status, path).toBe(200);
  return response.text();
}
const navOf = (html: string, name: string) => html.match(new RegExp(`<nav aria-label="${name}">([\\s\\S]*?)</nav>`))?.[1] || '';

afterEach(() => vi.unstubAllGlobals());

describe('site-wide links', () => {
  it('names the main guides in the footer of every page', () => {
    const footer = stylePrerendered('<html><head></head><body><h1>x</h1></body></html>').split('<footer class="dh-foot">')[1];
    const guides = [...footer.matchAll(/\/guides\/([a-z0-9-]+)"/g)].map(match => match[1]);
    expect(guides[0]).toBe(MAIN);
    for (const slug of guides) expect(published.has(slug), slug).toBe(true);
    expect(footer).toContain('href="https://riftn.com/download"');
  });

  it('translates the footer and keeps the reader in their language', async () => {
    const footer = (await crawl('/build?hl=es')).split('<footer class="dh-foot">')[1];
    expect(footer).toContain(`href="https://riftn.com/guides/${MAIN}?hl=es">Redes sociales descentralizadas</a>`);
    expect(footer).not.toContain('Alternative social media apps');
  });
});

describe('section pages', () => {
  it('point only at published guides, from pages that exist', () => {
    for (const [route, slugs] of Object.entries(SECTION_GUIDES)) {
      expect(table[route] || ['/feedback'].includes(route), route).toBeTruthy();
      expect(new Set(slugs).size).toBe(slugs.length);
      for (const slug of slugs) expect(published.has(slug), slug).toBe(true);
    }
  });

  it('link to them in English and in translation', async () => {
    expect(navOf(await crawl('/build'), 'Related guides')).toContain('href="https://riftn.com/guides/first-user-built-social-network"');
    const turkish = navOf(await crawl('/arcade/gods-eye?hl=tr'), 'Related guides');
    expect(turkish).toContain('İlgili rehberler');
    expect(turkish).toContain(`href="https://riftn.com/guides/${MAIN}?hl=tr">${table['/guides/' + MAIN].tr.h1}`);
  });

  it('list the public pages members made, by the sitemap rule', () => {
    const long = 'A request with enough written about it to stand on its own as a page. '.repeat(8);
    const html = directoryListHtml('build', [
      { id: 'a1', title: 'Thin', description: 'x', status: 'open' },
      { id: 'b2', title: 'Quote "marks" & more', description: long, status: 'open' },
      { id: 'c3', title: 'Turned down', description: long, status: 'declined' },
    ]);
    expect(html.match(/<li>/g)).toHaveLength(1);
    expect(html).toContain('href="https://riftn.com/build?feature=b2"');
    expect(html).toContain('&quot;marks&quot; &amp; more');
    expect(directoryListHtml('communities', [])).toBe('');
    expect(directoryListHtml('communities', null)).toBe('');
  });
});

describe('the Build archive', () => {
  const long = 'A request with enough written about it to stand on its own as a page. '.repeat(8);
  const request = (id: string, extra = {}) => ({ id, title: `Request ${id}`, description: long, status: 'in_progress', vote_count: 0, created_at: '2026-12-01T10:00:00Z', ...extra });
  const pagesIn = (html: string) => [...navOf(html, 'All requests').matchAll(/\/build\?page=(\d+)"/g)].map(match => Number(match[1]));

  it('is linked page by page from Build, in every language', async () => {
    expect(pagesIn(await crawl('/build', [request('a1')], 501))).toEqual([1, 2, 3]);
    const spanish = await crawl('/build?hl=es', [request('a1')], 501);
    expect(navOf(spanish, 'All requests')).toContain('Todas las peticiones');
    expect(pagesIn(spanish)).toEqual([1, 2, 3]);
  });

  it('lists the requests with something to say, and the other pages', async () => {
    const html = await crawl('/build?page=2', [
      request('a1', { vote_count: 3 }),
      request('b2', { description: 'thin' }),
      request('c3', { title: 'Quote "marks" & more', created_at: '2026-11-28T10:00:00Z' }),
    ], 501);
    expect([...html.matchAll(/build\?feature=(\w+)"/g)].map(match => match[1])).toEqual(['a1', 'c3']);
    expect(html).toContain('in progress · 3 votes');
    expect(html).toContain('&quot;marks&quot; &amp; more');
    expect(html).toContain('from November 28, 2026 to December 1, 2026');
    expect(html).toContain('<link rel="canonical" href="https://riftn.com/build?page=2">');
    expect(pagesIn(html)).toEqual([1, 3]);
  });

  it('claims no translations, and neither does a single request', async () => {
    expect(await crawl('/build')).toContain('hreflang="es"');
    for (const path of ['/build?page=1', '/build?feature=dd815b2b-1f62', '/build?feature=dd815b2b-1f62&hl=es']) {
      const html = await crawl(path, [request('dd815b2b-1f62', { author_username: 'mal' })]);
      expect(html, path).not.toContain('hreflang=');
      expect(html, path).toContain('<html lang="en"');
    }
  });

  it('has no page past the last', () => {
    expect(buildArchiveHtml(4, { rows: [], total: 501 })).toBeNull();
  });

  it('keeps requests and their lists readable, but out of search', async () => {
    for (const path of ['/build?page=1', '/build?feature=dd815b2b-1f62']) {
      const html = await crawl(path, [request('dd815b2b-1f62', { author_username: 'mal' })]);
      expect(html, path).toContain('content="noindex, follow"');
      expect(html, path).toContain('build?feature=dd815b2b-1f62');
    }
    expect(await crawl('/build')).not.toContain('noindex');
  });
});

describe('the post archive', () => {
  const text = 'A caption long enough to be a page of its own in search results, with something to say.';
  /** Newest first, as the API answers. */
  const posts = Array.from({ length: 260 }, (_, i) => ({ tokenId: 900 - i, slug: `night-walk-${900 - i}`, createdAt: '2026-12-20T10:00:00Z', textLength: text.length }));
  async function explore(path: string, rows: unknown[] = posts) {
    vi.stubGlobal('caches', { default: { match: async () => undefined, put: async () => {} } });
    vi.stubGlobal('fetch', async (input: string) => new Response(JSON.stringify(
      String(input).includes('/sitemap/posts') ? { result: rows, pagination: { hasMore: false } } : { result: [] },
    ), { headers: { 'Content-Type': 'application/json' } }));
    return worker.fetch(new Request('https://riftn.com' + path, { headers: { 'User-Agent': 'Googlebot', Accept: 'text/html' } }), env, { waitUntil() {} });
  }
  const listed = (html: string) => [...html.matchAll(/href="https:\/\/riftn\.com\/app\/post\/([^"]+)"/g)].map(match => match[1]);

  it('holds every post in the post sitemap, newest first', async () => {
    const [first, second] = await Promise.all(['/explore?page=1', '/explore?page=2'].map(async path => (await explore(path)).text()));
    expect(listed(first)[0]).toBe('night-walk-900');
    expect([...listed(first), ...listed(second)]).toEqual(posts.map(post => post.slug));
    expect(first).toContain('<link rel="canonical" href="https://riftn.com/explore?page=1">');
    expect(first).not.toContain('hreflang=');
    expect(first).toContain('content="noindex, follow"');
    expect(navOf(await (await explore('/explore?hl=es')).text(), 'All posts')).toContain('href="https://riftn.com/explore?page=2"');
  });

  it('leaves out what the sitemap leaves out, and has no page past the last', async () => {
    const html = await (await explore('/explore?page=1', [posts[0], { ...posts[1], textLength: 3 }, { ...posts[2], gated: true }])).text();
    expect(listed(html)).toEqual(['night-walk-900']);
    expect((await explore('/explore?page=3')).status).toBe(404);
    expect((await explore('/explore?page=0')).headers.get('Location')).toBe('https://riftn.com/explore');
  });

  it('names a post by its words, not by its number', async () => {
    const html = await (await explore('/explore?page=1', [
      { ...posts[0], slug: 'the-first-moon-landing-1969' },
      { ...posts[1], tokenId: 11804, slug: 'back-with-more-11804' },
      { ...posts[2], tokenId: 11732, slug: undefined },
    ])).text();
    for (const name of ['The first moon landing 1969', 'Back with more', 'Post 11732']) expect(html).toContain(`>${name}</a>`);
    expect(postArchiveHtml(1, [])).toBeNull();
  });
});

describe('guides', () => {
  it('link a main guide down to every guide on its topic', async () => {
    const html = await crawl('/guides/' + MAIN);
    const links = navOf(html, 'More from the Riftn blog') + navOf(html, 'More on this topic');
    const topic = guidesInTopic(MAIN, published);
    expect(topic.length).toBeGreaterThan(15);
    for (const { slug } of topic) expect(links, slug).toContain(`/guides/${slug}"`);
    expect(guidesInTopic('what-is-dehub', published)).toEqual([]);
  });

  it('send old company news to what Riftn is today', () => {
    const old = posts.filter(post => post.publishedAt < '2026-01-01');
    expect(old.length).toBeGreaterThan(80);
    for (const { slug } of old) expect(guideCompanions(slug, published).map(post => post.slug)).toContain('first-user-built-social-network');
  });

  it('leave old company news out of the translated lists', async () => {
    const old = new Set(posts.filter(post => post.publishedAt < '2026-01-01').map(post => post.slug));
    for (const html of [navOf(await crawl(`/guides/riftn-acquires-fansite?hl=es`), 'More from the Riftn blog'), (await crawl('/docs/blog?hl=es'))]) {
      const linked = [...html.matchAll(/riftn\.com\/guides\/([a-z0-9-]+)\?hl=es"/g)].map(match => match[1]);
      expect(linked.length).toBeGreaterThan(3);
      expect(linked.filter(slug => old.has(slug))).toEqual([]);
    }
  });

  it('link straight to the Build page, not to its old addresses', () => {
    for (const { slug } of posts) {
      expect(read(`public/blog-content/${slug}.json`), slug).not.toMatch(/href=\\"(?:https:\/\/riftn\.com)?\/features\\"/);
    }
  });
});
