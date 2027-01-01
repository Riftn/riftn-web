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
  expect(shared).toMatch(/\[data-cached-page="home"\]\[data-page-covered\] \[data-home-feed-body\]\s*\{[^}]*opacity:\s*0\s*!important;[^}]*transition:\s*none\s*!important;/);
  expect(source('components/app/PersistentPageCache.tsx')).toContain('data-page-covered={forceVisible && !isActive || undefined}');
  expect(source('pages/app/HomePage.tsx')).toContain('data-home-feed-body data-feed-swallow-bounds');
  expect(source('components/app/PageSkeletons.tsx')).toContain('data-home-feed-body data-feed-root className="home-skeleton-body');
  expect(shared).toMatch(/\[data-post-overlay-backdrop\]\s*\{\s*background-color: inherit/);
});
