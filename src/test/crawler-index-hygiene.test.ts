// @vitest-environment node
/**
 * The worker decides what a crawler may put in the index, and every leak here
 * looked healthy from the outside: a 200 with a plausible title.
 *
 *  - The homepage copied the request's query into its canonical, so every
 *    /?utm_source=…, /?fbclid=… and /?hl=xx declared itself the homepage.
 *  - A deleted or made-up bounty, event, stage, store, flow, pack or proposal
 *    answered 200 with the generic card, and so did an upstream timeout.
 *  - Any missing file (/x.pdf, /.env, /ads.txt) got the SPA shell at 200 with
 *    `index, follow`.
 *
 * These run the real request handler against stubbed upstreams, so they pin
 * status codes and headers rather than how the code happens to be spelled.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker, { isAiTrainingBotUa, legacyStreamRedirect, isBountyIndexable, isFilePath, setPageUrl, stylePrerendered, withoutAppEscape } from '../../CLOUDFLARE_WORKER_SEO.js';
import { isBountyIndexable as spaIsBountyIndexable } from '@/features/work/seo';

const ROOT = resolve(__dirname, '../..');
const GOOGLEBOT =
  'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.6422.76 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
const FACEBOOK = 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)';
const CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36';

const SHELL =
  '<!doctype html><html lang="en"><head><meta charset="UTF-8"><title>Riftn — Open Source, User Owned Social Media</title><meta name="robots" content="index, follow"></head><body><div id="root"></div></body></html>';

/** The ssr-seo function's default page: every URL built from original_url. */
function fnHomepage(originalUrl: string) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Riftn — Open Source, User Owned &amp; Censorship Resistant Media</title>
<meta name="description" content="x">
<link rel="canonical" href="${originalUrl}">
<meta property="og:url" content="${originalUrl}">
<meta property="og:title" content="Riftn">
<meta name="twitter:url" content="${originalUrl}">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Riftn","sameAs":["https://x.com/DeHubApp"]}</script>
</head>
<body><h1>Riftn</h1><nav><a href="https://riftn.com/app/explore">Explore</a> <a href="https://riftn.com/app/stages">Stages</a> <a href="https://riftn.com/app/stake">Stake</a> <a href="https://riftn.com/guides">Blog</a></nav></body>
</html>`;
}

type Upstream = (url: URL) => Response | Promise<Response> | undefined;
let upstream: Upstream;
const upstreamCalls: string[] = [];

/** Static files the fake asset layer has. Anything else gets the SPA shell. */
const ASSET_FILES: Record<string, [string, string]> = {
  '/robots.txt': ['text/plain', 'User-agent: *'],
  '/sw.js': ['text/javascript', '//'],
  '/manual/guide.pdf': ['application/pdf', '%PDF'],
  '/seo-i18n.json': [
    'application/json',
    JSON.stringify({
      '/': {
        en: { title: 'Riftn — Open Source, User Owned Social Media', description: 'desc' },
        es: { title: 'Riftn ES', description: 'desc es', h1: 'Riftn ES', body: '<p>cuerpo</p>' },
      },
    }),
  ],
};

function makeEnv() {
  return {
    ASSETS: {
      fetch: vi.fn(async (input: Request | URL | string) => {
        const u = new URL(typeof input === 'string' ? input : 'url' in input ? input.url : input.href);
        const file = ASSET_FILES[u.pathname];
        if (file) return new Response(file[1], { status: 200, headers: { 'Content-Type': file[0] } });
        if (u.pathname.startsWith('/docs-content/')) return new Response('nope', { status: 404 });
        return new Response(SHELL, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }),
    },
  };
}

async function get(path: string, ua = GOOGLEBOT, host = 'https://riftn.com') {
  const res = await worker.fetch(new Request(`${host}${path}`, { headers: { 'User-Agent': ua } }), makeEnv(), {
    waitUntil() {},
  });
  const body = res.status === 301 || res.status === 302 ? '' : await res.text();
  return {
    status: res.status,
    location: res.headers.get('Location'),
    robots: res.headers.get('X-Robots-Tag'),
    usage: res.headers.get('Content-Signal'),
    retryAfter: res.headers.get('Retry-After'),
    body,
  };
}

const tag = (html: string, re: RegExp) => (html.match(re) || [])[1];
const canonicalOf = (html: string) => tag(html, /<link rel="canonical" href="([^"]*)">/);

describe('public feedback and private account pages', () => {
  const bing = 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)';
  it('shares only the public introduction at a single address', async () => {
    const page = await get('/feedback?source=migration', bing);
    expect(page.status).toBe(200);
    expect(page.usage).toBe('search=yes, ai-input=yes, ai-train=yes');
    expect(page.robots).toBeNull();
    expect(page.body).not.toContain('noindex');
    expect(canonicalOf(page.body)).toBe('https://riftn.com/feedback');
    expect(page.body).toContain('<h1>Share your experience with Riftn</h1>');
    expect(upstreamCalls).toEqual([]);
  });
  it.each(['feedback', 'fractions', 'stores', 'leaderboard'])('consolidates the plain /app/%s alias', async key => {
    const response = await get('/app/' + key, bing);
    expect(response.status).toBe(301);
    expect(response.location).toBe('https://riftn.com/' + key);
  });
  it('preserves the selected marketplace tab', async () => {
    expect((await get('/app/fractions?tab=nfts', bing)).status).toBe(200);
  });
  it.each(['/app', '/app/profile', '/app/messages', '/app/messages?chat=public', '/app/notifications', '/app/settings', '/app/wallet'])('keeps %s out of search', async path => {
    const page = await get(path, bing);
    expect(page.robots).toContain('noindex');
    expect(page.body).toContain('noindex');
  });
});
const ogUrlOf = (html: string) => tag(html, /<meta property="og:url" content="([^"]*)">/);
const twitterUrlOf = (html: string) => tag(html, /<meta name="twitter:url" content="([^"]*)">/);

beforeEach(() => {
  upstreamCalls.length = 0;
  upstream = () => undefined;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request | URL | string) => {
      const u = new URL(typeof input === 'string' ? input : 'url' in input ? input.url : input.href);
      upstreamCalls.push(u.toString());
      const answer = await upstream(u);
      if (answer) return answer;
      if (u.hostname === 'api.dehub.io') return Response.json({ result: [] });
      return new Response('not stubbed', { status: 404 });
    }),
  );
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('homepage canonical', () => {
  beforeEach(() => {
    upstream = (u) => {
      if (u.pathname.endsWith('/ssr-seo')) {
        return new Response(fnHomepage(u.searchParams.get('original_url') || ''), {
          headers: { 'Content-Type': 'text/html' },
        });
      }
      return undefined;
    };
  });

  for (const q of ['?utm_source=x&utm_medium=social', '?fbclid=XYZ', '?gclid=1', '?ref=abc', '?type=new']) {
    it(`does not self-canonicalise /${q}`, async () => {
      const { status, body } = await get(`/${q}`);
      expect(status).toBe(200);
      expect(canonicalOf(body)).toBe('https://riftn.com/');
      expect(ogUrlOf(body)).toBe('https://riftn.com/');
      expect(twitterUrlOf(body)).toBe('https://riftn.com/');
      expect(body.match(/rel="canonical"/g)).toHaveLength(1);
    });
  }

  // A language the homepage is not translated into is not a page at all: the
  // crawler is sent to the one it would duplicate (see localizePage).
  for (const q of ['?hl=xx', '?hl=zz', '?hl=en']) {
    it(`301s /${q} to the bare homepage`, async () => {
      const { status, location } = await get(`/${q}`);
      expect(status).toBe(301);
      expect(location).toBe('https://riftn.com/');
    });
  }

  it('keeps the ?hl= self-canonical for a locale the page is translated into', async () => {
    const { body } = await get('/?hl=es&utm_source=x');
    expect(canonicalOf(body)).toBe('https://riftn.com/?hl=es');
    expect(ogUrlOf(body)).toBe('https://riftn.com/?hl=es');
    expect(twitterUrlOf(body)).toBe('https://riftn.com/?hl=es');
  });

  it('canonicalises a mirror host onto dehub.io', async () => {
    const { body } = await get('/?ref=abc', GOOGLEBOT, 'https://staging.dehub.io');
    expect(canonicalOf(body)).toBe('https://riftn.com/');
  });

  it('links the canonical twins, not /app/* or the /guides redirect', async () => {
    const { body } = await get('/');
    for (const bad of ['/app/explore"', '/app/stages"', '/app/stake"', 'dehub.io/guides"']) {
      expect(body, bad).not.toContain(bad);
    }
    expect(body).toContain('href="https://riftn.com/stages"');
    expect(body).toContain('href="https://riftn.com/stake"');
    expect(body).toContain('href="https://riftn.com/docs/blog"');
  });

  it('publishes the current brand profiles and not the dead CoinGecko page', async () => {
    const { body } = await get('/');
    expect(body).toContain('https://www.instagram.com/riftn_com/');
    expect(body).toContain('https://www.tiktok.com/@riftn_com');
    expect(body).not.toContain('coingecko.com');
  });
});

describe('setPageUrl', () => {
  it('replaces every copy and adds what is missing', () => {
    const html = '<html><head><link rel="canonical" href="https://x/?a=1" /><meta property="og:url" content="https://x/?a=1"></head><body></body></html>';
    const out = setPageUrl(html, 'https://riftn.com/');
    expect(out.match(/rel="canonical"/g)).toHaveLength(1);
    expect(canonicalOf(out)).toBe('https://riftn.com/');
    expect(ogUrlOf(out)).toBe('https://riftn.com/');
    expect(out).not.toContain('twitter:url');
  });
});

describe('entity misses', () => {
  const ENTITY_PATHS = [
    '/bounty/999999',
    '/events/99999999',
    '/stages/9999999',
    '/stage/0123456789abcdef0123',
    '/stores/0123456789abcdef',
    '/creator/flow/abcdef12',
    '/governance/0123456789abcdef',
    '/packs/no-such-pack',
    '/dex/base/0x0000000000000000000000000000000000000001',
  ];

  it('404s a row that does not exist, noindex', async () => {
    upstream = (u) => (u.hostname.endsWith('supabase.co') && u.pathname.includes('/rest/v1/') ? Response.json([]) : undefined);
    for (const path of ENTITY_PATHS) {
      const res = await get(path);
      expect(res.status, path).toBe(404);
      expect(res.robots, path).toBe('noindex');
    }
  });

  it('tells a search engine to come back when the table cannot be read', async () => {
    upstream = (u) => (u.pathname.includes('/rest/v1/') ? new Response('boom', { status: 500 }) : undefined);
    for (const path of ENTITY_PATHS) {
      const res = await get(path);
      expect(res.status, path).toBe(503);
      expect(res.retryAfter, path).toBe('120');
      expect(res.robots, path).toBe('noindex');
    }
  });

  it('still gives a link previewer the card when the table cannot be read', async () => {
    upstream = (u) => (u.pathname.includes('/rest/v1/') ? new Response('boom', { status: 500 }) : undefined);
    const res = await get('/bounty/999999', FACEBOOK);
    expect(res.status).toBe(200);
    expect(res.robots).toBe('noindex');
    expect(res.body).toContain('og:image');
  });

  it('404s a mini app slug with no app, instead of the homepage card', async () => {
    upstream = (u) => (u.hostname.endsWith('supabase.co') && u.pathname.includes('/rest/v1/') ? Response.json([]) : undefined);
    const res = await get('/apps/no-such-app');
    expect(res.status).toBe(404);
    expect(res.robots).toBe('noindex');
  });

  it('renders a pack and a DEX pool for crawlers instead of the noindexed shell', async () => {
    upstream = (u) => {
      if (!u.pathname.includes('/rest/v1/')) return undefined;
      if (u.pathname.endsWith('/creator_packs')) {
        return Response.json([{ slug: 'lofi-drums', name: 'Lofi Drums', kind: 'audio', cover_url: null, item_count: 12, created_at: '2026-09-01T00:00:00Z' }]);
      }
      if (u.pathname.endsWith('/dex_pools')) {
        return Response.json([{ chain: 'base', token_address: '0x0000000000000000000000000000000000000001', name: 'Test Token', symbol: 'TST' }]);
      }
      return Response.json([]);
    };
    const pack = await get('/packs/lofi-drums');
    expect(pack.status).toBe(200);
    expect(canonicalOf(pack.body)).toBe('https://riftn.com/packs/lofi-drums');
    const pool = await get('/dex/base/0x0000000000000000000000000000000000000001');
    expect(pool.status).toBe(200);
    expect(canonicalOf(pool.body)).toBe('https://riftn.com/dex/base/0x0000000000000000000000000000000000000001');
  });

  it('404s a store id that cannot be a store', async () => {
    const res = await get('/stores/nope');
    expect(res.status).toBe(404);
    expect(res.robots).toBe('noindex');
  });

  it('keeps a noindex on the cinema title fallback', async () => {
    const res = await get('/cinema/film/zzzzzz');
    expect(res.status).toBe(200);
    expect(res.robots).toBe('noindex, follow');
  });
});

describe('posts with little to say', () => {
  const page = `<!DOCTYPE html><html lang="en"><head><title>gm by mal | Riftn</title>
