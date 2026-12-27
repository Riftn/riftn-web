import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const guide = 'best-decentralised-social-media-platforms-2026';

it('opens the platform guide with the answer, then says who publishes it', () => {
  const { html } = JSON.parse(readFileSync(resolve(`public/blog-content/${guide}.json`), 'utf8')) as { html: string };
  const [, answer, next] = html.match(/^<blockquote>([\s\S]*?)<\/blockquote>\s*<p>([\s\S]*?)<\/p>/)!;
  for (const name of ['Bluesky', 'Mastodon', 'Nostr', 'Riftn']) expect(answer).toContain(name);
  expect(next).toContain('Riftn publishes this guide');
  // Fees and what the creator keeps are two different numbers.
  expect(html).toMatch(/10% fee, or 1% with the top badge/);
  expect(html).toMatch(/You keep 90%, or 99% with the top badge/);
});

it('links each narrower comparison back to the main guide on its topic', () => {
  const hubs = JSON.parse(readFileSync(resolve('src/components/blog/guide-hubs.json'), 'utf8')) as Record<string, string[]>;
  const published = new Set((JSON.parse(readFileSync(resolve('public/blog-manifest.json'), 'utf8')) as { slug: string }[]).map(post => post.slug));
  const members = Object.values(hubs).flat();
  expect(new Set(members).size).toBe(members.length);
  for (const [hub, slugs] of Object.entries(hubs)) {
    expect(slugs).not.toContain(hub);
    for (const slug of [hub, ...slugs]) expect(published.has(slug), slug).toBe(true);
  }
});
