import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WinterSnow } from '@/components/app/WinterSnow';
import { frostKind } from '@/lib/menu-frost';
import { snowCount } from '@/lib/winterSky';

const where = vi.hoisted(() => ({ theme: 'winter', pathname: '/' }));
vi.mock('@/contexts/ThemeContext', () => ({ useAppTheme: () => ({ theme: where.theme }) }));
vi.mock('react-router-dom', () => ({ useLocation: () => ({ pathname: where.pathname }) }));

const source = (path: string) => readFileSync(resolve(process.cwd(), 'src', path), 'utf8');

describe('Winter', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('asks the page only for the frames the snow draws', () => {
    where.theme = 'winter';
    where.pathname = '/';
    vi.useFakeTimers();
    const frames: ((now: number) => void)[] = [];
    vi.stubGlobal('requestAnimationFrame', (run: (now: number) => void) => frames.push(run));
    vi.stubGlobal('cancelAnimationFrame', () => { frames.length = 0; });
    const paint = new Proxy({}, { get: () => () => {}, set: () => true });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(paint as never);
    const page = render(createElement(WinterSnow));
    vi.advanceTimersByTime(3000);
    expect(frames).toHaveLength(1);
    frames.shift()!(5000);
    expect(frames).toHaveLength(0);
    vi.advanceTimersByTime(20);
    expect(frames).toHaveLength(1);
    page.unmount();
    vi.advanceTimersByTime(100);
    expect(frames).toHaveLength(0);
  });

  it('draws in a worker where the browser can, and in the page again when that fails', () => {
    where.theme = 'winter';
    where.pathname = '/';
    const workers: { url: string; told: string[]; ended: boolean; onerror?: () => void }[] = [];
    vi.stubGlobal('Worker', class {
      told: string[] = [];
      ended = false;
      onerror?: () => void;
      constructor(public url: URL) { workers.push(this as never); }
      postMessage(message: { type: string; mode?: string }) { this.told.push(message.mode ?? message.type); }
      terminate() { this.ended = true; }
    });
    Object.defineProperty(navigator, 'userAgentData', { configurable: true, value: {} });
    HTMLCanvasElement.prototype.transferControlToOffscreen = () => ({}) as OffscreenCanvas;
    const inPage = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    try {
      const page = render(createElement(WinterSnow));
      expect(workers).toHaveLength(1);
      expect(String(workers[0].url)).toContain('snow.worker');
      expect(workers[0].told).toEqual(['canvas', 'size', 'still']);
      where.pathname = '/app/explore';
      page.rerender(createElement(WinterSnow));
      expect(workers[0].told.at(-1)).toBe('blow');
      expect(inPage).not.toHaveBeenCalled();

      const first = page.container.querySelector('[data-winter-snow]');
      act(() => workers[0].onerror!());
      expect(workers).toHaveLength(1);
      expect(workers[0].ended).toBe(true);
      expect(page.container.querySelector('[data-winter-snow]')).not.toBe(first);
      expect(inPage).toHaveBeenCalled();
      page.unmount();
    } finally {
      Reflect.deleteProperty(navigator, 'userAgentData');
      Reflect.deleteProperty(HTMLCanvasElement.prototype, 'transferControlToOffscreen');
    }
  });

  it('keeps the snow field proportional on narrow screens and bounded on large ones', () => {
    expect(snowCount(390, 844)).toBe(snowCount(844, 390));
    expect(snowCount(390, 844)).toBeLessThan(snowCount(1360, 852) / 2);
    expect(snowCount(3840, 2160)).toBe(230);
  });

  it('selects the alpine painting by shape without downloading both in the feed', () => {
    const file = (name: string) => '/brand-kit/bg/winter-' + name + '.webp';
    const wide = /@media \(min-aspect-ratio: 1\/1\) \{\s*html\[data-theme="winter"\] \[data-winter-sky\] \{ background-image: url\(([^)]+)\)/;
    expect(source('index.css').match(wide)?.[1]).toBe(file('landscape-first'));
    expect(readFileSync(resolve(process.cwd(), 'index.html'), 'utf8')).toContain("sky.href = '" + file('landscape-first') + "'");
    expect(source('components/app/WinterSnow.tsx')).toContain("winter-${landscape ? 'landscape' : 'portrait'}.webp");
    for (const [name, most] of [['landscape-first', 40_000], ['landscape', 300_000], ['portrait', 300_000]] as const) {
      const art = readFileSync(resolve(process.cwd(), 'public' + file(name)));
      expect(art.toString('latin1', 8, 12)).toBe('WEBP');
      expect(art.length).toBeLessThan(most);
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
    expect(css).not.toContain('html[data-theme="winter"] [data-feed-item] {');
    expect(css).toContain('[data-winter-snow] { z-index: -1; }');
    expect(source('App.tsx')).toContain('path="/arcade/santa-dash"');

    expect(source('pages/app/SettingsPage.tsx')).toContain("navigate('/arcade/santa-dash'");
  });

  it('has its sky in the start page, and none on a preview, a stream overlay or a page without snow', () => {
    const sky = document.createElement('div');
    sky.id = 'winter-sky';
    document.body.append(sky);
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    expect(html).toContain('<div id="winter-sky" data-winter-sky aria-hidden="true"></div>');
    expect(html.indexOf('id="winter-sky"')).toBeLessThan(html.indexOf('<div id="root">'));
    expect(source('index.css')).toContain('html[data-theme="winter"]:not([data-obs-overlay]) [data-winter-sky]:not([hidden]) { display: block; }');
    where.theme = 'winter';
    where.pathname = '/';
    const page = render(createElement(WinterSnow));
    expect(sky.hidden).toBe(false);
    where.pathname = '/feedbuilder';
    page.rerender(createElement(WinterSnow));
    expect(sky.hidden).toBe(true);
    page.unmount();
    sky.remove();
  });

  it('puts Winter posts in the original clear desktop side panel rules', () => {
    const desktop = source('styles/desktop-kit.css');
    expect(desktop).toContain("[data-theme='winter'] { --g-pane: transparent; }");
    const selector = "[data-theme='winter'] :is([data-feed-item], [data-feed-list-item])";
    const rules = desktop.split('}').filter(rule => rule.includes(selector));
    expect(rules).toHaveLength(2);
    for (const rule of rules) expect(rule).toContain('[data-side-panel]');
    expect(rules[0]).toContain('background: var(--g-pane) !important');
    expect(rules[0]).toContain('box-shadow: var(--g-pane-edge) !important');
    expect(rules[1]).toContain('backdrop-filter: var(--g-blur) !important');
    expect(desktop).not.toContain("[data-theme='winter'] [data-feed-item] { --g-pane:");
    for (const file of ['index.css', 'styles/glass-surfaces.css', 'styles/desktop-kit.css']) {
      expect(source(file)).not.toContain('--winter-pane');
      expect(source(file)).not.toContain('#0c2035');
    }
    const inbox = source('styles/messages-cards.css');
    expect(inbox).toContain('--mc-pane: var(--g-pane,');
    expect(inbox).toContain('--mc-rim: var(--g-pane-edge,');
    expect(inbox).not.toContain('rgb(9 26 44 / 0.62)');
  });

  it('backs the Winter navigation and phone menu independently of the cards', () => {
    const nav = source('index.css').split('html[data-theme="winter"] :is([data-feed-nav], [data-kit-island], [data-feed-island-surface])')[1].split('}')[0];
    expect(nav).toContain('--feed-nav-fill: #16344d');
    expect(nav).toContain('--nav-glass-base: var(--feed-nav-fill)');
    expect(['hazy', 'winter', 'glass'].map(frostKind)).toEqual(['hazy', null, 'plain']);
    const menu = source('styles/menu-frost.css');
    expect(menu).toContain("html[data-theme='winter'] [data-menu-glass]");
    expect(menu).toContain('--menu-solid: #16344d');
    expect(menu).toContain('backdrop-filter: blur(36px) saturate(155%) !important');
    expect(menu).toContain('[data-menu-glass] [data-menu-footer]');
    expect(menu).toContain('prefers-reduced-transparency: reduce');
    const header = source('components/app/navigation/MobileHeader.tsx');
    expect(header).toContain('data-menu-glass=""');
    expect(header).not.toContain('<MenuFrost edge="sheet"');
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
