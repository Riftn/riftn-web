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

  it('keeps a small empty dot or line, and a choice told apart by a wash alone', () => {
    for (const name of ['.w-px', '.h-1\\.5', '.bg-white\\/15', '.bg-white\\/25']) expect(rule).toContain(name);
    expect(rule).toContain(":is([aria-pressed='true'], [role='tab'][aria-selected='true']):is([class*='aria-pressed:bg-white/'], .bg-white\\/10");
    expect(rule).toContain('--soft-key: rgb(11 11 13 / 0.1)');
    expect(rule).toContain("[data-post-mode-tabs] button[aria-pressed='true']");
  });

  it('keeps a word and an icon readable under the mouse', () => {
    const hover = rule.slice(rule.indexOf('Under the mouse'), rule.indexOf('told apart by brightness alone'));
    expect(hover).toContain("[class*='hover:text-white']");
    expect(hover).toContain("[class*=' hover:bg-zinc-7']");
    expect(hover.match(/\[data-keep-dark\] \*/g)).toHaveLength(2);
  });

  it('leaves marks on pictures and in dark rooms white', () => {
    const selectors = rule.split('{').filter(part => /(bg|border|ring)-white\\\//.test(part));
    expect(selectors.length).toBe(8);
    for (const part of selectors) {
      expect(part).toContain('[data-on-media] *');
      expect(part).toContain('[data-keep-dark] *');
    }
  });
});

it('gives a text box a fill and a line on Minimal Light', () => {
  const box = css.slice(css.indexOf('Minimal Light: a text box'));
  expect(box).toContain('html[data-theme="light"] :is(input:not(');
  expect(box).toContain('[data-keep-dark] *');
  expect(box).toMatch(/border-color: rgba\(0, 0, 0/);
  expect(box).toContain('.border-dashed[class*="border-white/"]');
});
