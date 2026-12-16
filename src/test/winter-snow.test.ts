import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { snowCount, snowDots, winterSky } from '@/lib/winterSky';

const source = (path: string) => readFileSync(resolve(process.cwd(), 'src', path), 'utf8');

describe('Winter', () => {
  it('keeps the snow field proportional on narrow screens and bounded on large ones', () => {
    expect(snowCount(390, 844)).toBe(snowCount(844, 390));
    expect(snowCount(390, 844)).toBeLessThan(snowCount(1360, 852) / 2);
    expect(snowCount(3840, 2160)).toBe(230);
    expect(snowDots(80, 120, 9, 57, 1).match(/M/g)).toHaveLength(9);
    expect(winterSky(true)).toContain(snowDots(720, 670, 105, 779, 1.05));
    expect(winterSky()).not.toMatch(/NaN|Infinity/);
  });

  it('keeps the boot fill, feed and both ways into a post open to the sky', () => {
    const css = source('index.css');
    const surfaces = css.match(/html\[data-theme="winter"\] :is\(([^{}]+)\):not\(\[data-keep-dark\]\)\s*\{\s*background-color: transparent !important/)?.[1];
    for (const marker of ['#root', '[data-main-panel]', '[data-post-page]', '[data-post-overlay]', '[data-post-overlay-backdrop]']) {
      expect(surfaces).toContain(marker);
    }
    expect(source('pages/app/SinglePostPage.tsx').match(/data-post-page/g)).toHaveLength(3);
    expect(source('components/app/post-stage/PostStagePhone.tsx')).toContain('data-post-page');
    expect(css).toContain('[data-winter-snow] { z-index: -1; }');
    expect(css).toContain('[data-winter-snow][data-playing]');
  });

  it('respects motion changes and leaves media alone while it snows', () => {
    const scene = source('components/app/WinterSnow.tsx');
    expect(scene).toContain('prefers-reduced-motion: reduce');
    expect(scene).toContain('subscribeBackgroundPaused(sync)');
    expect(scene).not.toContain('getBoundingClientRect');
    expect(scene).toContain('e.defaultPrevented');
  });
});
