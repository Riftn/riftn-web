import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const html = readFileSync('index.html', 'utf8');

function firstMedia(item: Record<string, unknown>, covered = false, saveData = false, phoneWelcome = false) {
  const start = html.indexOf('window.__DEHUB_FEED__.then(function (d)');
  const end = html.indexOf('});', html.indexOf('/* hint only */', start));
  const links: HTMLLinkElement[] = [];
  const doc = {
    documentElement: { dataset: { feedLoading: covered ? 'on' : 'off', phoneWelcome: phoneWelcome ? 'on' : undefined } },
    createElement: () => ({ imageSrcset: '', setAttribute(name: string, value: string) { Object.assign(this, { [name]: value }); } }),
    head: { appendChild: (link: HTMLLinkElement) => links.push(link) },
  };
  const win = {
    innerWidth: 1280, matchMedia: () => ({ matches: true }),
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

it('keeps video poster discovery on visible feeds and skips the covered desktop feed', () => {
  const post = { postType: 'video', imageUrl: 'images/3.jpg' };
  expect(firstMedia(post)[0].href).toContain('/images/3.jpg.w800.webp');
  expect(firstMedia(post, true)).toEqual([]);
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
