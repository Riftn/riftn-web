import { readFileSync } from 'node:fs';
import postcss from 'postcss';
import { expect, it } from 'vitest';

it('the home capsule and bottom nav match the same liquid-glass rule', () => {
  const css = postcss.parse(readFileSync('src/styles/glass-surfaces.css', 'utf8'));
  let navRule: postcss.Rule | undefined;
  css.walkRules(rule => {
    if (rule.selector.includes('[data-feed-island-surface]') && rule.selector.includes('[data-bottom-nav] > nav')) navRule = rule;
  });
  expect(navRule).toBeDefined();
  // CI's jsdom selector engine cannot evaluate nested :is/:not groups.
  // Parse the shared surface list with PostCSS instead of treating jsdom as
  // a CSS engine; the browser material declarations remain the same rule.
  const surfaces = navRule!.selector.match(/\n\s*:is\(([\s\S]*)\):not\(#_\):not\(#_\)$/)![1];
  const selectors = postcss.list.comma(surfaces);
  expect(selectors).toContain('[data-feed-island-surface]');
  expect(selectors).toContain('[data-bottom-nav] > nav');
  // Page islands already carry a stationary backdrop. Painting this material
  // on their parent as well creates two blur textures and a horizontal seam.
  expect(selectors).toContain('[data-feed-nav-outer] > [data-page-bento]:not([data-bento-flat]):not(:has(> [data-nav-glass-backdrop]))');
  expect(selectors.some(selector => selector.includes('button'))).toBe(false);
  const values = Object.fromEntries(navRule!.nodes.filter(node => node.type === 'decl').map(node => [(node as postcss.Declaration).prop, (node as postcss.Declaration).value]));
  expect(values['backdrop-filter']).toBe('var(--nav-glass-blur)');
  expect(values['-webkit-backdrop-filter']).toBe('var(--nav-glass-blur)');
  expect(values.background).toContain('var(--nav-glass-base)');
  expect(readFileSync('src/components/app/navigation/FeedIslandCapsule.tsx', 'utf8')).not.toContain('rounded-[15px]');
});

it('keeps media navigation out of shared glass rules even without a backdrop child', () => {
  const sheet = postcss.parse(readFileSync('src/styles/glass-surfaces.css', 'utf8'));
  sheet.walkRules(rule => {
    if (!/data-(feed-nav|bottom-nav|feed-island-surface|feed-new-posts|nav-glass-backdrop)/.test(rule.selector)) return;
    expect(rule.selector).not.toMatch(/data-theme=['"](?:immersive|scroller)['"]/);
  });
});

it('keeps the dark feed fill through shared glass and desktop overrides', () => {
  const css = readFileSync('src/index.css', 'utf8');
  expect(css).toContain('--feed-nav-fill: #18181b');
  expect(css).toMatch(/\[data-feed-nav-outer\]:has\(\[data-feed-nav\]\)\s*\{\s*background-color: #000 !important/);
  for (const file of ['glass-surfaces', 'desktop-kit']) {
    const sheet = postcss.parse(readFileSync(`src/styles/${file}.css`, 'utf8'));
    const fills: string[] = [];
    sheet.walkRules(rule => {
      if (!rule.selector.includes(':is([data-feed-nav], [data-kit-island]') || rule.selector.includes('::')) return;
      rule.walkDecls('background', decl => { fills.push(decl.value); });
    });
    expect(fills).toContainEqual(expect.stringContaining('var(--feed-nav-fill,'));
  }
});
