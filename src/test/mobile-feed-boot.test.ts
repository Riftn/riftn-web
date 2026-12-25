import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { compactBootHead } from '../build/boot-html';

const html = readFileSync('index.html', 'utf8');

it('removes author notes while retaining route placeholders and inline code', () => {
  const built = compactBootHead(html);
  expect(html.length - built.length).toBeGreaterThan(10000);
  expect(built).toContain('var code = "__POST_LINK_CODE__"');
  expect(built.slice(built.indexOf('</head>'))).toBe(html.slice(html.indexOf('</head>')));
  const template = '<head><script>const text = ' + String.fromCharCode(96) +
    '\n// keep this line\n' + String.fromCharCode(96) + '</script></head>';
  expect(compactBootHead(template)).toBe(template);
});

it.each([true, false])('publishes one feed promise and defers only a covered phone (covered %s)', async covered => {
  const built = compactBootHead(html);
  const start = built.indexOf('function first(path, ask)');
  expect(start).toBeGreaterThan(0);
  const end = built.indexOf('window.__DEHUB_FEED__.then(function (d)', start);
  const frames: Array<() => void> = [];
  const raf = (fn: () => void) => frames.push(fn);
  const fetch = vi.fn(async () => ({ ok: true, json: () => 123 }));
  const win = { requestAnimationFrame: raf, __DEHUB_FEED__: undefined as Promise<number> | undefined };
  const doc = { documentElement: { dataset: { phoneWelcome: covered ? 'on' : undefined } } };
  new Function('document', 'window', 'fetch', 'requestAnimationFrame', 'h', built.slice(start, end))(
    doc, win, fetch, raf, {},
  );
  const pending = win.__DEHUB_FEED__;
  expect(pending).toBeDefined();
  expect(fetch).toHaveBeenCalledTimes(covered ? 0 : 1);
  if (covered) {
    frames.shift()!();
    expect(fetch).not.toHaveBeenCalled();
    frames.shift()!();
  }
  await expect(pending).resolves.toBe(123);
  expect(fetch).toHaveBeenCalledTimes(1);
});

it.each([[{ result: [] }, 0], [null, 1]])('takes the posts the edge sent along with the page (%s)', async (sent, requests) => {
  const built = compactBootHead(html);
  const part = built.slice(built.indexOf('function first(path, ask)'), built.indexOf('window.__DEHUB_FEED__.then(function (d)'));
  const fetch = vi.fn(async () => ({ ok: true, json: () => 123 }));
  const win = { __DEHUB_FEED__: undefined as Promise<unknown> | undefined, __firstAnswer: vi.fn(async () => sent) };
  new Function('document', 'window', 'fetch', 'h', part)({ documentElement: { dataset: {} } }, win, fetch, {});
  await expect(win.__DEHUB_FEED__).resolves.toEqual(sent ?? 123);
  expect(win.__firstAnswer).toHaveBeenCalledWith('feed?page=1&limit=10&sortBy=createdAt&sortOrder=desc&status=all');
  expect(fetch).toHaveBeenCalledTimes(requests);
});

function firstMedia(item: Record<string, unknown>, covered = false, saveData = false, phoneWelcome = false, wide = true) {
  const start = html.indexOf('window.__DEHUB_FEED__.then(function (d)');
  const end = html.indexOf('});', html.indexOf('/* hint only */', start));
  const links: HTMLLinkElement[] = [];
  const doc = {
    documentElement: { dataset: { feedLoading: covered ? 'on' : 'off', phoneWelcome: phoneWelcome ? 'on' : undefined } },
    createElement: () => ({ imageSrcset: '', setAttribute(name: string, value: string) { Object.assign(this, { [name]: value }); } }),
    head: { appendChild: (link: HTMLLinkElement) => links.push(link) },
  };
  const win = {
    innerWidth: wide ? 1280 : 412, devicePixelRatio: wide ? 1 : 3, matchMedia: () => ({ matches: wide }),
    __DEHUB_FEED__: { then: (receive: (data: unknown) => void) => receive({ result: [item] }) },
  };
  new Function('document', 'window', 'navigator', 'location', 'sessionStorage', html.slice(start, end + 3))(
    doc, win, { connection: { saveData } }, { search: '', hash: '' }, { getItem: () => null },
  );
  return links;
}

