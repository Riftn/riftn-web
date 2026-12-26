import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * The app's pages never carry the `.dark` class. A dark theme gets its colours
 * from one block in index.css, and a colour missing there keeps its LIGHT
 * value: sliders, progress bars and ticks were navy on black that way.
 */
const css = readFileSync('src/index.css', 'utf8');
const names = (block: string) => new Set([...block.matchAll(/^\s*--([\w-]+):/gm)].map(match => match[1]));
const blockAfter = (selector: string) => {
  const from = css.indexOf(selector);
  expect(from, selector).toBeGreaterThan(-1);
  return css.slice(from, css.indexOf('}', from));
};

describe('colours of the dark themes', () => {
  it('names every colour the light list names', () => {
    const light = names(blockAfter('  :root {'));
    const dark = names(blockAfter("html:not([data-theme='light']):not([data-system-tone='light']) {"));
    // One red for both, no colour, and a menu kit the app does not use.
    const shared = /^(destructive|destructive-foreground|radius|zinc-500|sidebar-.*)$/;
    expect([...light].filter(name => !dark.has(name) && !shared.test(name))).toEqual([]);
  });
});
