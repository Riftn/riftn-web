import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { quietSheets } from './quiet-sheets-plugin';

const vaul = readFileSync(createRequire(import.meta.url).resolve('vaul').replace(/index\.js$/, 'index.mjs'), 'utf8');

describe('sheets that do not measure the page on every drawing', () => {
  it('still knows every place in the installed vaul', () => {
    expect(quietSheets(vaul)).not.toBeNull();
  });

  it('leaves a changed vaul alone', () => {
    expect(quietSheets(vaul.replace('const containerSize = container ?', 'const size = container ?'))).toBeNull();
  });
});
