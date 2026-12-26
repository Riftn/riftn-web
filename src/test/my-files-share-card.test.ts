/**
 * My Files at the edge: /app/files and its /f/<slug> share links answer with
 * a real page and their own share card, never a worker error.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import worker from '../../CLOUDFLARE_WORKER_SEO.js';

const APP_SHELL = readFileSync(resolve(__dirname, '../..', 'index.html'), 'utf8')
  .replace('/src/main.tsx', '/assets/app.js');

function makeEnv() {
  return {
    ASSETS: {
      fetch: vi.fn(async () => new Response(APP_SHELL, { status: 200, headers: { 'Content-Type': 'text/html' } })),
    },
  };
}

async function get(path: string, ua: string) {
  const res = await worker.fetch(new Request(`https://riftn.com${path}`, {
    headers: { Accept: 'text/html', 'User-Agent': ua },
  }), makeEnv(), { waitUntil() {} });
  return { status: res.status, body: await res.text() };
}

describe('My Files pages at the edge', () => {
  const CRAWLER = 'facebookexternalhit/1.1';
  const BROWSER = 'Mozilla/5.0 Chrome/149.0.0.0 Safari/537.36';

  it('gives crawlers /app/files with its share card and valid structured data', async () => {
    const res = await get('/app/files', CRAWLER);
    expect(res.status).toBe(200);
    expect(res.body).toContain('/og/files.jpg');
    expect(res.body).toContain('<link rel="canonical" href="https://riftn.com/app/files">');
    const ld = res.body.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
    expect(() => JSON.parse(ld || '')).not.toThrow();
  });

  it('gives crawlers a share link card that stays out of search', async () => {
    const res = await get('/f/abcdefghijkl', CRAWLER);
    expect(res.status).toBe(200);
    expect(res.body).toContain('/og/files.jpg');
    expect(res.body).toContain('noindex');
  });

  it('opens both pages in a browser', async () => {
    for (const path of ['/app/files', '/f/abcdefghijkl']) {
      const res = await get(path, BROWSER);
      expect(res.status).toBe(200);
      expect(res.body).toContain('<html');
    }
  });
});
