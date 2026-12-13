import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const html = readFileSync('index.html', 'utf8');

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
