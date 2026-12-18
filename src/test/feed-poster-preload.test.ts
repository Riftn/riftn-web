import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';
import { cdnImage } from '../lib/media-url';

const html = readFileSync(join(process.cwd(), 'index.html'), 'utf8');
const start = html.indexOf('window.__DEHUB_FEED__.then(function (d)');
const script = html.slice(start, html.indexOf('});', start) + 3);

it.each([
  { desktop: false, dpr: 1, width: 360 },
  { desktop: false, dpr: 2, width: 736 },
  { desktop: true, dpr: 1, width: 736 },
  { desktop: true, dpr: 2, width: 1440 },
])('preloads the same poster as the card at $width', ({ desktop, dpr, width }) => {
  const imageUrl = 'https://dehubcdn.ams3.cdn.digitaloceanspaces.com/images/42.jpg.w160.webp?v=3';
  const hints: string[] = [];
  runInNewContext(script, {
    window: {
      devicePixelRatio: dpr,
      matchMedia: () => ({ matches: desktop }),
      __DEHUB_FEED__: { then: (fn: (data: unknown) => void) => fn({ result: [{ postType: 'video', imageUrl }] }) },
    },
    sessionStorage: { getItem: () => null },
    navigator: { connection: { saveData: false } },
    document: {
      hidden: false,
      documentElement: { dataset: {} },
      createElement: () => ({ setAttribute: () => undefined }),
      head: { appendChild: (link: { href: string }) => hints.push(link.href) },
    },
  });
  expect(hints).toEqual([cdnImage(imageUrl, { width })]);
});
