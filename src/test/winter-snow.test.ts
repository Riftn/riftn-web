import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { snowCount } from '@/lib/winterSky';

const source = (path: string) => readFileSync(resolve(process.cwd(), 'src', path), 'utf8');

describe('Winter', () => {
  it('keeps the snow field proportional on narrow screens and bounded on large ones', () => {
    expect(snowCount(390, 844)).toBe(snowCount(844, 390));
    expect(snowCount(390, 844)).toBeLessThan(snowCount(1360, 852) / 2);
    expect(snowCount(3840, 2160)).toBe(230);
  });

  it('selects the alpine painting by shape without downloading both in the feed', () => {
    const scene = source('components/app/WinterSnow.tsx');
    expect(scene).toContain('min-aspect-ratio: 1/1');
    for (const name of ['landscape', 'portrait']) {
      expect(scene).toContain("import('@/assets/winter/" + name + ".json')");
      const { width, height, uri } = JSON.parse(source('assets/winter/' + name + '.json'));
      expect(width > height).toBe(name === 'landscape');
      expect(uri).toMatch(/^data:image\/webp;base64,UklGR/);
      expect(uri.length).toBeLessThan(400_000);
    }
    expect(JSON.parse(source('assets/winter/preview.json')).uri.length).toBeLessThan(32_000);
  });

  it('keeps the boot fill, feed and both ways into a post open to the sky', () => {
    const css = source('index.css');
    const surfaces = css.match(/html\[data-theme="winter"\] :is\(([^{}]+)\):not\(\[data-keep-dark\]\)\s*\{\s*background-color: transparent !important/)?.[1];
    for (const marker of ['#root', '[data-main-panel]', '[data-post-page]', '[data-post-overlay]', '[data-post-overlay-backdrop]']) {
      expect(surfaces).toContain(marker);
    }
    expect(source('pages/app/SinglePostPage.tsx').match(/data-post-page/g)).toHaveLength(3);
    expect(source('components/app/post-stage/PostStagePhone.tsx')).toContain('data-post-page');
    expect(css).toContain('--tint-card: var(--tint-bento)');
    expect(css).not.toContain('html[data-theme="winter"] [data-feed-item] {');
    const compactPane = css.indexOf('--winter-pane: linear-gradient(var(--theme-control-fill), var(--theme-control-fill))');
    expect(compactPane).toBeGreaterThan(0);
    expect(css.indexOf('--winter-pane: linear-gradient(#0c2035, #0c2035)')).toBeGreaterThan(compactPane);
    expect(css).toContain('[data-winter-snow] { z-index: -1; }');
    expect(source('App.tsx')).toContain('path="/arcade/santa-dash"');

    expect(source('pages/app/SettingsPage.tsx')).toContain("navigate('/arcade/santa-dash'");
  });

  it('shares the Winter pane across the page kit, posts, side panels and inbox', () => {
    const glass = source('styles/glass-surfaces.css').split("html[data-theme='winter']:not(#_)")[1].split('}')[0];
    for (const hook of ['data-page-bento', 'data-feed-item', 'data-feed-list-item', 'data-side-panel', 'data-kit-section', 'data-tv-stage', 'data-stage-surface', 'data-shorts-panel']) {
      expect(glass).toContain(`[${hook}]`);
    }
    expect(glass).toContain('background: var(--winter-pane)');
    expect(glass).toContain('backdrop-filter: var(--tint-glass-blur)');
    expect(glass).toContain(':has([data-page-bento])');
    const desktop = source('styles/desktop-kit.css');
    expect(desktop).toContain('--g-pane: var(--winter-pane)');
    expect(desktop).not.toContain("[data-theme='winter'] [data-feed-item] { --g-pane:");
    const inbox = source('styles/messages-cards.css');
    expect(inbox).toContain('--mc-card: var(--winter-pane)');
    expect(inbox).toContain('--mc-rim: var(--winter-rim)');
    expect(inbox).not.toContain('rgb(9 26 44 / 0.62)');
    expect(source('index.css')).toContain('--winter-pane: linear-gradient(#0c2035, #0c2035)');
  });

  it('checks nested pages for local Winter panel overrides', () => {
    const pages = readdirSync(resolve(process.cwd(), 'src/pages'), { recursive: true, encoding: 'utf8' })
      .filter(path => path.endsWith('.tsx') && !path.includes('.test.'));
    expect(pages).toContain('app/MessagesPage.tsx');
    expect(pages).toContain('app/SinglePostPage.tsx');
    const overrides = pages.filter(path => {
      const page = source('pages/' + path);
      return /(?:===\s*['"]winter['"]|data-theme=.winter.)[^\n]{0,100}(?:background(?:Color)?\s*:|bg-(?:black|zinc-9)|--g-pane|--tint-card)/.test(page);
    });
    expect(overrides).toEqual([]);
  });

  it('keeps discussion text legible against both the night sky and the post panel', () => {
    const winter = source('styles/post-stage.css').split("html[data-theme='winter'] {")[1].split('}')[0];
    const colors = Object.fromEntries([...winter.matchAll(/--stage-([\w-]+): #([a-f0-9]{6});/g)].map(([, name, hex]) => [name, hex]));
    const luminance = (hex: string) => {
      const channel = (offset: number) => {
        const v = parseInt(hex.slice(offset, offset + 2), 16) / 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
    };
    for (const ink of [colors.ink, colors.muted, colors.accent]) {
      for (const bg of ['071423', colors.solid, colors['on-accent']]) {
        expect((luminance(ink) + 0.05) / (luminance(bg) + 0.05)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('respects motion changes and leaves media alone while it snows', () => {
    const scene = source('components/app/WinterSnow.tsx');
    expect(scene).toContain('prefers-reduced-motion: reduce');
    expect(scene).toContain('subscribeBackgroundPaused(sync)');
    expect(scene).not.toContain('getBoundingClientRect');
    expect(scene).not.toContain("addEventListener('keydown'");
    expect(scene).toContain('subscribeFeedScrollSettled(');
    const activity = source('lib/feed-scroll-activity.ts');
    for (const event of ['wheel', 'scroll', 'touchstart', 'touchend', 'touchcancel', 'blur']) {
      expect(activity).toContain(`addEventListener('${event}'`);
      expect(activity).toContain(`removeEventListener('${event}'`);
    }
    for (const event of ['touchend', 'touchcancel', 'pointercancel']) {
      expect(scene).toContain(`addEventListener('${event}'`);
      expect(scene).toContain(`removeEventListener('${event}'`);
    }
  });
});
