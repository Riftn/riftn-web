import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { shareTranslationObject } from '@/build/shared-translation-plugin';

const installed = readFileSync('node_modules/react-i18next/dist/es/useTranslation.js', 'utf8');

describe('the i18n object parts share', () => {
  it('still fits the installed react-i18next', () => {
    expect(shareTranslationObject(installed)).not.toBeNull();
    expect(shareTranslationObject('export const useTranslation = 1;')).toBeNull();
  });

  it('is copied once until something in it changes', () => {
    const code = shareTranslationObject(installed)!;
    const from = code.indexOf('const createI18nWrapper');
    const end = 'return (lastWrapper = wrapper);\n  };';
    const wrap = new Function(`${code.slice(0, code.indexOf('import '))}${code.slice(from, code.indexOf(end) + end.length)} return createI18nWrapper;`)();
    const i18n: Record<string, unknown> = { language: 'en', languages: ['en'] };
    const first = wrap(i18n);
    expect(first).toMatchObject({ language: 'en', __original: i18n });
    expect(wrap(i18n)).toBe(first);
    i18n.languages = ['en', 'tr'];
    const second = wrap(i18n);
    expect(second).not.toBe(first);
    expect(second.languages).toEqual(['en', 'tr']);
    i18n.language = 'tr';
    expect(wrap(i18n).language).toBe('tr');
    expect(wrap({ language: 'tr', languages: ['en', 'tr'] })).not.toBe(second);
  });
});