it('preloads just the first visible photo with the same candidates as the feed', () => {
  const photo = { postType: 'feed-images', imageUrls: ['feed-images/12.jpg', 'feed-images/13.jpg'] };
  const src = 'https://dehubcdn.ams3.cdn.digitaloceanspaces.com/feed-images/12.jpg';
  const links = firstMedia(photo);
  expect(links).toHaveLength(1);
  expect(links[0].imageSrcset).toBe(src + '.w400.webp 400w, ' + src + '.w800.webp 800w, ' + src + ' 1440w');
  expect(links[0].imageSizes).toBe('(max-width: 767px) 100vw, 640px');
  expect(links[0].href).toBeUndefined();
  expect(firstMedia(photo, true)).toEqual([]);
  expect(firstMedia(photo, false, false, true)).toEqual([]);
  expect(firstMedia(photo, false, true)).toEqual([]);
  for (const flags of [{ contentRating: 'mature' }, { streamInfo: { isPayPerView: true } },
    { visibility: 'followers' }, { spoilerText: 'hidden' }, { imageUrls: ['https://other.example/x.jpg'] }]) {
    expect(firstMedia({ ...photo, ...flags })).toEqual([]);
  }
});

it('never asks for an uploaded original on a phone', () => {
  const src = 'https://dehubcdn.ams3.cdn.digitaloceanspaces.com/feed-images/12.jpg';
  const phone = (item: Record<string, unknown>) => firstMedia(item, false, false, false, false)[0];
  expect(phone({ postType: 'feed-images', imageUrls: ['feed-images/12.jpg'] }).imageSrcset).toBe(src + '.w400.webp 400w, ' + src + '.w800.webp 800w');
  expect(phone({ postType: 'video', imageUrl: 'images/3.jpg' }).href).toMatch(/images\/3\.jpg\.w800\.webp$/);
});

it('matches ImageCard for relative API photo keys without guessing restricted or external URLs', () => {
  const post = { postType: 'feed-images', imageUrls: ['nfts/images/10816-1.jpg'] };
  const expected = firstMedia({ ...post, imageUrls: ['feed-images/10816-1.jpg'] });
  const links = firstMedia(post);
  expect(links).toHaveLength(1);
  expect(links[0].imageSrcset).toBe(expected[0].imageSrcset);
  expect(links[0].imageSizes).toBe(expected[0].imageSizes);
  expect(firstMedia(post, true)).toEqual([]);
  expect(firstMedia(post, false, false, true)).toEqual([]);
  expect(firstMedia(post, false, true)).toEqual([]);
  for (const flag of ['isPrivate', 'isHidden', 'isPayPerView', 'isLocked', 'isPPV', 'gated']) {
    expect(firstMedia({ ...post, [flag]: true })).toEqual([]);
  }
  for (const key of ['nfts/images/../12.jpg', 'nfts/images/12.jpg?token=1', 'nfts/images/12.svg',
    'https://other.example/nfts/images/12.jpg', 'https://dehubcdn.ams3.cdn.digitaloceanspaces.com/nfts/images/12.jpg']) {
    expect(firstMedia({ ...post, imageUrls: [key] })).toEqual([]);
  }
});

it('keeps video poster discovery on visible feeds and skips the covered desktop feed', () => {
  const post = { postType: 'video', imageUrl: 'images/3.jpg' };
  expect(firstMedia(post)[0].href).toContain('/images/3.jpg.w800.webp');
  expect(firstMedia(post, true)).toEqual([]);
});

it('skips rated posters before the Home preference is available', () => {
  const post = { postType: 'video', imageUrl: 'images/3.jpg' };
  for (const contentRating of ['mature', 'blocked', 'pending']) {
    expect(firstMedia({ ...post, contentRating })).toEqual([]);
    expect(firstMedia({ ...post, quotedPost: { contentRating } })).toEqual([]);
    expect(firstMedia({ postType: 'live', stream: { thumbnail: post.imageUrl, contentRating } })).toEqual([]);
  }
});

it('keeps the first immersive video portrait even with a shelf ahead of it', () => {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const cards = doc.querySelectorAll('.bskel-feed-card');
  expect(cards[0].previousElementSibling?.matches('.bskel-shelf')).toBe(true);
  expect(doc.querySelectorAll('.bskel-feed-card[data-skeleton-first]')).toHaveLength(1);
  expect(cards[0].hasAttribute('data-skeleton-first')).toBe(true);
  expect(html).toContain('.bskel-feed-card[data-skeleton-first] .bskel-media { aspect-ratio: 9/16; }');
});

it('deduplicates route hints within and across batches and preserves CSS preload types', () => {
  const doc = document.implementation.createHTMLDocument();
  const base = doc.createElement('base');
  base.href = location.origin + '/';
  doc.head.appendChild(base);
  const start = html.indexOf('var want = function');
  const source = html.slice(start, html.indexOf('if (chat)', start));
  const want = new Function('document', 'location', source + 'return want;')(doc, location);
  want(['layout.js', 'home.js', 'home.js']);
  want(['layout.js', 'home.css']);
  expect(Array.from(doc.head.querySelectorAll('link'), link => [link.getAttribute('href'), link.rel]))
    .toEqual([['/layout.js', 'modulepreload'], ['/home.js', 'modulepreload'], ['/home.css', 'preload']]);
});
