// @vitest-environment node
/**
 * dehub.io -> riftn.com. Browser page loads go through the hand-off, crawlers
 * and apps get a path-preserving 301, machine-facing paths keep answering on
 * dehub.io.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker, { oldAddressSitemapXml, postSitemapXml } from '../../CLOUDFLARE_WORKER_SEO.js';

// Exercise the worker, including its article lookup and relay, without a network.
const unexpected: string[] = [];
beforeEach(() => {
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.hostname.endsWith('.supabase.co') && url.pathname === '/rest/v1/x') {
      return new Response(null, { status: 202 });
    }
    if (url.href !== 'https://api.dehub.io/api/article/api/oembed') unexpected.push(url.href);
    return new Response(null, { status: 404 });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  expect(unexpected.splice(0)).toEqual([]);
});

const hit = async (url: string, headers: Record<string, string> = {}, method = 'GET') => {
  const res = await worker.fetch(new Request(url, { method, headers }), {
    ASSETS: { fetch: async () => Response.json({}) },
  });
  return { status: res.status, to: res.headers.get('Location') };
};

describe('dehub.io forwards to riftn.com', () => {
  it('301s crawlers and apps with path and query', async () => {
    // Crawlers and apps send no Sec-Fetch-Mode.
    expect(await hit('https://dehub.io/mal?tab=posts')).toEqual({ status: 301, to: 'https://riftn.com/mal?tab=posts' });
  });

  it('301s search crawlers even when they send browser fetch headers', async () => {
    const googlebot = 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
    expect(await hit('https://dehub.io/guides/x?a=1', { 'Sec-Fetch-Mode': 'navigate', 'User-Agent': googlebot }))
      .toEqual({ status: 301, to: 'https://riftn.com/guides/x?a=1' });
    expect(await hit('https://dehub.io/mal', { 'Sec-Fetch-Mode': 'navigate', 'User-Agent': 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)' }))
      .toEqual({ status: 301, to: 'https://riftn.com/mal' });
  });

  it('sends a browser through the hand-off first', async () => {
    expect(await hit('https://dehub.io/mal?tab=posts', { 'Sec-Fetch-Mode': 'navigate' }))
      .toEqual({ status: 302, to: '/_handoff-out?next=%2Fmal%3Ftab%3Dposts' });
  });

  it('serves the hand-off page itself on dehub.io', async () => {
    expect(await hit('https://dehub.io/_handoff-out?next=/', { 'Sec-Fetch-Mode': 'navigate', Cookie: 'dh_local=1' }))
      .toEqual({ status: 200, to: null });
  });

  it('keeps machine-facing paths and in-page fetches on dehub.io', async () => {
    for (const [path, status] of [
      ['/.well-known/assetlinks.json', 200],
      ['/.well-known/webauthn', 200],
      ['/_sb/rest/v1/x', 202],
      ['/api/oembed', 404], // No post URL supplied.
    ] as const) {
      expect(await hit(`https://dehub.io${path}`), path).toEqual({ status, to: null });
    }
    expect(await hit('https://dehub.io/version.json', { 'Sec-Fetch-Mode': 'cors' })).toEqual({ status: 200, to: null });
    expect(await hit('https://dehub.io/mal', {}, 'POST')).toEqual({ status: 200, to: null });
  });

  it('keeps serving the app WebViews on dehub.io', async () => {
    const android = 'Mozilla/5.0 (Linux; Android 14; SM-S926B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0 Mobile Safari/537.36';
    const ios = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
    for (const ua of [android, ios]) {
      const res = await hit('https://dehub.io/arcade/street-slayer', { 'Sec-Fetch-Mode': 'navigate', 'User-Agent': ua });
      expect(res, ua).toEqual({ status: 200, to: null });
    }
    const safari = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
    expect(await hit('https://dehub.io/mal', { 'Sec-Fetch-Mode': 'navigate', 'User-Agent': safari }))
      .toEqual({ status: 302, to: '/_handoff-out?next=%2Fmal' });
  });

  it('folds www into the apex on both domains', async () => {
    expect(await hit('https://www.riftn.com/mal?x=1')).toEqual({ status: 301, to: 'https://riftn.com/mal?x=1' });
    expect(await hit('https://www.dehub.io/mal')).toEqual({ status: 301, to: 'https://riftn.com/mal' });
  });
});

describe('dehub.io sitemaps list the old addresses', () => {
  const googlebot = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

  it('answers sitemap files on dehub.io instead of forwarding them', async () => {
    // A fresh edge hit keeps sitemap generation out of this routing test.
    vi.stubGlobal('caches', { default: {
      match: async (key: Request) => new URL(key.url).hostname === 'dehub.io'
        ? new Response('<urlset/>', { headers: { 'X-Sitemap-Built': String(Date.now()) } })
        : undefined,
    } });
    for (const path of ['/sitemap.xml', '/sitemap-static.xml', '/sitemap-posts-1.xml', '/sitemap-profiles-2.xml', '/sitemap-bounties.xml']) {
      expect(await hit(`https://dehub.io${path}`, { 'User-Agent': googlebot }), path).toEqual({ status: 200, to: null });
    }
    // Only sitemap files: a page that merely starts with the word still forwards.
    expect(await hit('https://dehub.io/sitemap', { 'User-Agent': googlebot }))
      .toEqual({ status: 301, to: 'https://riftn.com/sitemap' });
  });

  it('rewrites a riftn.com sitemap to the dehub.io addresses', () => {
    const xml = oldAddressSitemapXml([
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
      '  <url>',
      '    <loc>https://riftn.com/guides/x?hl=es</loc>',
      '    <lastmod>2026-09-01</lastmod>',
      '    <xhtml:link rel="alternate" hreflang="en" href="https://riftn.com/guides/x"/>',
      '    <image:image><image:loc>https://riftn.com/og/x.jpg</image:loc></image:image>',
      '  </url>',
      '  <url><loc>https://riftn.com</loc><lastmod>2026-12-01T10:00:00Z</lastmod></url>',
      '</urlset>',
    ].join('\n'));
    expect(xml).toContain('<loc>https://dehub.io/guides/x?hl=es</loc>');
    expect(xml).toContain('<loc>https://dehub.io</loc>');
    // An old address last changed the day it started forwarding.
    expect(xml).toContain('<lastmod>2026-11-03</lastmod>');
    expect(xml).toContain('<lastmod>2026-12-01T10:00:00Z</lastmod>');
    expect(xml).not.toContain('xhtml:link');
    expect(xml).toContain('<image:loc>https://riftn.com/og/x.jpg</image:loc>');
    expect(xml).not.toContain('<loc>https://riftn.com');
  });

  it('lists old posts by number, the address Google holds for them', () => {
    const post = { tokenId: 2608, slug: 'second-drop', name: 'A long enough caption to clear the sitemap quality bar easily. '.repeat(4), createdAt: '2026-09-01T00:00:00Z' };
    expect(postSitemapXml([post])).toContain('<loc>https://riftn.com/app/post/second-drop</loc>');
    expect(oldAddressSitemapXml(postSitemapXml([post], { byNumber: true })))
      .toContain('<loc>https://dehub.io/app/post/2608</loc><lastmod>2026-11-03</lastmod>');
  });
});

describe('old @name@dehub.io fediverse handles', () => {
  const relayed = async (url: string, method = 'GET') => {
    const seen: { url: string; host: string | null }[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      seen.push({ url: String(input), host: new Headers(init?.headers).get('x-ap-host') });
      return new Response('{}', { status: 200, headers: { 'content-type': 'application/activity+json' } });
    }) as typeof fetch;
    try {
      const res = await worker.fetch(new Request(url, { method, headers: { Accept: 'application/activity+json' }, body: method === 'POST' ? '{}' : undefined }), {});
      expect(res.status, url).toBe(200);
      expect(res.headers.get('Location'), url).toBeNull();
      return { status: res.status, seen };
    } finally {
      globalThis.fetch = realFetch;
    }
  };

  it('answers WebFinger and the old actor on dehub.io, telling the API which host was asked', async () => {
    const finger = await relayed('https://dehub.io/.well-known/webfinger?resource=acct:mal@dehub.io');
    expect(finger.seen[0]).toEqual({ url: 'https://api.dehub.io/api/ap/webfinger?resource=acct:mal@dehub.io', host: 'dehub.io' });
    const actor = await relayed('https://dehub.io/ap/users/mal');
    expect(actor.status).toBe(200);
    expect(actor.seen[0]).toEqual({ url: 'https://api.dehub.io/api/ap/users/mal', host: 'dehub.io' });
  });

  it('takes deliveries to the old inboxes', async () => {
    const inbox = await relayed('https://dehub.io/ap/users/mal/inbox', 'POST');
    expect(inbox.seen[0]).toEqual({ url: 'https://api.dehub.io/api/ap/users/mal/inbox', host: 'dehub.io' });
  });

  it('still forwards everything else under /ap to riftn.com', async () => {
    expect(await hit('https://dehub.io/ap/posts/42')).toEqual({ status: 301, to: 'https://riftn.com/ap/posts/42' });
  });
});