<link rel="canonical" href="https://riftn.com/app/post/123"><meta property="og:title" content="gm">
<meta property="og:image" content="https://riftn.com/a.jpg"></head><body><main><h1>gm</h1></main></body></html>`;
  const post = (record: Record<string, unknown> | null) => {
    upstream = (u) => {
      if (u.pathname.endsWith('/ssr-seo')) return new Response(page, { headers: { 'Content-Type': 'text/html' } });
      if (u.pathname === '/api/nft_info/123') return record ? Response.json({ result: { tokenId: 123, ...record } }) : new Response('', { status: 500 });
      return undefined;
    };
  };
  const NOINDEX = '<meta name="robots" content="noindex, follow">';

  it('stay open to readers with their share card, and out of search', async () => {
    post({ name: 'gm', description: 'have a good one', commentCount: 2 });
    const res = await get('/app/post/123');
    expect(res.status).toBe(200);
    expect(res.body).toContain(NOINDEX);
    expect((await get('/app/post/123', FACEBOOK)).body).toContain('property="og:title"');
  });

  it('are the only ones: a paragraph, or three comments, belongs in search', async () => {
    for (const record of [{ name: 'gm', description: 'One long walk through the city. '.repeat(9) }, { name: 'gm', commentCount: 3 }]) {
      post(record);
      expect((await get('/app/post/123')).body).not.toContain('noindex');
    }
  });

  it('are not guessed at when the post could not be read', async () => {
    post(null);
    expect((await get('/app/post/123')).body).not.toContain('noindex');
  });
});

describe('proxied render failures', () => {
  it('503s a search engine when the ssr function errors', async () => {
    upstream = (u) => (u.pathname.endsWith('/ssr-seo') ? new Response('err', { status: 502 }) : undefined);
    const res = await get('/app/post/123');
    expect(res.status).toBe(503);
    expect(res.retryAfter).toBe('120');
  });

  it('503s a search engine when the ssr function times out or throws', async () => {
    upstream = (u) => {
      if (u.pathname.endsWith('/ssr-seo')) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
      return undefined;
    };
    const res = await get('/app/post/123');
    expect(res.status).toBe(503);
    expect(res.robots).toBe('noindex');
  });

  it('503s instead of 404 when the fn misses a post the API still has or cannot answer for', async () => {
    const notFoundPage = new Response('<html><head><title>Not Found | Riftn</title></head><body></body></html>', {
      status: 404,
      headers: { 'Content-Type': 'text/html', 'X-DeHub-NotFound': '1' },
    });
    for (const api of [
      () => new Response('{"statusCode":429}', { status: 429 }),
      () => Response.json({ result: { tokenId: 123 } }),
    ]) {
      upstream = (u) => {
        if (u.pathname.endsWith('/ssr-seo')) return notFoundPage.clone();
        if (u.pathname === '/api/nft_info/123') return api();
        return undefined;
      };
      const res = await get('/app/post/123');
      expect(res.status).toBe(503);
      expect(res.retryAfter).toBe('120');
    }
  });

  it('410s a post the API says is gone', async () => {
    upstream = (u) => {
      if (u.pathname.endsWith('/ssr-seo')) {
        return new Response('<html><head><title>Not Found | Riftn</title></head><body></body></html>', {
          status: 404,
          headers: { 'Content-Type': 'text/html', 'X-DeHub-NotFound': '1' },
        });
      }
      if (u.pathname === '/api/nft_info/123') return Response.json({ error: 'Post not found' }, { status: 404 });
      return undefined;
    };
    const res = await get('/app/post/123');
    // Gone for good: 410, so search engines drop it on the first visit.
    expect(res.status).toBe(410);
    expect(res.robots).toBe('noindex');
  });

  it('keeps a 404 (not 410) for a video that is still encoding or failed', async () => {
    upstream = (u) => {
      if (u.pathname.endsWith('/ssr-seo')) {
        return new Response('<html><head><title>Not Found | Riftn</title></head><body></body></html>', {
          status: 404,
          headers: { 'Content-Type': 'text/html', 'X-DeHub-NotFound': '1' },
        });
      }
      if (u.pathname === '/api/nft_info/123') return Response.json({ error: 'Post not found', processing: true }, { status: 404 });
      return undefined;
    };
    const res = await get('/app/post/123');
    expect(res.status).toBe(404);
  });

  it('keeps the fallback card for a previewer on the same failure', async () => {
    upstream = (u) => (u.pathname.endsWith('/ssr-seo') ? new Response('err', { status: 502 }) : undefined);
    const res = await get('/app/post/123', FACEBOOK);
    expect(res.status).toBe(200);
    expect(res.body).toContain('Post on Riftn');
  });
});

describe('post asked for by its slug', () => {
  const page = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>Sun and snow | a photo by mal on Riftn</title>
<link rel="canonical" href="https://riftn.com/app/post/123">
<meta property="og:url" content="https://riftn.com/app/post/123"></head>
<body><h1>Sun and snow</h1></body></html>`;

  it('keeps the slug as canonical when the record read is rate-limited', async () => {
    upstream = (u) => {
      if (u.pathname === '/api/article/sun-and-snow') return Response.json({ result: true, tokenId: 123 });
      if (u.pathname.endsWith('/ssr-seo')) return new Response(page, { headers: { 'Content-Type': 'text/html' } });
      if (u.pathname === '/api/nft_info/123') return new Response('{"statusCode":429}', { status: 429 });
      return undefined;
    };
    const res = await get('/app/post/sun-and-snow');
    expect(res.status).toBe(200);
    expect(canonicalOf(res.body)).toBe('https://riftn.com/app/post/sun-and-snow');
    expect(ogUrlOf(res.body)).toBe('https://riftn.com/app/post/sun-and-snow');
  });
});

