import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = (name: string) => readFileSync(join(process.cwd(), 'src/styles', name), 'utf8');

/**
 * On the System themes a page's sections sit edge to edge, so their gap is
 * taken away. A block that asks for its own space (`mt-4`) keeps it, or its
 * words touch the line above (My Files did).
 */
describe('System themes keep the space a block asks for', () => {
  for (const file of ['page-kit.css', 'system-immersive.css']) {
    it(file, () => {
      const rules = [...css(file).matchAll(/([^{}]*\[data-kit-body\][^{}]*:first-child[^{}]*)\{\s*margin-top: 0;/g)];
      expect(rules.length).toBeGreaterThan(0);
      for (const [, selector] of rules) expect(selector).toContain(":not([class*='mt-'])");
    });
  }
});
