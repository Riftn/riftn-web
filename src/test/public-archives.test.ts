// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../../CLOUDFLARE_WORKER_SEO.js';

const origin = 'https://riftn.com';
const env = {
  ASSETS: {
    async fetch(input: URL) {
      if (input.pathname === '/seo-i18n.json') return Response.json({
        '/explore': {
          en: { title: 'Explore' },
          es: { title: 'Explorar', body: '<p>Explorar</p>' },
          nl: { title: 'Ontdek', body: '<p>Ontdek</p>', readerOnly: true },
          fr: { title: 'Explorer' },
        },
      });
      return new Response('', { status: 404 });
    },
  },
};
function visit(path: string, method = 'GET') {
  return worker.fetch(new Request(origin + path, { method, headers: { 'User-Agent': 'Googlebot' } }),
    env, { waitUntil() {} }) as Promise<Response>;
}
afterEach(() => vi.unstubAllGlobals());

describe('public discovery paths', () => {
  it('links the directories and only live search languages on Explore', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ result: [] }));
    const html = await (await visit('/explore')).text();
    for (const path of ['/explore/archive/posts/1', '/explore/archive/creators/1', '/stores', '/explore?hl=es']) {
      expect(html).toContain('href="' + origin + path + '"');
    }
    expect(html).not.toContain('href="' + origin + '/explore?hl=nl"');
    expect(html).not.toContain('href="' + origin + '/explore?hl=fr"');
  });

  it('links real creator handles and skips reserved, malformed and stale ones', async () => {
    vi.stubGlobal('fetch', async () => Response.json({
      profiles: [{ username: '@author' }, { username: 'settings' }, { username: '../outside' },
        { username: 'bravemercury_6eb0', lastmod: '2026-11-05' }], totalPages: 1,
    }));
    const html = await (await visit('/explore/archive/creators/1')).text();
    expect(html).toContain('href="https://riftn.com/author">@author</a>');
    expect(html).not.toMatch(/settings|outside|bravemercury/);
    expect(html).not.toContain('Next group');
  });

  it('keeps archive pagination connected, with no paid, hidden or injected links', async () => {
    const rows = Array.from({ length: 51 }, (_, i) => ({ tokenId: i + 1, slug: 'public-' + i }));
    const api = vi.fn(async () => Response.json({ result: [
      { tokenId: 95, slug: 'private', visibility: 'private' },
      { tokenId: 96, slug: 'paid', gated: true },
      { tokenId: 97, slug: 'hidden', isHidden: true },
      ...rows, { tokenId: 98, slug: '"><script>' },
    ], pagination: { hasMore: true } }));
    vi.stubGlobal('fetch', api);
    const first = await (await visit('/explore/archive/posts/1')).text();
    expect(first).toContain('/app/post/public-0"');
    expect(first).not.toMatch(/\/app\/post\/(private|paid|hidden|public-50)"/);
    expect(first).toContain('/explore/archive/posts/2"');
    const next = await (await visit('/explore/archive/posts/2')).text();
    expect(next).toContain('/app/post/public-50"');
    expect(next).toContain('/app/post/98"');
    expect(next).not.toContain('<script>');
    expect(next).toContain('/explore/archive/posts/11"');
    expect((await visit('/explore/archive/posts/3')).status).toBe(404);
    await visit('/explore/archive/posts/11');
    expect(api).toHaveBeenLastCalledWith(expect.stringContaining('page=2&limit=500'), expect.anything());
  });

  it('bounds requests and distinguishes missing pages from upstream outages', async () => {
    const api = vi.fn(async () => new Response(null, { status: 503 }));
    vi.stubGlobal('fetch', api);
    for (const path of ['posts/0', 'posts/01', 'posts/1001', 'other/1']) {
      expect((await visit('/explore/archive/' + path)).status).toBe(404);
    }
    expect(api).not.toHaveBeenCalled();
    const res = await visit('/explore/archive/posts/1');
    expect(res.status).toBe(503);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });
});

it('links eligible proposals, public upcoming events and active listings of this store', async () => {
  const description = 'A detailed account of how to get involved in community projects and meet other people.';
  vi.stubGlobal('fetch', async (input: string) => {
    const url = new URL(input);
    if (url.pathname.endsWith('/governance_proposals')) return Response.json([
      { proposal_number: 3, title: 'Video rooms', description },
      { proposal_number: 4, title: 'Thin' },
    ]);
    if (url.pathname.endsWith('/community_events') && url.searchParams.get('is_private') === 'eq.false'
      && url.searchParams.get('or')?.includes('starts_at.gte')) {
      return Response.json([{ event_number: 22, title: 'Char & guests' }]);
    }
    if (url.pathname.endsWith('/stores')) return Response.json([{ id: 'aaaaaaaa', name: 'Vintage Synths', description }]);
    if (url.pathname.endsWith('/store_listings')) return Response.json([
      { id: 'bbbbbbbb', store_id: 'aaaaaaaa', title: 'Signed poster', description, status: 'active' },
      { id: 'cccccccc', store_id: 'aaaaaaaa', title: 'Sold poster', description, status: 'sold' },
      { id: 'dddddddd', store_id: 'eeeeeeee', title: 'Other poster', description, status: 'active' },
    ]);
    return Response.json([]);
  });
  const board = await (await visit('/governance')).text();
  expect(board).toContain('/app/governance/3"');
  expect(board).not.toContain('/app/governance/4"');
  const music = await (await visit('/music')).text();
  expect(music).toContain('/app/events/22">Char &amp; guests');
  const store = await (await visit('/stores/aaaaaaaa')).text();
  expect(store).toContain('/stores/aaaaaaaa?listing=bbbbbbbb"');
  expect(store).not.toMatch(/listing=(cccccccc|dddddddd)/);
});
