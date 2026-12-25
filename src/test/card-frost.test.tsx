import { act, render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const css = readFileSync('src/styles/card-frost.css', 'utf8');

type Setup = { chromium?: boolean; iphone?: boolean; phone?: boolean; plain?: boolean };
let queries: Record<string, { matches: boolean; fire: () => void }>;

async function setup({ chromium = true, iphone = false, phone = true, plain = false }: Setup = {}) {
  vi.resetModules();
  queries = {};
  vi.stubGlobal('CSS', {
    supports: (prop: string) => (prop === 'animation-timeline' ? chromium : prop === '-webkit-touch-callout' ? iphone : false),
  });
  vi.stubGlobal('requestIdleCallback', (run: () => void) => { queueMicrotask(run); return 1; });
  window.matchMedia = ((query: string) => {
    const listeners = new Set<() => void>();
    const entry = queries[query] ??= {
      matches: query.includes('max-width') ? phone : plain,
      fire: () => listeners.forEach(listener => listener()),
    };
    return {
      get matches() { return entry.matches; },
      media: query,
      addEventListener: (_: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
    } as unknown as MediaQueryList;
  }) as typeof window.matchMedia;
  const { CardFrost } = await import('@/components/app/feeds/CardFrost');
  const view = render(<div data-feed-item=""><CardFrost /><p>post</p></div>);
  const card = view.container.querySelector<HTMLElement>('[data-feed-item]')!;
  // The painting is its own file: have it loaded, so the wait is not a race.
  await import('@/assets/winter/portrait-frost.json');
  const settle = () => act(async () => { for (let i = 0; i < 20; i++) await new Promise(done => setTimeout(done, 5)); });
  await settle();
  return { card, settle, view };
}

describe('Winter post cards on phones', () => {
  beforeEach(() => { document.documentElement.dataset.theme = 'winter'; });
  afterEach(() => {
    delete document.documentElement.dataset.theme;
    document.querySelectorAll('style[data-card-frost-art]').forEach(node => node.remove());
    vi.unstubAllGlobals();
  });

  it('wear the ready-made frost, under everything in the card', async () => {
    const { card } = await setup();
    expect(card.hasAttribute('data-frosted')).toBe(true);
    expect(card.firstElementChild?.hasAttribute('data-card-frost')).toBe(true);
    expect(document.querySelectorAll('style[data-card-frost-art]')).toHaveLength(1);
  });

  it.each([
    ['another theme', {}, 'cosmic'],
    ['a computer or a phone on its side', { phone: false }, 'winter'],
    ['someone who asked for less transparency', { plain: true }, 'winter'],
    ['a browser that cannot keep it in place', { chromium: false }, 'winter'],
    ['an iPhone', { iphone: true }, 'winter'],
  ] as [string, Setup, string][])('keep the glass they had for %s', async (_, options, theme) => {
    document.documentElement.dataset.theme = theme;
    const { card } = await setup(options);
    expect(card.hasAttribute('data-frosted')).toBe(false);
    expect(card.querySelector('[data-card-frost]')).toBeNull();
    expect(document.querySelector('style[data-card-frost-art]')).toBeNull();
  });

  it('change over with the theme, both ways', async () => {
    const { card, settle } = await setup();
    document.documentElement.dataset.theme = 'system';
    await settle();
    expect(card.hasAttribute('data-frosted')).toBe(false);
    document.documentElement.dataset.theme = 'winter';
    await settle();
    expect(card.hasAttribute('data-frosted')).toBe(true);
  });

  it('move the painting without the page: percentages and no live blur', () => {
    expect(css).toMatch(/from \{ transform: translateY\(-100svh\); \}\s*to \{ transform: translateY\(100%\); \}/);
    expect(css).toContain('view-timeline-inset: 0px;');
    expect(css.match(/backdrop-filter:(?! none)/)).toBeNull();
  });

  it('are never what the browser holds on to when something above them changes height', () => {
    const shape = css.slice(css.indexOf('\n[data-card-frost] {'), css.indexOf("[data-card-frost='flush']"));
    expect(shape).toContain('overflow-anchor: none;');
  });
});
