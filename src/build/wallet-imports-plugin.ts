import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { Plugin } from 'vite';

type Read = (file: string) => string;
type Part = { file: string; name: string };

const names = (list: string) => list.replace(/\/\/.*|\/\*[^]*?\*\//g, '').split(',').map(part => part.trim()).filter(Boolean).map((part) => {
  const [name, as = name] = part.split(/\s+as\s+/);
  return { name, as };
});

/** Finds the file that holds a name which one of the library's indexes (`index.js`, `ethers.js`) passes on. */
export function partFinder(read: Read) {
  const indexes = new Map<string, Map<string, Part>>();
  const passedOn = (index: string) => {
    const known = indexes.get(index);
    if (known) return known;
    const code = read(index);
    const at = (file: string) => path.posix.join(path.posix.dirname(index), file);
    const taken = new Map<string, Part>();
    const given = new Map<string, Part>();
    indexes.set(index, given);
    for (const [, list, file] of code.matchAll(/^import\s*\{([^}]*)\}\s*from\s*"(\.[^"]+)"/gm)) {
      for (const { name, as } of names(list)) taken.set(as, { file: at(file), name });
    }
    for (const [, list, file] of code.matchAll(/^export\s*\{([^}]*)\}(?:\s*from\s*"(\.[^"]+)")?/gm)) {
      for (const { name, as } of names(list)) {
        const part = file ? { file: at(file), name } : taken.get(name);
        if (part) given.set(as, part);
      }
    }
    return given;
  };
  return function find(index: string, name: string): Part | null {
    const part = passedOn(index).get(name);
    if (!part) return null;
    return path.posix.basename(part.file) === 'index.js' ? find(part.file, part.name) : part;
  };
}

/** `import { Interface } from "ethers"` becomes an import of the file that holds Interface. Other names stay as they are. */
export function importPartsByFile(code: string, isIndex: (from: string) => boolean, find: (from: string, name: string) => { from: string; name: string } | null): string | null {
  let changed = false;
  const out = code.replace(/import\s*\{([^}]*)\}\s*from\s*(['"])([^'"]+)\2;?/g, (whole, list: string, _quote, from: string) => {
    if (!isIndex(from)) return whole;
    const rest: string[] = [];
    const lines: string[] = [];
    for (const { name, as } of names(list)) {
      const part = find(from, name);
      if (part) lines.push(`import { ${part.name === as ? as : `${part.name} as ${as}`} } from ${JSON.stringify(part.from)};`);
      else rest.push(name === as ? name : `${name} as ${as}`);
    }
    if (!lines.length) return whole;
    changed = true;
    if (rest.length) lines.push(`import { ${rest.join(', ')} } from ${JSON.stringify(from)};`);
    return lines.join('');
  });
  return changed ? out : null;
}

const LIBRARY = /\/node_modules\/ethers\/lib\.esm\//;

/**
 * Through the library's indexes the bundler sees one user of every part, so
 * a page that only writes an amount took the providers, the key maker and
 * its word list along (136 KB). Pointing each import at the part's own file
 * lets walletPartGroups split them.
 */
export function walletImportsPlugin(): Plugin {
  let root = '';
  let browser: Record<string, string> = {};
  let find: ReturnType<typeof partFinder>;
  const start = () => {
    root = `${createRequire(import.meta.url).resolve('ethers').replace(/\\/g, '/').replace(/\/lib\.commonjs\/.*$/, '')}/`;
    browser = (JSON.parse(readFileSync(`${root}package.json`, 'utf8')) as { browser?: Record<string, string> }).browser ?? {};
    find = partFinder(file => readFileSync(root + file, 'utf8'));
  };
  return {
    name: 'riftn-wallet-imports',
    apply: 'build',
    enforce: 'post',
    transform(code, id) {
      const inside = LIBRARY.test(id);
      if (!inside && !/from\s*['"]ethers['"]/.test(code)) return null;
      if (!root) start();
      const file = id.replace(/\\/g, '/').split('?')[0].slice(root.length);
      const direct = inside
        ? importPartsByFile(code, from => from.startsWith('.') && from.endsWith('/index.js'), (from, name) => {
          const part = find(path.posix.join(path.posix.dirname(file), from), name);
          if (!part) return null;
          const near = path.posix.relative(path.posix.dirname(file), part.file);
          return { from: near.startsWith('.') ? near : `./${near}`, name: part.name };
        })
        : importPartsByFile(code, from => from === 'ethers', (_from, name) => {
          const part = find('lib.esm/ethers.js', name);
          return part && { from: root + (browser[`./${part.file}`] ?? `./${part.file}`).slice(2), name: part.name };
        });
      return direct ? { code: direct, map: null } : null;
    },
  };
}

/**
 * The library in seven files, taken in this order: a group also takes what
 * its parts import and no earlier group has. Signing stands before typed data
 * because typed data only imports it to check a signature, which nobody asks
 * of it, and would hold the 16 KB curve otherwise.
 */
export const walletPartGroups = [
  { name: 'wallet-amounts', test: /\/ethers\/lib\.esm\/(?:utils\/(?:units|fixednumber|maths|data|errors|properties)|constants\/\w+|_version)\.js/ },
  { name: 'wallet-calls', test: /\/ethers\/lib\.esm\/(?:abi\/|address\/|hash\/id|crypto\/keccak)/ },
  { name: 'wallet-hashes', test: /\/ethers\/lib\.esm\/(?:hash\/solidity|crypto\/(?:crypto|random|sha2|hmac))/ },
  { name: 'wallet-signing', test: /\/ethers\/lib\.esm\/(?:crypto\/sign|transaction\/address)/ },
  { name: 'wallet-typed-data', test: /\/ethers\/lib\.esm\/hash\/typed-data/ },
  { name: 'wallet-network', test: /\/ethers\/lib\.esm\/(?:hash|crypto|transaction|contract|providers|utils)\// },
  { name: 'wallet-keys', test: /\/ethers\/lib\.esm\// },
];
