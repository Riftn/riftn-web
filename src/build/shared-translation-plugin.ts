import type { Plugin } from 'vite';

const FILE = /react-i18next\/dist\/es\/useTranslation\.js/;
const START = 'const createI18nWrapper = original => {';
const END = 'return wrapper;\n  };';

/**
 * react-i18next copies the whole i18n object for every part that shows words,
 * several hundred times while Home opens, and all of those copies are equal.
 * This keeps the last copy and hands it out again until something in it changed.
 */
export function shareTranslationObject(code: string): string | null {
  const from = code.indexOf(START);
  const to = code.indexOf(END, from);
  if (from < 0 || to < 0) return null;
  return 'let lastWrapper;\n'
    + 'const stillEqual = original => lastWrapper.__original === original'
    + " && Object.keys(original).every(key => key === '__original' || lastWrapper[key] === original[key]);\n"
    + code.slice(0, from) + START
    + '\n    if (lastWrapper && stillEqual(original)) return lastWrapper;'
    + code.slice(from + START.length, to)
    + 'return (lastWrapper = wrapper);\n  };'
    + code.slice(to + END.length);
}

export function sharedTranslationPlugin(): Plugin {
  return {
    name: 'riftn-shared-translation',
    apply: 'build',
    transform(code, id) {
      if (!FILE.test(id.replace(/\\/g, '/'))) return null;
      const shared = shareTranslationObject(code);
      if (!shared) this.warn('react-i18next changed: every part copies the i18n object again (see shared-translation-plugin.ts)');
      return shared ? { code: shared, map: null } : null;
    },
  };
}
