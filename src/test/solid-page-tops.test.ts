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

  it('fills the wrapper and the pill with solid colours', () => {
    expect(css).toMatch(/--page-top: #000;/);
    expect(css).toMatch(/--page-top: #fff;/);
    expect(css).toMatch(/--page-top-pill: #f4f4f7;/);
    expect(css).not.toMatch(/rgba|\/ ?\./);
    expect(rule('[data-feed-nav-outer]:not(')).toContain('background: var(--page-top) !important');
    expect(rule('[data-feed-new-posts-chip]')).toContain('background: var(--page-top-pill) !important');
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
