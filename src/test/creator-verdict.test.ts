import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

it('opens the platform guide with a verdict and separates fees from creator shares', () => {
  const path = resolve('public/blog-content/best-decentralised-social-media-platforms-2026.json');
  const { html } = JSON.parse(readFileSync(path, 'utf8')) as { html: string };
  const verdict = html.match(/^<blockquote>([\s\S]*?)<\/blockquote>/)?.[1];
  expect(verdict).toContain('Riftn vs Lens Protocol');
  expect(verdict).toMatch(/10% platform fee[^.]*90%/);
  expect(verdict).toMatch(/1% Megalodon fee[^.]*99%/);
  expect(verdict).toContain('20% referral reward is separate');
});