describe('a creator\'s own post address, /<handle>/<title>', () => {
  it('301s to the canonical post and keeps the query', async () => {
    upstream = (u) => u.pathname === '/api/article/moggel/bottomless-abyss'
      ? Response.json({ result: true, tokenId: 42, articleSlug: 'bottomless-abyss-42', handle: 'moggel' })
      : undefined;
    for (const ua of [GOOGLEBOT, CHROME]) {
      const res = await get('/moggel/Bottomless-Abyss?ref=x', ua);
      expect(res.status).toBe(301);
      expect(res.location).toBe('https://riftn.com/app/post/bottomless-abyss-42?ref=x');
    }
  });

  it('leaves app routes and unknown titles alone', async () => {
    upstream = (u) => u.pathname.startsWith('/api/article/') ? new Response('{}', { status: 404 }) : undefined;
    const res = await get('/moggel/not-a-post', CHROME);
    expect(res.location ?? '').not.toContain('/app/post/');
    upstreamCalls.length = 0;
    await get('/docs/terms-of-service', CHROME);
    expect(upstreamCalls.some((c) => c.includes('/api/article/docs/'))).toBe(false);
  });
});

describe('files that are not there', () => {
  for (const path of ['/x.pdf', '/missing.xhtml', '/.env', '/index.php', '/wp-login.php', '/ads.txt', '/sitemap-blog.xml', '/.well-known/security.txt', '/og-missing.png', '/.git/config']) {
    it(`404s ${path} for crawlers and browsers alike`, async () => {
      for (const ua of [GOOGLEBOT, CHROME]) {
        const res = await get(path, ua);
        expect(res.status, `${path} ${ua.slice(0, 20)}`).toBe(404);
        expect(res.robots).toBe('noindex');
      }
    });
  }

  it('serves files that exist', async () => {
    for (const path of ['/robots.txt', '/sw.js', '/manual/guide.pdf']) {
      expect((await get(path, CHROME)).status, path).toBe(200);
    }
  });

  it('leaves extensionless .well-known paths and .html alone', async () => {
    expect((await get('/.well-known/change-password', CHROME)).status).toBe(200);
    expect((await get('/explore/index.html', CHROME)).status).toBe(200);
  });

  it('tells a file from a page', () => {
    expect(isFilePath('/uploads/DeHub-English-Whitepaper.pdf')).toBe(true);
    expect(isFilePath('/.env')).toBe(true);
    expect(isFilePath('/.well-known/security.txt')).toBe(true);
    expect(isFilePath('/.well-known/change-password')).toBe(false);
    expect(isFilePath('/some.slug')).toBe(false);
    expect(isFilePath('/explore/index.html')).toBe(false);
  });

  it('sends the legacy whitepaper PDFs to the docs', async () => {
    for (const path of ['/uploads/DeHub-English-Whitepaper.pdf', '/uploads/DeHub%20White%20Paper.pdf', '/uploads/dehub_litepaper_v2.pdf']) {
      const res = await get(path, CHROME);
      expect(res.status, path).toBe(301);
      expect(res.location).toBe('https://riftn.com/docs');
    }
  });
});

