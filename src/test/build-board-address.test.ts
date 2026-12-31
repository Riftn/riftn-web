/**
 * The Build board lives at /build. Its older addresses (/features, /requests
 * and their /app twins) 301 there in one hop with the query intact, so shared
 * request links keep opening the same request, and the board unfurls with the
 * Build card.
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../../CLOUDFLARE_WORKER_SEO.js';

const ROOT = resolve(__dirname, '../..');

function makeEnv() {
  return {
    ASSETS: {
      fetch: vi.fn(async () => new Response('<!doctype html><html><head><title>Riftn</title></head><body><div id="root"></div></body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      })),
    },
  };
}

async function get(path: string, ua = 'Twitterbot/1.0') {
  const res = await worker.fetch(
    new Request(`https://riftn.com${path}`, { headers: { 'User-Agent': ua } }),
    makeEnv(),
    { waitUntil() {} },
  );
  return {
    status: res.status,
    location: res.headers.get('Location'),
    body: res.status >= 300 && res.status < 400 ? '' : await res.text(),
  };
}

const ID = '9cea24f0-1234-4abc-8def-0123456789ab';

describe('Build board address', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async (input: Request | URL | string) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.pathname.endsWith('/feature_requests')) {
        const found = url.searchParams.get('id') === 'eq.' + ID;
        return Response.json(found ? [{ id: ID }] : []);
      }
      return new Response('Not found', { status: 404 });
    }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('shows public replies and links real board profiles in structured data', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: Request | URL | string) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.pathname.endsWith('/feature_requests')) return Response.json([{
        id: ID, title: 'Add captions', description: 'Caption options for videos. '.repeat(20),
        author_username: 'alex22', comment_count: 1, created_at: '2026-10-01T00:00:00Z',
      }]);
      if (url.pathname.endsWith('/feature_request_comments')) return Response.json([
        { username: 'sam33', content: 'Allow <custom> sizes', created_at: '2026-10-02T00:00:00Z' },
      ]);
      return Response.json([]);
    }));
    const { body } = await get('/build?feature=' + ID);
    expect(body).toContain('https://riftn.com/alex22');
    expect(body).toContain('https://riftn.com/sam33');
    expect(body).toContain('Allow &lt;custom&gt; sizes');
    expect(body).not.toContain('Allow <custom> sizes');
  });

  it('returns a real 404 for an unknown request UUID', async () => {
    const { status } = await get('/app/post/00000000-0000-0000-0000-000000000000');
    expect(status).toBe(404);
  });

  it.each([
    ['/features', 'https://riftn.com/build'],
    ['/app/features', 'https://riftn.com/build'],
    ['/requests', 'https://riftn.com/build'],
    ['/app/requests', 'https://riftn.com/build'],
    ['/app/build', 'https://riftn.com/build'],
    [`/features?feature=${ID}`, `https://riftn.com/build?feature=${ID}`],
    [`/app/features?request=${ID}&comments=1&comment=c9`, `https://riftn.com/build?request=${ID}&comments=1&comment=c9`],
    ['/features?tab=shipped', 'https://riftn.com/build?tab=shipped'],
    [`/app/post/${ID}`, `https://riftn.com/build?feature=${ID}`],
  ])('%s forwards to %s', async (from, to) => {
    for (const ua of ['Twitterbot/1.0', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)']) {
      const res = await get(from, ua);
      expect(res.status).toBe(301);
      expect(res.location).toBe(to);
    }
  });

  it('unfurls /build with the Build card and its own canonical', async () => {
    const res = await get('/build');
    expect(res.status).toBe(200);
    expect(res.body).toContain('Build Riftn by talking to it | Riftn');
    expect(res.body).toMatch(/<meta property="og:image" content="https:\/\/riftn\.com\/og\/build\.jpg\?v=\d+">/);
    expect(res.body).toContain('<link rel="canonical" href="https://riftn.com/build"');
    expect(existsSync(resolve(ROOT, 'public/og/build.jpg'))).toBe(true);
  });

  it('puts a single public Build card early in the head for X even from an app link', async () => {
    const { body } = await get('/build?app=1&ref=ABC');
    expect(body.match(/name="twitter:image"/g)).toHaveLength(1);
    expect(body.slice(0, 1024)).toContain('https://riftn.com/og/build.jpg?v=13');
    expect(body).toContain('summary_large_image');
  });

  it('rejects unrelated image sources without forwarding the request', async () => {
    expect((await get('/_og/x-card/v2.jpg?image=https://example.org/foo')).status).toBe(404);
  });

  it('uses the packaged fallback when a card transform fails', async () => {
    const source = 'https://dehub.io/cdn-cgi/image/fit=cover,width=1200,height=630,format=jpeg,quality=80/https://dehub.io/_og/storage/feature-media/a.jpg';
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 503 })));
    const env = makeEnv();
    env.ASSETS.fetch.mockResolvedValue(new Response('fallback', { headers: { 'Content-Type': 'image/jpeg' } }));
    const res = await worker.fetch(new Request('https://riftn.com/_og/x-card/v2.jpg?image=' + encodeURIComponent(source)), env, { waitUntil() {} });
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.text()).toBe('fallback');
  });

  it.each([
    ['a post picture', 'fit=cover,width=1200,height=630,format=jpeg,quality=80/https://dehubcdn.ams3.cdn.digitaloceanspaces.com/images/40.jpeg', 'https://dehubcdn.ams3.cdn.digitaloceanspaces.com/images/40.jpeg'],
    ['a stored picture', 'fit=cover,width=1200,height=630,format=jpeg,quality=80/https://dehub.io/_og/storage/feature-media/a.jpg', 'https://aigxuutjaqsywioxjefr.supabase.co/storage/v1/object/public/feature-media/a.jpg'],
  ])('gives X %s itself, never the plain logo', async (_, transform, origin) => {
    const calls: [string, RequestInit & { cf?: { image: { width: number } } }][] = [];
    vi.stubGlobal('fetch', vi.fn(async (href: string, init: RequestInit) => {
      calls.push([href, init]);
      return new Response(new Uint8Array([255, 216, 255, 224]), { headers: { 'Content-Type': 'image/jpeg' } });
    }));
    const res = await worker.fetch(new Request('https://riftn.com/_og/x-card/v2.jpg?image=' + encodeURIComponent('https://dehub.io/cdn-cgi/image/' + transform)), makeEnv(), { waitUntil() {} });
    expect(res.headers.get('content-type')).toBe('image/jpeg');
    expect(res.headers.get('cache-control')).toContain('public');
    // The worker cannot read its own zone's transform URL, and Workers throws on redirect: 'error'.
    expect(calls[0][0]).toBe(origin);
    expect(calls[0][1].redirect).toBe('manual');
    expect(calls[0][1].cf?.image.width).toBe(1200);
  });
});
