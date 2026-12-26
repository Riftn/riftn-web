import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(__dirname, '../styles/light-contrast.css'), 'utf8');
const rule = css.slice(css.indexOf('A strong see-through white is a mark'));

describe('marks on the light themes', () => {
  it('keeps bars, dots and chosen rims in readable ink on both light looks', () => {
    expect(rule).toContain("html:is([data-theme='light'], [data-system-tone='light'])");
    for (const name of ['.bg-white\\/70', '.bg-white\\/40', '.border-white\\/60', '.border-white\\/40', '.ring-white\\/60']) expect(rule).toContain(name);
  });

  it('leaves marks on pictures and in dark rooms white', () => {
    const selectors = rule.split('{').filter(part => /(bg|border|ring)-white\\\//.test(part));
    expect(selectors.length).toBe(4);
    for (const part of selectors) {
      expect(part).toContain('[data-on-media] *');
      expect(part).toContain('[data-keep-dark] *');
    }
  });
});
