import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const cssFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return cssFiles(path);
    return name.endsWith('.css') ? [path] : [];
  });

// The build writes the -webkit- twin itself. Written by hand after the plain
// line, it made the build keep only the twin, which Chrome and Firefox ignore:
// call screens had no blur there, and "no blur" rules did nothing.
it('never hand-writes a -webkit-backdrop-filter next to the plain one', () => {
  const wrong: string[] = [];
  for (const file of cssFiles('src')) {
    const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, body] of css.matchAll(/\{([^{}]*)\}/g)) {
      const lines = body.split(';').map((line) => line.trim());
      if (lines.some((line) => line.startsWith('-webkit-backdrop-filter:')) && lines.some((line) => line.startsWith('backdrop-filter:'))) {
        wrong.push(`${file}: ${body.trim().slice(0, 60)}`);
      }
    }
  }
  expect(wrong).toEqual([]);
});
