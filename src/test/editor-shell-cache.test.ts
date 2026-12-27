// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import worker from '../../CLOUDFLARE_WORKER_SEO.js';

const browser = 'Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36';
const shell = '<!doctype html><html><head><script type="module" src="/assets/current-shell.js"></script></head><body><div id="root"></div></body></html>';
const serve = (path: string, body = shell, type = 'text/html', cache = 'public, max-age=0, must-revalidate') => {
  const fetch = vi.fn(async () => new Response(body, { headers: { 'Content-Type': type, 'Cache-Control': cache, ETag: '"shell"', 'Last-Modified': 'Sat, 26 Dec 2026 10:00:00 GMT' } }));
  return { fetch, response: worker.fetch(new Request(`https://riftn.com${path}`, { headers: { 'User-Agent': browser } }), { ASSETS: { fetch } }, {}) as Promise<Response> };
};

describe('fresh editor shell after a deployment', () => {
  it.each(['/editor', '/editor?editor-check=current', '/', '/maldoteth', '/settings'])('asks for the SPA shell anew on every visit to %s', async path => {
    const { fetch, response } = serve(path), result = await response;
    expect(result.status).toBe(200);
    expect(await result.text()).toContain('/assets/current-shell.js');
    for (const header of ['CDN-Cache-Control', 'Cloudflare-CDN-Cache-Control']) expect(result.headers.get(header)).toBe('no-store');
    // The browser may keep it for Back only (`no-store` forbids that too), and has no name to ask "still the same?" with.
    expect(result.headers.get('Cache-Control')).toBe('private, no-cache');
    for (const header of ['ETag', 'Last-Modified']) expect(result.headers.get(header)).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('retains immutable caching for hashed scripts', async () => {
    const result = await serve('/assets/current-shell.js', 'export default {}', 'text/javascript', 'public, max-age=31536000, immutable').response;
    expect(result.status).toBe(200);
    expect(result.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
    expect(result.headers.get('CDN-Cache-Control')).toBeNull();
    expect(await result.text()).toBe('export default {}');
  });
  it('keeps a missing old chunk a non-cacheable 404', async () => {
    const result = await serve('/assets/removed-editor.js').response;
    expect(result.status).toBe(404);
    expect(result.headers.get('Cache-Control')).toBe('no-store');
    expect(await result.text()).not.toContain('current-shell.js');
  });
  it('gives an older browser a code file by its short name', async () => {
    const js = { headers: { 'Content-Type': 'text/javascript', 'Cache-Control': 'public, max-age=31536000, immutable' } };
    const fetch = vi.fn(async (input: Request | URL) => {
      const path = new URL(input instanceof Request ? input.url : input).pathname;
      if (path === '/assets/names-thelist0.json') return Response.json({ 'Home.js': 'Home-x7k2abcd.js' });
      return /^\/assets\/(Home-x7k2abcd|react-reactt00)\.js$/.test(path) ? new Response(path, js) : new Response(shell, { headers: { 'Content-Type': 'text/html' } });
    });
    const ask = (path: string) => worker.fetch(new Request(`https://riftn.com/assets/by-name/${path}`, { headers: { 'User-Agent': browser } }), { ASSETS: { fetch } }, {}) as Promise<Response>;
    const home = await ask('thelist0/Home.js');
    expect(await home.text()).toBe('/assets/Home-x7k2abcd.js');
    expect(home.headers.get('Cache-Control')).toContain('immutable');
    expect(await (await ask('thelist0/react-reactt00.js')).text()).toBe('/assets/react-reactt00.js');
    for (const gone of ['thelist0/Removed.js', 'oldlist0/Home.js']) {
      const missing = await ask(gone);
      expect(missing.status).toBe(404);
      expect(missing.headers.get('Cache-Control')).toBe('no-store');
    }
  });
  it('retains the separate cached editor information page for crawlers', async () => {
    const fetch = vi.fn(async () => new Response('{}', { headers: { 'Content-Type': 'application/json' } }));
    const result = await worker.fetch(new Request('https://riftn.com/editor', { headers: { 'User-Agent': 'Googlebot/2.1' } }), { ASSETS: { fetch } }, {}) as Response;
    expect(result.status).toBe(200);
    expect(result.headers.get('Cache-Control')).toContain('s-maxage=3600');
    expect(result.headers.get('CDN-Cache-Control')).toBeNull();
    expect(await result.text()).not.toContain('/assets/current-shell.js');
  });
});
