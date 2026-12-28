import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import * as ethers from 'ethers';
import { describe, expect, it } from 'vitest';
import { importPartsByFile, partFinder } from './wallet-imports-plugin';

const root = createRequire(import.meta.url).resolve('ethers').replace(/lib\.commonjs[\\/].*$/, '');
const find = partFinder(file => readFileSync(path.join(root, file), 'utf8'));

const usedNames = () => {
  const src = path.resolve(__dirname, '..');
  const used = new Set<string>();
  for (const file of readdirSync(src, { recursive: true, encoding: 'utf8' })) {
    if (!/\.tsx?$/.test(file) || /\.test\./.test(file)) continue;
    for (const [, list] of readFileSync(path.join(src, file), 'utf8').matchAll(/import \{([^}]*)\} from ['"]ethers['"]/g)) {
      for (const part of list.split(',')) if (part.trim() && !/^type\s/.test(part.trim())) used.add(part.trim().split(/\s+as\s+/)[0]);
    }
  }
  return [...used];
};

describe('wallet imports', () => {
  it('finds the file of every part of ethers the site uses, and it holds that very part', async () => {
    const used = usedNames();
    expect(used.length).toBeGreaterThan(20);
    for (const name of used) {
      const part = find('lib.esm/ethers.js', name);
      expect(part, name).toBeTruthy();
      expect(path.basename(part!.file), name).not.toBe('index.js');
      const held = await import(/* @vite-ignore */ path.join(root, part!.file)) as Record<string, unknown>;
      expect(held[part!.name], name).toBe((ethers as unknown as Record<string, unknown>)[name]);
    }
  });

  it('points each name at its own file and leaves unknown names with the library', () => {
    const at = (from: string, name: string) => (name === 'gone' ? null : { from: `${from}/${name}.js`, name });
    const isIndex = (from: string) => from === 'ethers';
    expect(importPartsByFile('import { a, b as c, gone } from "ethers";\nuse(a);', isIndex, at))
      .toBe('import { a } from "ethers/a.js";import { b as c } from "ethers/b.js";import { gone } from "ethers";\nuse(a);');
    expect(importPartsByFile('import { a, \n//  old,\nb } from "ethers";', isIndex, at))
      .toBe('import { a } from "ethers/a.js";import { b } from "ethers/b.js";');
    expect(importPartsByFile('import { a } from "other";', isIndex, at)).toBeNull();
    expect(importPartsByFile('import { gone } from "ethers";', isIndex, at)).toBeNull();
  });
});
