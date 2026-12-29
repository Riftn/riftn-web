import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(path, 'utf8');
const css = read('src/styles/solid-page-tops.css');
/** How many ids a rule counts for: the sheets it has to beat stack `:not(#_)`. */
const weight = (rule: string) => rule.split(':not(#_)').length - 1;
const rule = (end: string) => css.split('}').find((block) => block.includes(end)) ?? '';

describe('sticky page tops in Legacy dark and light', () => {
  it('loads after the sheets that make the tops see-through', () => {
    const main = read('src/main.tsx');
    for (const sheet of ['index.css', 'styles/system-light.css', 'styles/legacy-open.css']) {
      expect(main.indexOf('styles/solid-page-tops.css')).toBeGreaterThan(main.indexOf(sheet));
    }
  });

  it('keeps the sticky backing solid and reserves the grey pill for feed controls', () => {
    expect(css).toMatch(/--page-top: #000;/);
    expect(css).toMatch(/--page-top: #fff;/);
    expect(css).toMatch(/--page-top-pill: #f4f4f7;/);
    expect(css).not.toMatch(/rgba|\/ ?\./);
    expect(rule('[data-feed-nav-outer]:not(')).toContain('background: var(--page-top) !important');
    expect(rule('[data-feed-new-posts-chip]')).toContain('background: var(--page-top-pill) !important');
    expect(rule('[data-feed-new-posts-chip]')).toContain('[data-feed-nav]:not([data-kit-pill])');
    expect(rule('[data-feed-new-posts-chip]')).toContain(':not([data-kit-search-drawer])');
    expect(rule('[data-feed-new-posts-chip]')).not.toContain('[data-page-bento]');
  });

  it('removes glass from shared and standalone page headers at both widths', () => {
    const header = rule('&:has(> :is([data-kit-pill], [data-page-bento]');
    expect(weight(header)).toBeGreaterThan(12);
    expect(header).not.toContain('[data-main-panel]');
    expect(header).toContain('[data-home-tabs], [data-profile-tabs]');
    expect(header).toContain('background: var(--page-top) !important');
    const surface = rule('& > :is([data-kit-pill], [data-page-bento]');
    expect(surface).toContain('[data-kit-search-drawer]');
    for (const style of ['background: var(--page-top)', 'border-radius: 0', 'box-shadow: none', 'backdrop-filter: none']) {
      expect(surface).toContain(style + ' !important');
    }
    expect(rule('[data-nav-glass-backdrop]')).toContain('display: none !important');
    expect(read('src/components/app/page-kit/PageKit.tsx')).toContain('data-page-bento data-kit-island');
    expect(read('src/components/app/PageSkeletons.tsx')).toContain('data-feed-nav data-kit-pill');
  });

  it('keeps Guide search and navigation unboxed with a visible focus line', () => {
    const guide = read('src/pages/GuidePage.tsx');
    expect(guide).toMatch(/data-feed-nav-outer data-guide-toolbar[^>]*>\s*<div data-page-bento/);
    expect(guide).toContain('data-guide-search-icon');
    expect(rule('[data-guide-toolbar] :is(input, button')).toContain('background: transparent !important');
    expect(rule('[data-guide-toolbar] input:focus')).toContain('inset 0 -2px currentColor');
  });

  it('outweighs the open-page sheet and leaves the other themes alone', () => {
    for (const end of ['[data-feed-nav-outer]:not(', '[data-feed-new-posts-chip]']) {
      expect(weight(rule(end))).toBeGreaterThan(12);
    }
    const selectors = css.match(/html\[[^\n]+/g) ?? [];
    expect(selectors.length).toBeGreaterThan(0);
    for (const selector of selectors) {
      expect(selector).toMatch(/^html\[data-theme='system'\]/);
      expect(selector).toContain(':not([data-colourful])');
    }
  });
});
