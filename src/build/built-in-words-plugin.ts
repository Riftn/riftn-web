import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

type Words = Record<string, string | string[]>;

const PLURAL = /_(?:zero|one|two|few|many|other)$/;
/** A prefix that fits more words than this is left to its pack. */
const MOST_BY_PREFIX = 60;

function flatten(node: Record<string, unknown>, prefix = '', out: Words = {}): Words {
  for (const [key, value] of Object.entries(node)) {
    const name = prefix + key;
    if (typeof value === 'string') out[name] = value;
    else if (Array.isArray(value)) { if (value.every(item => typeof item === 'string')) out[name] = value; }
    else if (value && typeof value === 'object') flatten(value as Record<string, unknown>, name + '.', out);
  }
  return out;
}

/** English words outside the core pack, looked up by the keys a source file names. */
export function wordFinder(english: Record<string, unknown>, groups: Record<string, string>) {
  const words = flatten(Object.fromEntries(Object.entries(english).filter(([key]) => groups[key] !== 'core')));
  const forms = new Map<string, string[]>();
  for (const key of Object.keys(words)) {
    const base = key.replace(PLURAL, '');
    forms.set(base, [...(forms.get(base) || []), key]);
    if (base !== key) forms.set(key, [...(forms.get(key) || []), key]);
  }
  const names = [...forms.keys()];

  return (code: string): Words => {
    const found: Words = {};
    const add = (key: string) => forms.get(key)?.forEach(form => { found[form] = words[form]; });
    for (const match of code.matchAll(/(['"`])([A-Za-z][\w-]*(?:\.[\w-]+)+)\1/g)) {
      if (!forms.has(match[2])) continue;
      // Copy that carries its own English never needs the word.
      const after = code.slice(match.index + match[0].length, match.index + match[0].length + 400);
      // In a list of keys the next one is no English.
      const inList = forms.has(/^\s*,\s*(['"`])([\w.-]+)\1/.exec(after)?.[2] ?? '');
      if (!inList && /^\s*,\s*(?:['"`]|\{[^{}]*\bdefaultValue\b)|^\s+fallback=/.test(after)) continue;
      add(match[2]);
    }
    // `explore.${tab}` and 'explore.' + tab: every word that starts, and ends, like that.
    for (const match of code.matchAll(/`([A-Za-z][\w-]*(?:\.[\w-]+)*\.)\$\{[^{}`]*\}([\w.-]*)`|(['"])([A-Za-z][\w-]*(?:\.[\w-]+)*\.)\3\s*\+/g)) {
      const [start, end] = [match[1] || match[4], match[2] || ''];
      const fits = names.filter(name => name.startsWith(start) && name.endsWith(end));
      if (fits.length <= MOST_BY_PREFIX) fits.forEach(add);
    }
    return found;
  };
}

/**
 * Gives every source file the English words it names, so a screen in English
 * has them the moment its code is there.
 *
 * Without this one unnamed word on a photo fetched the whole "features" pack
 * (836 KB), showed blank until it came, and then redrew every part of the page
 * that shows text. Keys put together at run time still load their pack.
 */
export function builtInWordsPlugin(root: string): Plugin {
  let find: ReturnType<typeof wordFinder>;
  return {
    name: 'built-in-words',
    apply: 'build',
    enforce: 'pre',
    buildStart() {
      const read = (file: string) => JSON.parse(readFileSync(path.join(root, 'src/i18n', file), 'utf8'));
      find = wordFinder(read('locales/en.json'), read('locale-manifest.json').groups);
    },
    transform(code, id) {
      const file = id.split('?')[0];
      if (id.includes('?raw') || !/\.tsx?$/.test(file) || !file.startsWith(path.join(root, 'src/')) || file.startsWith(path.join(root, 'src/i18n/'))) return null;
      const words = find(code);
      if (!Object.keys(words).length) return null;
      // At the end of the file, so no line moves.
      return { code: `${code}\nimport { builtInWords as __words } from '@/i18n/built-in-words';__words(${JSON.stringify(words)});\n`, map: null };
    },
  };
}
