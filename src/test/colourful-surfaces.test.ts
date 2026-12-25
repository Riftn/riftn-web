import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const source = (path: string) => readFileSync(resolve(__dirname, '..', path), 'utf8');

it('keeps the post canvas visible without showing the cached feed through it', () => {
  const shared = source('index.css');
  const theme = source('styles/colourful.css');
  expect(source('pages/app/SinglePostPage.tsx').match(/data-post-page/g)).toHaveLength(3);
  expect(theme).toContain('[data-post-page]:not(.bg-black):not([data-post-stage])');
  expect(theme).toMatch(/\[data-post-page\]\.bg-black\s*\{\s*background: #000/);
  expect(shared).toMatch(/\[data-colourful\][^\n]* \[data-post-overlay\] \{\s*background-color: transparent/);
  expect(shared).toMatch(/\[data-colourful\][^\n]* \[data-cached-page="home"\] \{\s*visibility: hidden/);
  expect(shared).toMatch(/\[data-post-overlay-backdrop\]\s*\{\s*background-color: inherit/);
});
