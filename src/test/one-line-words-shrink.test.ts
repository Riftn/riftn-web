import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(__dirname, '../index.css'), 'utf8');

describe('one-line words in a row', () => {
  it('give way to the buttons next to them', () => {
    // `overflow-x: clip` keeps a flex child at its full width, so a long
    // folder or community name ran over the buttons beside it.
    const block = css.match(/@supports \(overflow: clip\) \{\s*\.truncate \{[\s\S]*?\n\}/)?.[0] ?? '';
    expect(block).toMatch(/overflow-x: clip/);
    expect(block).toMatch(/:where\(\.truncate\) \{\s*min-width: 0;/);
  });
});