describe('URL-space redirects', () => {
  it('sends the old relative Telegram link to the current contact page', async () => {
    for (const ua of [GOOGLEBOT, CHROME]) {
      expect(await get('/t.me/dehubofficial', ua)).toMatchObject({ status: 301, location: 'https://riftn.com/docs/contact' });
    }
  });

  it('sends the retired prize draws page to the arcade', async () => {
    for (const ua of [GOOGLEBOT, CHROME]) for (const path of ['/raffle', '/app/raffle']) {
      expect(await get(path, ua), path).toMatchObject({ status: 301, location: 'https://riftn.com/arcade' });
    }
  });

  it('lowercases docs and blog paths', async () => {
    expect(await get('/Docs')).toMatchObject({ status: 301, location: 'https://riftn.com/docs' });
    expect(await get('/DOCS/FAQ')).toMatchObject({ status: 301, location: 'https://riftn.com/docs/faq' });
    expect(await get('/Guides/What-Is-Dehub')).toMatchObject({
      status: 301,
      location: 'https://riftn.com/guides/what-is-dehub',
    });
    expect(await get('/Guides')).toMatchObject({ status: 301, location: 'https://riftn.com/docs/blog' });
  });

  it('301s /index.html to the homepage', async () => {
    expect(await get('/index.html', CHROME)).toMatchObject({ status: 301, location: 'https://riftn.com/' });
  });

  it('301s a profile deep path to the profile', async () => {
    expect(await get('/aaron/anything/deeper')).toMatchObject({ status: 301, location: 'https://riftn.com/aaron' });
    expect(await get('/@aaron/x', CHROME)).toMatchObject({ status: 301, location: 'https://riftn.com/aaron' });
  });

  it('renders /%40user as the /@user profile for crawlers', async () => {
    upstream = (u) => {
      if (!u.pathname.endsWith('/ssr-seo')) return undefined;
      const user = (u.searchParams.get('path') || '').replace('/@', '');
      return new Response(
        `<!DOCTYPE html><html><head><title>Join @${user} on Riftn today!</title><link rel="canonical" href="https://riftn.com/${user}"></head><body><p>hi</p></body></html>`,
        { headers: { 'Content-Type': 'text/html' } },
      );
    };
    const res = await get('/%40aaron');
    expect(res.status).toBe(200);
    expect(upstreamCalls.some((c) => new URL(c).searchParams.get('path') === '/@aaron')).toBe(true);
    expect(canonicalOf(res.body)).toBe('https://riftn.com/aaron');
  });
});

