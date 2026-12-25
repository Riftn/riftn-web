import { describe, expect, it, vi } from 'vitest';
import { drawFilterOverlay, hasOverlay, isFilterId, lookCss, NEUTRAL_LOOK, tintCss, vignetteCss } from './made-filters';
import worker from '../../CLOUDFLARE_WORKER_SEO.js';

describe('filters people make', () => {
  it('draws the look as the post composer filter string, in the same order', () => {
    expect(lookCss(NEUTRAL_LOOK)).toBeUndefined();
    expect(lookCss({ ...NEUTRAL_LOOK, brightness: 110, saturation: 130, sepia: 20, hueRotate: -15 }))
      .toBe('brightness(1.1) saturate(1.3) sepia(0.2) hue-rotate(-15deg)');
  });

  it('caps the wash and only lays something over when there is something to lay', () => {
    expect(tintCss({ color: '#ff8800', amount: 90 })).toBe('rgba(255,136,0,0.6)');
    expect(tintCss({ color: 'red', amount: 20 })).toBeNull();
    expect(vignetteCss(0)).toBeNull();
    expect(hasOverlay({ tint: null, vignette: 0, frameUrl: null })).toBe(false);
    expect(hasOverlay({ tint: null, vignette: 0, frameUrl: 'https://cdn.example/frame.webp' })).toBe(true);
  });

  it('paints the wash, then the vignette, then the frame', () => {
    const calls: string[] = [];
    const ctx = {
      save: () => calls.push('save'), restore: () => calls.push('restore'),
      fillRect: () => calls.push(`fill:${String(ctx.fillStyle)}`),
      createRadialGradient: () => ({ addColorStop: () => undefined }),
      drawImage: () => calls.push('frame'),
      fillStyle: '' as unknown,
    };
    const frame = { naturalWidth: 9, naturalHeight: 16, width: 9, height: 16 } as HTMLImageElement;
    drawFilterOverlay(ctx as unknown as CanvasRenderingContext2D, { tint: { color: '#000000', amount: 10 }, vignette: 50 }, frame, 1080, 1920);
    expect(calls[1]).toBe('fill:rgba(0,0,0,0.1)');
    expect(calls[2]).toMatch(/^fill:/);
    expect(calls[3]).toBe('frame');
  });

  it('knows a filter id', () => {
    expect(isFilterId('64b0000000000000000000ab')).toBe(true);
    expect(isFilterId('../admin')).toBe(false);
  });

  it('unfurls a filter link with its name, maker and the Filters card', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.includes('/filters/64b0000000000000000000ab')) {
        return new Response(JSON.stringify({ filter: { id: '64b0000000000000000000ab', name: 'Summer <gala>', author: { username: 'the_explorer' } } }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    });
    try {
      const env = { ASSETS: { fetch: vi.fn(async () => new Response('<!doctype html><html><head><title>Riftn</title></head><body><div id="root"></div></body></html>', { status: 200, headers: { 'Content-Type': 'text/html' } })) } };
      const res = await worker.fetch(new Request('https://riftn.com/filter/64b0000000000000000000ab', { headers: { 'User-Agent': 'Twitterbot/1.0' } }), env, { waitUntil() {} });
      const body = await res.text();
      expect(res.status).toBe(200);
      expect(body).toContain('Summer &lt;gala&gt;: a filter by @the_explorer on Riftn');
      expect(body).toMatch(/og:image" content="https:\/\/riftn\.com\/og\/filters\.jpg/);
      expect(body).toContain('<link rel="canonical" href="https://riftn.com/filter/64b0000000000000000000ab"');
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
