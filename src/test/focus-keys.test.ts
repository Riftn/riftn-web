import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const CSS = readFileSync(resolve(__dirname, '../styles/focus-keys.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('no outline on click', () => {
  it('covers text fields as well as buttons unless the keyboard is in use', () => {
    const rule = CSS.match(/([^{}]*)\{\s*outline: none !important;/)?.[1] ?? '';
    expect(rule).toContain('html:not([data-focus-keys])');
    expect(rule).not.toMatch(/input|textarea|contenteditable/);
  });

  it('starts resting outlines from see-through, so a fade cannot flash the text colour', () => {
    expect(CSS).toMatch(/:where\(:not\(:focus\)\)\s*\{\s*outline-color: transparent;/);
  });
});