describe('one address per person and per sitemap', () => {
  const named = (handle: string) => (u: URL) => u.pathname.endsWith('/ssr-seo') ? new Response(
    `<!DOCTYPE html><html><head><title>Join @${handle} on Riftn today!</title><link rel="canonical" href="https://riftn.com/${handle}"></head><body><p>hi</p></body></html>`,
    { headers: { 'Content-Type': 'text/html' } },
  ) : undefined;

  it.each(['/oldname', '/0x9751f4b3b2a2c0a1f0e0d0c0b0a0908070605040', '/@oldname?ref=x'])('301s %s to the current handle', async (path) => {
    upstream = named('newname');
    expect(await get(path)).toMatchObject({ status: 301, location: 'https://riftn.com/newname' });
  });

  it('serves the current handle, in any letter case, without a redirect', async () => {
    upstream = named('newname');
    for (const path of ['/newname', '/NewName', '/@newname']) expect((await get(path)).status, path).toBe(200);
  });

  it('sends the sitemap names crawlers guess to the real one', async () => {
    for (const path of ['/sitemap_index.xml', '/sitemaps.xml', '/sitemap-index.xml', '/sitemap.txt', '/sitemap.xml.gz']) {
      expect(await get(path), path).toMatchObject({ status: 301, location: 'https://riftn.com/sitemap.xml' });
    }
  });
});

describe('noindexed SPA shell', () => {
  it('says noindex in the meta as well as the header', async () => {
    for (const path of ['/app/messages', '/dex/base/not-a-token', '/explore?app=1']) {
      const res = await get(path, CHROME);
      expect(res.robots, path).toBe('noindex, follow');
      expect(res.body, path).toContain('<meta name="robots" content="noindex, follow">');
      expect(res.body, path).not.toContain('content="index, follow"');
    }
  });

  it('leaves the shell alone where it is meant to rank', async () => {
    const res = await get('/explore', CHROME);
    expect(res.robots).toBeNull();
    expect(res.body).toContain('content="index, follow"');
  });
});

