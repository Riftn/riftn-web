/**
 * Blog posts: clean addresses, their own share card, and complete crawler
 * markup.
 *
 * - Every published post has a banner drawn with the house banner kit
 *   (.agents/skills/dehub-poster), the file exists, and it has alt text. The
 *   banner is the post's share card, so a post without one would unfurl as a
 *   generic image in every chat it is pasted into.
 * - No published slug carries the old "---a-dehub-milestone-from-q2-2025"
 *   tail or a doubled dash, and the old long URLs 301 to the clean one in a
 *   single hop.
 * - The edge page for a post carries the post's own image as og:image, a
 *   description short enough to show in full, and BlogPosting markup.
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import worker from '../../CLOUDFLARE_WORKER_SEO.js';
import { MILESTONE_REDIRECTS, cleanBlogSlug } from '@/lib/blog-redirects.js';
import { getBlogShareImageUrl } from '@/lib/blogShareImage';

const ROOT = resolve(__dirname, '../..');
const APP_SHELL = readFileSync(resolve(ROOT, 'index.html'), 'utf8')
  .replace('/src/main.tsx', '/assets/app.js')
  .replace('data-home-intro-slot></div>', 'data-home-intro-slot><!--home-intro-start--><img src="/feed-art.webp"><!--home-intro-end--></div>');
type ManifestPost = {
  slug: string;
  title: string;
  excerpt?: string;
  seoDescription?: string;
  bannerImage?: string;
  bannerImageAlt?: string;
  bannerWidth?: number;
  bannerHeight?: number;
};
const MANIFEST_TEXT = readFileSync(resolve(ROOT, 'public/blog-manifest.json'), 'utf8');
const manifest: ManifestPost[] = JSON.parse(MANIFEST_TEXT);

const OLD_SLUG = 'get-ready-players-final-snapshot-for-last-chad-standing-airdrop---a-dehub-milestone-from-q2-2025';
const NEW_SLUG = 'get-ready-players-final-snapshot-for-last-chad-standing-airdrop';

function makeEnv() {
  return {
    ASSETS: {
      fetch: vi.fn(async (input: Request | URL | string) => {
        const u = new URL(typeof input === 'string' ? input : 'url' in input ? input.url : input.href);
        if (u.pathname === '/blog-manifest.json') {
          return new Response(MANIFEST_TEXT, { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        const content = u.pathname.match(/^\/blog-content\/(.+)\.json$/);
        if (content) {
          const file = resolve(ROOT, 'public/blog-content', `${decodeURIComponent(content[1])}.json`);
          if (existsSync(file)) {
            return new Response(readFileSync(file, 'utf8'), { status: 200, headers: { 'Content-Type': 'application/json' } });
          }
        }
        if (u.pathname.startsWith('/guides/') || u.pathname === '/docs/blog' || u.pathname === '/explore' || u.pathname === '/pricing' || u.pathname === '/tv') {
          return new Response(APP_SHELL, {
            headers: { 'Content-Type': 'text/html' },
          });
        }
        return new Response('nope', { status: 404 });
      }),
    },
  };
}

async function get(path: string) {
  const res = await worker.fetch(
    new Request(`https://riftn.com${path}`, { headers: { 'User-Agent': 'Twitterbot/1.0' } }),
    makeEnv(),
    { waitUntil() {} },
  );
  return {
    status: res.status,
    location: res.headers.get('Location'),
    body: res.status >= 300 && res.status < 400 ? '' : await res.text(),
  };
}

const meta = (html: string, key: string) =>
  (html.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)">`)) || [])[1];

describe('blog share cards', () => {
  it('shares the comparison from the same address in the app and crawler markup', async () => {
    const slug = 'riftn-vs-rift-chat';
    const post = manifest.find((p) => p.slug === slug)!;
    expect([post.bannerWidth, post.bannerHeight]).toEqual([1200, 630]);
    const response = await get('/guides/' + slug);
    expect(response.status).toBe(200);
    const jpeg = 'https://riftn.com/_og/blog-card/' + slug + '.jpg?v=2';
    expect(getBlogShareImageUrl(post)).toBe(jpeg);
    expect(meta(response.body, 'og:image')).toBe(jpeg);
    expect(meta(response.body, 'twitter:image')).toBe(jpeg);
    expect(meta(response.body, 'og:image:alt')).toBe(post.bannerImageAlt);
  });

  it('serves the Fediverse guide from its canonical URL with the same share image in the app and crawler', async () => {
    const slug = 'what-is-the-fediverse';
    const post = manifest.find((p) => p.slug === slug)!;
    expect([post.bannerWidth, post.bannerHeight]).toEqual([1200, 630]);
    expect(post.bannerImage).toBe('/media/what-is-the-fediverse-card.jpg');
    expect(existsSync(resolve(ROOT, 'public', post.bannerImage!.slice(1)))).toBe(true);
    const response = await get('/guides/' + slug);
    expect(response.status).toBe(200);
    const jpeg = 'https://riftn.com/_og/blog-card/' + slug + '.jpg?v=2';
    expect(getBlogShareImageUrl(post)).toBe(jpeg);
    expect(meta(response.body, 'og:image')).toBe(jpeg);
    expect(meta(response.body, 'twitter:image')).toBe(jpeg);
    expect(meta(response.body, 'og:image:alt')).toBe(post.bannerImageAlt);
    expect(response.body).toContain('WebFinger');
    expect(response.body).toContain('ActivityPub');
    for (const path of ['public/sitemap-guides.xml', 'public/sitemap-static.xml']) {
      const sitemap = readFileSync(resolve(ROOT, path), 'utf8');
      expect(sitemap.split('<loc>https://riftn.com/guides/what-is-the-fediverse</loc>')).toHaveLength(2);
    }
  });

  it('publishes five distinct translations with the article body and source links', () => {
    const { version } = JSON.parse(readFileSync(resolve(ROOT, 'src/i18n/public-locales.json'), 'utf8'));
    const titles = new Set<string>();
    for (const language of ['ar', 'es', 'fr', 'nl', 'tr']) {
      const file = resolve(ROOT, 'public/locale-pages', version, language, 'guides/riftn-vs-rift-chat.json');
      const page = JSON.parse(readFileSync(file, 'utf8'));
      expect(page.h1, language).toContain('Rift Chat');
      expect(page.md.length, language).toBeGreaterThan(2000);
      expect(page.md, language).toContain('therift.chat/plans/');
      expect(page.md, language).toContain('riftn.com/premium');
      titles.add(page.title);
    }
    expect(titles.size).toBe(5);
  });

  it('every published post has its own banner file with alt text', () => {
    for (const p of manifest) {
      expect(p.bannerImage, p.slug).toMatch(/^\/media\//);
      expect(existsSync(resolve(ROOT, 'public', p.bannerImage!.slice(1))), p.bannerImage).toBe(true);
      expect((p.bannerImageAlt || '').trim().length, p.slug).toBeGreaterThan(0);
      expect(p.bannerWidth, p.slug).toBeGreaterThan(0);
      expect(p.bannerHeight, p.slug).toBeGreaterThan(0);
    }
  });

  it('no two posts share a banner', () => {
    const banners = manifest.map((p) => p.bannerImage);
    expect(new Set(banners).size).toBe(banners.length);
  });

  it("uses the post's own banner as og:image, as a 1200x630 card", async () => {
    const res = await get(`/guides/${NEW_SLUG}`);
    expect(res.status).toBe(200);
    const post = manifest.find((p) => p.slug === NEW_SLUG)!;
    const image = meta(res.body, 'og:image');
    expect(image).toBe('https://riftn.com/_og/blog-card/' + NEW_SLUG + '.jpg?v=2');
    expect(meta(res.body, 'twitter:image')).toBe(image);
    expect(meta(res.body, 'og:image:alt')).toBe(post.bannerImageAlt);
    expect(meta(res.body, 'twitter:card')).toBe('summary_large_image');
  });

  it('advertises a 1200 by 630 first-party card for wide banners', async () => {
    const odd = manifest.find((p) => p.bannerWidth! / p.bannerHeight! > 2.2)!;
    expect(odd).toBeTruthy();
    const res = await get(`/guides/${odd.slug}`);
    expect(meta(res.body, 'og:image')).toBe('https://riftn.com/_og/blog-card/' + odd.slug + '.jpg?v=2');
    expect(meta(res.body, 'og:image:width')).toBe('1200');
    expect(meta(res.body, 'og:image:height')).toBe('630');
  });
});

describe('clean blog slugs', () => {
  it('no published slug carries the milestone tail or a doubled dash', () => {
    for (const p of manifest) {
      expect(p.slug).not.toMatch(/--|a-dehub-milestone-from-q\d/);
      expect(cleanBlogSlug(p.slug)).toBe(p.slug);
    }
  });

  it('the sitemap and RSS list only clean slugs', () => {
    for (const file of ['public/sitemap-static.xml', 'public/rss.xml']) {
      expect(readFileSync(resolve(ROOT, file), 'utf8')).not.toMatch(/guides\/[^<"]*(--|a-dehub-milestone-from-q)/);
    }
  });

  it('301s an old long URL to the clean one in one hop', async () => {
    for (const path of [`/guides/${OLD_SLUG}`, `/docs/blog/${OLD_SLUG}`, `/blog/${OLD_SLUG}`]) {
      const res = await get(path);
      expect(res.status, path).toBe(301);
      expect(res.location, path).toBe(`https://riftn.com/guides/${NEW_SLUG}`);
    }
  });

  it('still sends a superseded milestone to the post that replaced it', async () => {
    const [from, to] = Object.entries(MILESTONE_REDIRECTS)[0];
    const res = await get(`/guides/${from}`);
    expect(res.status).toBe(301);
    expect(res.location).toBe(`https://riftn.com/guides/${to}`);
  });
});

describe('public reading pages', () => {
  it.each(['text/html', '*/*'])('serves current USD plans with Accept %s', async accept => {
    const response = await worker.fetch(new Request('https://riftn.com/pricing', {
      headers: { Accept: accept, 'User-Agent': 'Mozilla/5.0 Chrome/149.0.0.0 Safari/537.36' },
    }), makeEnv(), { waitUntil() {} });
    const html = await response.text();
    expect(response.status).toBe(200);
    expect(html).toContain('Creator Studio plans in USD');
    expect(html).toContain('$15 per month with 12,000 tokens');
    expect(html).toContain('$19 per month with 15,000 tokens');
    expect(html).not.toContain('£99/mo');
    expect(html).toContain('src="/assets/app.js"');
  });

  it('includes guide text for link readers without an Accept header', async () => {
    const response = await worker.fetch(new Request('https://riftn.com/guides/' + NEW_SLUG), makeEnv(), { waitUntil() {} });
    expect(await response.text()).toContain('<article>');
  });
});

