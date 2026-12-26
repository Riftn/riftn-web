import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { expect, it } from 'vitest';

const root = resolve(__dirname, '../../supabase/functions');

// Each function is uploaded with its own folder and _shared, nothing else, so
// a file borrowed from another function only fails once it is deployed.
it('edge functions import local files only from their own folder or _shared', () => {
  const outside: string[] = [];
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.tsx?$/.test(entry.name)) continue;
    const file = join(entry.parentPath ?? entry.path, entry.name);
    const [owner] = relative(root, file).split('/');
    for (const [, path] of readFileSync(file, 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
      const [target] = relative(root, resolve(dirname(file), path)).split('/');
      if (target !== owner && target !== '_shared') outside.push(`${relative(root, file)} -> ${path}`);
    }
  }
  expect(outside).toEqual([]);
});
