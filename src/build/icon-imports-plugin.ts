import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { Plugin } from 'vite';

/** Which file of lucide-react holds each icon name, read from the library's own index. */
export function iconFiles(index: string): Map<string, string> {
  const files = new Map<string, string>();
  for (const [, names, file] of index.matchAll(/export \{([^}]*)\} from '\.\/icons\/([\w-]+)\.js'/g)) {
    for (const [, name] of names.matchAll(/default as (\w+)/g)) files.set(name, file);
  }
  return files;
}

/** `import { Play } from 'lucide-react'` becomes an import of Play's own file. Other names stay as they are. */
export function importIconsByFile(code: string, files: ReadonlyMap<string, string>): string | null {
  let changed = false;
  const out = code.replace(/import\s*\{([^}]*)\}\s*from\s*(['"])lucide-react\2;?/g, (whole, list: string) => {
    const rest: string[] = [];
    const lines: string[] = [];
    for (const part of list.split(',').map(name => name.trim()).filter(Boolean)) {
      const [name, local = name] = part.split(/\s+as\s+/);
      const file = files.get(name);
      if (file) lines.push(`import ${local} from "lucide-react/dist/esm/icons/${file}.js";`);
      else rest.push(part);
    }
    if (!lines.length) return whole;
    changed = true;
    if (rest.length) lines.push(`import { ${rest.join(', ')} } from "lucide-react";`);
    return lines.join('');
  });
  return changed ? out : null;
}

/**
 * Through the library's index the bundler sees one user of every icon: the
 * index. Pointing each import at the icon's own file shows which icons the
 * start draws, so the others can wait (vendorChunkName in vite.config.ts).
 */
export function iconImportsPlugin(): Plugin {
  let files: Map<string, string> | undefined;
  return {
    name: 'riftn-icon-imports',
    apply: 'build',
    enforce: 'post',
    transform(code, id) {
      if (id.includes('/node_modules/') || !code.includes('lucide-react')) return null;
      if (!files) {
        const main = createRequire(import.meta.url).resolve('lucide-react');
        files = iconFiles(readFileSync(main.replace(/dist[\\/].*$/, 'dist/esm/lucide-react.js'), 'utf8'));
        if (!files.size) this.warn('lucide-react changed: every icon loads at the start again (see icon-imports-plugin.ts)');
      }
      const direct = importIconsByFile(code, files);
      return direct ? { code: direct, map: null } : null;
    },
  };
}