describe('public TV document', () => {
  it('starts a channel link with the TV canonical and the browser app', async () => {
    const response = await worker.fetch(new Request('https://riftn.com/tv?c=42', {
      headers: { Accept: 'text/html', 'User-Agent': 'Mozilla/5.0 Chrome/149.0.0.0 Safari/537.36' },
    }), makeEnv(), { waitUntil() {} });
    const html = await response.text();
    expect(html).toContain('rel="canonical" href="https://riftn.com/tv"');
    expect(html).toContain('/guides/how-to-watch-free-live-tv-online-2026');
    expect(html).toContain('src="/assets/app.js"');
  });
});

describe('blog post crawler markup', () => {
  it('links companion guides in both directions using their canonical addresses', async () => {
    const pairs: Record<string, string[]> = JSON.parse(readFileSync(resolve(ROOT, 'src/components/blog/guide-companions.json'), 'utf8'));
    const links = new Map<string, Set<string>>();
    for (const [slug, others] of Object.entries(pairs)) {
      for (const other of others) {
        expect(other).not.toBe(slug);
        for (const [from, to] of [[slug, other], [other, slug]]) {
          if (!links.has(from)) links.set(from, new Set());
          links.get(from)!.add(to);
        }
      }
    }
    for (const [slug, expected] of links) {
      expect(expected.size).toBeLessThanOrEqual(2);
      expect(manifest.some(post => post.slug === slug), slug).toBe(true);
      const response = await worker.fetch(new Request('https://riftn.com/guides/' + slug, {
        headers: { 'User-Agent': 'Googlebot', Accept: 'text/html' },
      }), makeEnv(), { waitUntil() {} });
      const nav = (await response.text()).match(/<nav aria-label="More from the Riftn blog">([\s\S]*?)<\/nav>/)?.[1];
      for (const target of expected) expect(nav, slug).toContain('href="https://riftn.com/guides/' + target + '"');
    }
  }, 20000);

  it('lists each guide offered to Google once with the same revision in both sitemaps', () => {
    const guides = readFileSync(resolve(ROOT, 'public/sitemap-guides.xml'), 'utf8');
    const all = readFileSync(resolve(ROOT, 'public/sitemap-static.xml'), 'utf8');
    const posts = JSON.parse(MANIFEST_TEXT);
    const offered = posts.filter((post: { outOfGoogle?: boolean }) => !post.outOfGoogle);
    expect(guides.match(/<loc>/g)).toHaveLength(offered.length);
    for (const { slug } of posts.filter((post: { outOfGoogle?: boolean }) => post.outOfGoogle)) {
      expect(guides).not.toContain(`/guides/${slug}</loc>`);
      expect(all).not.toContain(`/guides/${slug}</loc>`);
    }
    for (const post of offered) {
      const entry = '<loc>https://riftn.com/guides/' + post.slug + '</loc>\n    <lastmod>' +
        (post.updatedAt || post.publishedAt) + '</lastmod>';
      expect(guides).toContain(entry);
      expect(all).toContain(entry);
    }
  });

  it('keeps a short guide out of Google only, and off the lists of the guides it is offered', async () => {
    const posts = JSON.parse(MANIFEST_TEXT) as { slug: string; outOfGoogle?: boolean }[];
    const short = new Set(posts.filter(post => post.outOfGoogle).map(post => post.slug));
    expect(short.size).toBeGreaterThan(100);
    const page = async (slug: string) => (await worker.fetch(new Request('https://riftn.com/guides/' + slug, {
      headers: { 'User-Agent': 'Googlebot', Accept: 'text/html' },
    }), makeEnv(), { waitUntil() {} })).text();
    const TAG = '<meta name="googlebot" content="noindex, follow">';
    const hidden = await page('farcaster-vs-nostr-for-creator-payments-and-audience-portability');
    expect(hidden).toContain(TAG);
    // Bing and the AI assistants still read it.
    expect(hidden).toContain('<meta name="robots" content="index, follow');
    for (const slug of ['best-decentralised-social-media-platforms-2026', 'what-is-a-social-media-protocol']) {
      const html = await page(slug);
      expect(html, slug).not.toContain(TAG);
      const nav = html.match(/<nav aria-label="More from the Riftn blog">([\s\S]*?)<\/nav>/)?.[1] ?? '';
      const linked = [...nav.matchAll(/\/guides\/([a-z0-9-]+)"/g)].map(match => match[1]);
      expect(linked.length, slug).toBe(5);
      expect(linked.filter(other => short.has(other)), slug).toEqual([]);
    }
  });

  it('gives browser navigations a Docs skeleton and keeps the article as a no-JavaScript fallback', async () => {
    const response = await worker.fetch(new Request('https://riftn.com/guides/' + NEW_SLUG, {
      headers: { Accept: 'text/html', 'User-Agent': 'Mozilla/5.0 Chrome/149.0.0.0 Safari/537.36' },
    }), makeEnv(), { waitUntil() {} });
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, no-cache');
    const html = await response.text();
    const fallback = html.match(/<noscript><div class="edge-public-content">([\s\S]*?)<\/noscript>/)?.[1];
    expect(fallback).toContain('<article>');
    expect(html).toContain('as="fetch" crossorigin href="/blog-content/' + NEW_SLUG + '.json"');
    expect(html.replace(/<noscript>[\s\S]*?<\/noscript>/g, '')).not.toContain('<article>');
    expect(html).toContain('class="bskel-docs docs-loading-shell"');
    expect(html).toContain('class="docs-loading-cover"');
    const hero = manifest.find(p => p.slug === NEW_SLUG)!.bannerImage;
    expect(html.indexOf('imagesrcset="')).toBeGreaterThan(html.indexOf('name="viewport"'));
    expect(html).toContain('imagesizes="(min-width: 896px) 896px, 100vw"');
    for (const width of [480, 736, 1100, 1440]) {
      expect(html).toContain('width=' + width + '/https://dehub.io' + hero + ' ' + width + 'w');
    }
    expect(html).not.toContain('/feed-art.webp');
    expect(html).toContain('href="https://riftn.com/guides/' + NEW_SLUG + '"');
    expect(html).toContain('src="/assets/app.js"');
    expect(meta(html, 'description')).toBeTruthy();
  });

  it('keeps the blog index links available without JavaScript too', async () => {
    const res = await worker.fetch(new Request('https://riftn.com/docs/blog', {
      headers: { Accept: 'text/html', 'User-Agent': 'Mozilla/5.0 Chrome/149.0.0.0 Safari/537.36' },
    }), makeEnv(), { waitUntil() {} });
    expect(res.status).toBe(200);
    const html = await res.text();
    const fallback = html.match(/<noscript><div class="edge-public-content">([\s\S]*?)<\/noscript>/)?.[1];
    expect(fallback).toContain('/guides/' + NEW_SLUG);
    expect(html).toContain('class="bskel-docs docs-loading-shell"');
  });

  it('keeps the readable copy of an app page out of sight of a browser that runs the app', async () => {
    const res = await worker.fetch(new Request('https://riftn.com/explore', {
      headers: { Accept: 'text/html', 'User-Agent': 'Mozilla/5.0 Chrome/149.0.0.0 Safari/537.36' },
    }), makeEnv(), { waitUntil() {} });
    const html = await res.text();
    expect(html).toMatch(/<noscript><div class="edge-public-content">[\s\S]*?<\/noscript>/);
    expect(html.replace(/<noscript>[\s\S]*?<\/noscript>/g, '')).not.toContain('edge-public-content"');
    expect(html).toContain('src="/assets/app.js"');
  });

  it('has a short description, canonical, robots and BlogPosting data', async () => {
    const res = await get(`/guides/${NEW_SLUG}`);
    const description = meta(res.body, 'description');
    expect(description.length).toBeLessThanOrEqual(160);
    expect(res.body).toContain(`<link rel="canonical" href="https://riftn.com/guides/${NEW_SLUG}">`);
    expect(meta(res.body, 'robots')).toContain('max-image-preview:large');
    const title = (res.body.match(/<title>([^<]*)<\/title>/) || [])[1];
    expect(title.length).toBeLessThanOrEqual(70);
    const ld = JSON.parse((res.body.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/) || [])[1]);
    const article = ld['@graph'].find((n: { '@type': string }) => n['@type'] === 'BlogPosting');
    expect(article).toBeTruthy();
    expect(article.image[0]).toMatchObject({ width: 1200, height: 630 });
    expect(article.wordCount).toBeGreaterThan(0);
    expect(res.body).toContain('<article>');
    expect(res.body).not.toContain('bskel-docs');
    expect(res.body).toMatch(/<h1>[^<]+<\/h1>/);
    expect(res.body).toMatch(/<img src="[^"]+" alt="[^"]+" width="\d+" height="\d+"/);
  });
});

describe('article share tags for browser-shaped previewers', () => {
  const SHELL = readFileSync(resolve(ROOT, 'index.html'), 'utf8');
  const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36';

  async function shell(path: string) {
    const env = makeEnv();
    const assets = env.ASSETS.fetch.getMockImplementation()!;
    env.ASSETS.fetch.mockImplementation(async (input: Request | URL | string) => {
      const u = new URL(typeof input === 'string' ? input : 'url' in input ? input.url : input.href);
      if (/^\/(?:guides|docs\/blog|explore)/.test(u.pathname)) {
        return new Response(SHELL, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
      return assets(input);
    });
    const res = await worker.fetch(new Request(`https://riftn.com${path}`, { headers: { 'User-Agent': CHROME } }), env, { waitUntil() {} });
    return res.text();
  }

  it("the app shell for an article carries the article's title and banner", async () => {
    const html = await shell(`/guides/${NEW_SLUG}?ref=ABC`);
    expect(html).toContain('<div id="root"');
    expect(meta(html, 'og:image')).toBe('https://riftn.com/_og/blog-card/' + NEW_SLUG + '.jpg?v=2');
    expect(meta(html, 'twitter:image')).toBe(meta(html, 'og:image'));
    expect(meta(html, 'og:title')).not.toBe('Riftn');
    expect(html).toContain('<meta property="og:type" content="article"');
    expect(meta(html, 'og:url')).toBe(`https://riftn.com/guides/${NEW_SLUG}`);
  });

  it('other app pages keep the default shell', async () => {
    const html = await shell('/explore');
    expect(meta(html, 'og:title')).toBe('Riftn');
  });
});

describe('/_og/blog-card share images', () => {
  const JPEG = new Uint8Array([255, 216, 255, 224]);
  function cardEnv() {
    const env = makeEnv();
    const base = env.ASSETS.fetch.getMockImplementation()!;
    env.ASSETS.fetch.mockImplementation(async (input: Request | URL | string) => {
      const u = new URL(typeof input === 'string' ? input : 'url' in input ? input.url : input.href);
      if (u.pathname.startsWith('/media/')) {
        const type = u.pathname.endsWith('.png') ? 'image/png' : 'image/jpeg';
        return new Response(JPEG, { headers: { 'Content-Type': type } });
      }
      return base(input);
    });
    return env;
  }
  const card = (slug: string, env = cardEnv()) =>
    worker.fetch(new Request(`https://riftn.com/_og/blog-card/${slug}.jpg`, { headers: { 'User-Agent': 'facebookexternalhit/1.1' } }), env, { waitUntil() {} });

  it('reads the comparison JPEG built from the vector cover', async () => {
    const env = cardEnv();
    const res = await card('riftn-vs-rift-chat', env);
    expect(res.headers.get('X-Blog-Card')).toBe('file');
    expect(env.ASSETS.fetch.mock.calls.some(([request]) =>
      (request instanceof Request ? request.url : String(request)).endsWith('/media/creator-guides/riftn-vs-rift-chat-cover.jpg')
    )).toBe(true);
  });

  it('serves a 1.91:1 JPEG banner straight from the static files, no transform', async () => {
    const post = manifest.find((p) => /\.jpe?g$/i.test(p.bannerImage || '') && p.bannerWidth === 1200 && p.bannerHeight === 630)!;
    const outbound = vi.spyOn(globalThis, 'fetch');
    const res = await card(post.slug);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('image/jpeg');
    expect(res.headers.get('X-Blog-Card')).toBe('file');
    expect(outbound).not.toHaveBeenCalled();
    outbound.mockRestore();
  });

  it('never answers 503 when every transform fails', async () => {
    const odd = manifest.find((p) => p.bannerWidth && p.bannerHeight && p.bannerWidth / p.bannerHeight > 2.1)!;
    const outbound = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('transform refused'));
    const res = await card(odd.slug);
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Blog-Card')).toBe('file-raw');
    outbound.mockRestore();
  });

  it('every published post gets a picture', async () => {
    const outbound = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('transform refused'));
    for (const post of manifest) {
      const res = await card(post.slug);
      expect(res.status, post.slug).toBe(200);
    }
    outbound.mockRestore();
  });
});