describe('what a search engine finds on an app screen', () => {
  const BINGBOT =
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/116.0.1938.76 Safari/537.36';

  it('is a small page that loads no release files, still under the noindex', async () => {
    for (const path of ['/app/messages', '/app/wallet', '/delete-account', '/docs/quickstart']) {
      for (const ua of [BINGBOT, GOOGLEBOT]) {
        const res = await get(path, ua);
        expect(res.status, path).toBe(200);
        expect(res.robots, path).toBe('noindex, follow');
        expect(res.body, path).toContain('<meta name="robots" content="noindex, follow">');
        expect(res.body, path).not.toContain('id="root"');
        expect(res.body, path).not.toMatch(/<script[^>]+src=|modulepreload|\/assets\//);
        expect(res.body.match(/<h1/g), path).toHaveLength(1);
        expect(tag(res.body, /<title>([^<]*)<\/title>/).length, path).toBeGreaterThan(30);
        expect(tag(res.body, /<meta name="description" content="([^"]*)">/).length, path).toBeGreaterThan(110);
        expect(res.body.match(/<img(?![^>]*\balt=")[^>]*>/), path).toBeNull();
      }
    }
  });

  it('never puts an id or an address in the title', async () => {
    const res = await get('/dex/base/not-a-token', BINGBOT);
    expect(tag(res.body, /<title>([^<]*)<\/title>/)).toBe('Dex: a screen inside the Riftn app');
  });

  it('leaves people and link previews with the app', async () => {
    for (const ua of [CHROME, FACEBOOK]) expect((await get('/app/messages', ua)).body, ua).toContain('id="root"');
  });

  it('carries no ?app=1 link, while a link preview page keeps it', async () => {
    for (const path of ['/pricing', '/explore', '/docs/contact']) {
      const bot = await get(path, BINGBOT);
      expect(bot.status, path).toBe(200);
      expect(bot.body, path).not.toMatch(/[?;&]app=1/);
      expect(canonicalOf(bot.body), path).toBe(`https://riftn.com${path}`);
    }
    expect((await get('/pricing', FACEBOOK)).body).toContain('href="https://riftn.com/pricing?app=1"');
  });

  it('takes only the escape out of a link', () => {
    const cases = [
      ['https://riftn.com/a?app=1', 'https://riftn.com/a'],
      ['https://riftn.com/a?x=2&amp;app=1', 'https://riftn.com/a?x=2'],
      ['https://riftn.com/a?x=2&app=1&amp;y=3#top', 'https://riftn.com/a?x=2&amp;y=3#top'],
      ['https://riftn.com/a?app=1#top', 'https://riftn.com/a#top'],
      ['https://riftn.com/a?app=12&amp;b=1', 'https://riftn.com/a?app=12&amp;b=1'],
      ['https://riftn.com/a?myapp=1', 'https://riftn.com/a?myapp=1'],
      ['#app=1', '#app=1'],
      ['/plain', '/plain'],
    ];
    for (const [from, to] of cases) expect(withoutAppEscape(`<a href="${from}">x</a>`)).toBe(`<a href="${to}">x</a>`);
    expect(withoutAppEscape('<p>add ?app=1 to the address</p>')).toBe('<p>add ?app=1 to the address</p>');
  });
});

describe('post sitemap pages', () => {
  it('404s a page the index does not list, without walking the feed', async () => {
    upstream = (u) =>
      u.hostname === 'api.dehub.io' && u.pathname === '/api/feed' ? Response.json({ result: [{ tokenId: 6200 }] }) : undefined;
    for (const path of ['/sitemap-posts-2.xml', '/sitemap-posts-99.xml', '/sitemap-posts-0.xml', '/sitemap-posts-01.xml']) {
      upstreamCalls.length = 0;
      const res = await get(path);
      expect(res.status, path).toBe(404);
      // At most the one single-row read that counts the pages.
      expect(upstreamCalls.length, path).toBeLessThanOrEqual(1);
      expect(upstreamCalls.every((c) => c.includes('limit=1&')), path).toBe(true);
    }
  });

  it('serves a page that is listed', async () => {
    vi.stubGlobal('caches', { default: { match: async () => undefined, put: async () => {} } });
    upstream = (u) =>
      u.hostname === 'api.dehub.io' && u.pathname === '/api/feed'
        ? Response.json({ result: [{ tokenId: 60001 }], pagination: { hasMore: false } })
        : undefined;
    const res = await get('/sitemap-posts-2.xml');
    expect(res.status).toBe(200);
  });
});

describe('bounty indexability', () => {
  const now = Date.parse('2026-09-29T00:00:00Z');
  it('drops an open bounty past its deadline, in the worker and the app alike', () => {
    for (const fn of [isBountyIndexable, spaIsBountyIndexable]) {
      expect(fn({ status: 'open', deadline: '2026-09-01T00:00:00Z' }, now)).toBe(false);
      expect(fn({ status: 'open', deadline: '2026-10-01T00:00:00Z' }, now)).toBe(true);
      expect(fn({ status: 'in_progress', deadline: null }, now)).toBe(true);
      expect(fn({ status: 'completed', deadline: null }, now)).toBe(false);
    }
  });
});

describe('site-wide crawler chrome', () => {
  it('links the canonical explore page and blog index', () => {
    const html = stylePrerendered('<html><head></head><body><p>x</p></body></html>');
    expect(html).toContain('href="https://riftn.com/explore">Open Riftn');
    expect(html).toContain('href="https://riftn.com/docs/blog">Blog');
    expect(html).not.toContain('/app/explore');
    expect(html).not.toContain('dehub.io/guides"');
  });
});

describe('robots.txt', () => {
  const robots = readFileSync(resolve(ROOT, 'public/robots.txt'), 'utf8');
  const groups = robots.split(/\n\s*\n/).filter((g) => /^User-agent:/im.test(g));
  const everyone = groups.find((g) => /^User-agent: \*$/m.test(g)) || '';
  const aiTraining = groups.find((g) => /^User-agent: Bytespider$/m.test(g)) || '';

  it('separates public previews, restricted crawlers and the default rules', () => {
    expect(groups).toHaveLength(3);
    const preview = groups.find((group) => /^User-agent: Twitterbot$/m.test(group)) || '';
    expect(preview.match(/^User-agent: .*$/gm)).toEqual(['User-agent: Twitterbot']);
    expect(preview.match(/^Allow: .*$/gm)).toEqual(['Allow: /']);
    expect(preview.match(/^Disallow: .*$/gm)).toEqual(['Disallow: /_api/', 'Disallow: /_sb/', 'Disallow: /api/']);
    expect(everyone).toBeTruthy();
    expect(aiTraining).toMatch(/^Disallow: \/$/m);
  });
  it('lets the major AI crawlers read Riftn under the rules for everyone', () => {
    for (const ua of ['GPTBot', 'CCBot', 'ClaudeBot', 'Claude-Web', 'anthropic-ai', 'Applebot-Extended']) {
      expect(robots).not.toMatch(new RegExp(`^User-agent: ${ua}$`, 'im'));
    }
  });
  it('leaves Google-Extended on the rules for everyone, so Gemini can ground answers on Riftn', () => {
    expect(robots).not.toMatch(/^User-agent: Google-Extended$/im);
  });
  it('keeps other previewers and search engines on the default rules', () => {
    // A named group replaces the * rules for that crawler, so naming one of
    // these would change what it may read.
    for (const ua of ['Googlebot', 'Bingbot', 'Applebot', 'facebookexternalhit', 'Discordbot',
      'TelegramBot', 'OAI-SearchBot', 'ChatGPT-User', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot']) {
      expect(robots).not.toMatch(new RegExp(`^User-agent: ${ua}$`, 'im'));
    }
  });
  it('keeps everyone else out of the API relays and the ?app=1 shell copies, and nothing else', () => {
    const disallows = everyone.match(/^Disallow: .*$/gm);
    expect(disallows).toEqual(['Disallow: /_api/', 'Disallow: /_sb/', 'Disallow: /api/', 'Disallow: /*?app=1', 'Disallow: /*&app=1']);
    const directives = robots.split('\n').map(line => line.split('#')[0].trim()).filter(Boolean);
    for (const rule of directives) expect(rule).toMatch(/^(User-agent|Allow|Disallow|Sitemap):\s+\S+/i);
    expect(robots).toContain('Sitemap: https://riftn.com/sitemap.xml');
  });
});

describe('AI crawlers', () => {
  const GPTBOT = 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot';
  const CLAUDEBOT = 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)';
  const CCBOT = 'CCBot/2.0 (https://commoncrawl.org/faq/)';
  const BYTESPIDER = 'Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider; spider-feedback@bytedance.com)';
  const META_AGENT = 'meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)';

  it('let the major AI crawlers read members\' pages', async () => {
    for (const ua of [GPTBOT, CLAUDEBOT, CCBOT, 'Mozilla/5.0 (compatible; Applebot-Extended/0.1)', 'anthropic-ai', 'Claude-Web/1.0']) {
      expect(isAiTrainingBotUa(ua), ua).toBe(false);
      for (const path of ['/explore', '/maldoteth', '/app/post/7001']) {
        expect((await get(path, ua)).status, `${ua} ${path}`).not.toBe(403);
      }
    }
  });
  it('give aggressive scrapers a 403 on pages, relays and files', async () => {
    for (const ua of [BYTESPIDER, META_AGENT]) {
      for (const path of ['/explore', '/maldoteth', '/app/post/7001', '/docsfake', '/_api/api/feed',
        '/premiumfan', '/compare/x', '/creators', '/bridgetjones']) {
        const res = await get(path, ua);
        expect(res.status, `${ua} ${path}`).toBe(403);
      }
    }
  });
  it('may read what Riftn publishes about itself, as robots.txt says', async () => {
    for (const path of ['/', '/llms.txt', '/docs', '/docs/faq', '/guides/what-is-dehub', '/rss.xml',
      '/compare', '/glossary', '/pricing', '/premium', '/connect', '/connect/claude', '/creator']) {
      expect((await get(path, BYTESPIDER)).status, path).not.toBe(403);
    }
    const robots = readFileSync(resolve(ROOT, 'public/robots.txt'), 'utf8');
    for (const allow of ['Allow: /$', 'Allow: /llms.txt', 'Allow: /docs', 'Allow: /guides/', 'Allow: /blog',
      'Allow: /compare$', 'Allow: /glossary$', 'Allow: /connect/']) {
      expect(robots).toContain(allow);
    }
  });
  it('can still read robots.txt', async () => {
    expect((await get('/robots.txt', BYTESPIDER)).status).toBe(200);
  });
  it('leave search engines, previews and AI search fetchers alone', async () => {
    const allowed = [
      GOOGLEBOT, FACEBOOK, CHROME,
      'Twitterbot/1.0',
      'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
      'TelegramBot (like TwitterBot)',
      'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot',
      'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot',
      'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-SearchBot/1.0; +Claude-SearchBot@anthropic.com)',
      'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-User/1.0; +Claude-User@anthropic.com)',
      'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)',
      'meta-externalfetcher/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)',
    ];
    for (const ua of allowed) {
      expect((await get('/robots.txt', ua)).status, ua).toBe(200);
      expect(isAiTrainingBotUa(ua), ua).toBe(false);
    }
  });
});

describe('edge rate limits', () => {
  const limiter = (allow: boolean) => ({ limit: vi.fn(async () => ({ success: allow })) });
  async function hit(path: string, ua: string, bindings: Record<string, unknown>, init: RequestInit = {}) {
    const env = { ...makeEnv(), ...bindings };
    const headers = new Headers(init.headers);
    headers.set('User-Agent', ua);
    headers.set('CF-Connecting-IP', '203.0.113.7');
    const res = await worker.fetch(new Request(`https://riftn.com${path}`, { ...init, headers }), env, { waitUntil() {} });
    return res;
  }

  it('hold scripts to the limit, keyed on the visitor', async () => {
    const rl = limiter(false);
    const res = await hit('/explore', 'python-requests/2.32.3', { RL_SCRIPTED_CLIENTS: rl });
    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).toBe('60');
    expect(rl.limit).toHaveBeenCalledWith({ key: 'script:203.0.113.7' });
  });
  it('never count browsers, previews or search engines as scripts', async () => {
    const rl = limiter(false);
    for (const ua of [CHROME, GOOGLEBOT, FACEBOOK, 'Twitterbot/1.0', 'okhttp/4.12.0']) {
      expect((await hit('/robots.txt', ua, { RL_SCRIPTED_CLIENTS: rl })).status, ua).toBe(200);
    }
    expect(rl.limit).not.toHaveBeenCalled();
  });
  it('let everything through when the binding is missing or fails', async () => {
    expect((await hit('/robots.txt', 'curl/8.5.0', {})).status).toBe(200);
    const broken = { limit: vi.fn(async () => { throw new Error('down'); }) };
    expect((await hit('/robots.txt', 'curl/8.5.0', { RL_SCRIPTED_CLIENTS: broken })).status).toBe(200);
  });
  it('limit signed-out Mastodon reads but not apps with a token', async () => {
    const rl = limiter(false);
    const anon = await hit('/api/v1/timelines/public', CHROME, { RL_MASTODON_ANON: rl });
    expect(anon.status).toBe(429);
    expect(anon.headers.get('Access-Control-Allow-Origin')).toBe('*');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('[]', { status: 200 }));
    try {
      const authed = await hit('/api/v1/timelines/public', CHROME, { RL_MASTODON_ANON: rl }, { headers: { Authorization: 'Bearer abc' } });
      expect(authed.status).toBe(200);
    } finally {
      fetchSpy.mockRestore();
    }
    expect(rl.limit).toHaveBeenCalledTimes(1);
  });
});

describe('docs routes', () => {
  const surface = readFileSync(resolve(ROOT, 'src/pages/DocsSurface.tsx'), 'utf8');
  const routes = [...surface.matchAll(/<Route path="(\/docs\/[^"]+)"/g)]
    .map((m) => m[1])
    .filter((p) => !p.includes(':'));

  it('finds the docs router', () => {
    expect(routes.length).toBeGreaterThan(20);
    expect(routes).toContain('/docs/guidelines');
  });

  /**
   * /docs/guidelines was linked from the docs sidebar on every page and had no
   * entry in the worker, so every crawler that followed the link got a 404.
   * Any route the docs router serves has to be served to crawlers too: as a
   * page, a redirect, or a coming-soon noindex.
   */
  it('gives crawlers every route the docs router has', async () => {
    const missing: string[] = [];
    for (const path of routes) {
      const res = await get(path);
      if (res.status === 404) missing.push(path);
    }
    expect(missing).toEqual([]);
  });

  it('renders the community guidelines with the docs card', async () => {
    const res = await get('/docs/guidelines');
    expect(res.status).toBe(200);
    expect(res.body).toContain('Community Guidelines');
    expect(res.body).toContain('https://riftn.com/og/docs.jpg');
    expect(canonicalOf(res.body)).toBe('https://riftn.com/docs/guidelines');
  });
});

describe('old /stream/<id> video links', () => {
  it('move to the post instead of an empty page', () => {
    const res = legacyStreamRedirect(new Request('https://riftn.com/stream/955'));
    expect(res?.status).toBe(301);
    expect(res?.headers.get('Location')).toBe('https://riftn.com/app/post/955');
  });
  it('leave the Live page and everything else alone', () => {
    for (const url of ['https://riftn.com/stream', 'https://riftn.com/stream/abc', 'https://dehub.io/stream/955']) {
      expect(legacyStreamRedirect(new Request(url)), url).toBeNull();
    }
  });
});

describe("someone's year, /<link>/2026wrapup", () => {
  it('opens the app for a person and stays out of the index', async () => {
    const page = await get('/ada/2026wrapup', CHROME);
    expect(page.status).toBe(200);
    expect(page.robots).toContain('noindex');
    expect(page.body).toContain('<div id="root">');
  });
  it('opens for a wallet address too, which is how the app asks for it', async () => {
    const page = await get(`/0x${'a'.repeat(40)}/2026wrapup`, CHROME);
    expect(page.status).toBe(200);
    expect(page.body).toContain('<div id="root">');
  });
  const link = 'Kq7ZtB2mXw9RfHdN4s';
  const shared = (u: URL) => (u.pathname === `/api/post-stats/year/link/${link}` ? Response.json({ result: { address: `0x${'a'.repeat(40)}`, username: 'ada' } }) : undefined);
  it('names nobody for a username, or for a link that is not shared', async () => {
    const asked: string[] = [];
    upstream = (u) => {
      asked.push(u.pathname);
      if (u.pathname.startsWith('/api/post-stats/year/link/')) return new Response('{}', { status: 404 });
      return u.pathname === '/api/account_info/ada' ? Response.json({ result: { address: `0x${'a'.repeat(40)}`, username: 'ada', sharedYears: [2026] } }) : undefined;
    };
    for (const at of ['ada', link]) {
      const page = await get(`/${at}/2026wrapup`, FACEBOOK);
      expect(page.status).toBe(200);
      expect(page.robots).toContain('noindex');
      expect(page.body).toContain('Your 2026 on Riftn');
      expect(page.body).not.toContain('/_og/year/');
      expect(page.body).not.toContain('@ada');
    }
    expect(asked).toContain(`/api/post-stats/year/link/${link}`);
  });
  it('gives a shared link the name and nothing from the year', async () => {
    upstream = shared;
    const page = await get(`/${link}/2026wrapup`, FACEBOOK);
    expect(page.status).toBe(200);
    expect(page.robots).toContain('noindex');
    expect(page.body).toMatch(/@ada(&#39;|')s 2026 on Riftn/);
    expect(page.body).toContain(`/_og/year/v6/${link}/2026.png`);
  });
  it('leaves other years and pages alone', async () => {
    expect((await get('/ada/2025wrapup', CHROME)).status).toBe(301);
  });
});

describe('a name nobody has, /<username>', () => {
  const open = (accept: string, ua: string) => {
    upstream = (u) => (u.pathname.includes('/account_info/') ? new Response('{}', { status: 404 }) : undefined);
    return worker.fetch(
      new Request('https://riftn.com/free_name_1', { headers: { 'User-Agent': ua, Accept: accept } }),
      makeEnv(),
      { waitUntil() {} },
    );
  };
  it('opens the app for a person, where the name is offered to them, as a 404', async () => {
    const res = await open('text/html,*/*', CHROME);
    expect(res.status).toBe(404);
    expect(res.headers.get('X-Robots-Tag')).toContain('noindex');
    const html = await res.text();
    expect(html).toContain('<div id="root">');
    expect(html).toContain('<meta name="robots" content="noindex');
  });
  it('stays a plain 404 for a crawler', async () => {
    const res = await open('text/html', GOOGLEBOT);
    expect(res.status).toBe(404);
    expect(await res.text()).not.toContain('<div id="root">');
  });
});
