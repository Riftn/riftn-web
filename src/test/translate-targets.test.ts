import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/i18n', () => ({
  SUPPORTED_LANGUAGES: [
    { code: 'en', name: 'English', nativeName: 'English' },
    { code: 'es', name: 'Spanish', nativeName: 'Español' },
    { code: 'tr', name: 'Turkish', nativeName: 'Türkçe' },
    { code: 'zh_tw', name: 'Chinese (Traditional)', nativeName: '繁體中文' },
    { code: 'ja', name: 'Japanese', nativeName: '日本語' },
  ],
}));

import { pushRecentTarget, searchTargets, suggestedTargets, targetLanguages } from '@/lib/translate-targets';

beforeEach(() => localStorage.clear());

describe('Translate to… languages', () => {
  it('names languages in the reader language and finds them by any name', () => {
    const list = targetLanguages('en');
    expect(list.find((l) => l.code === 'tr')).toMatchObject({ name: 'Turkish', nativeName: 'Türkçe', mark: 'TR' });
    expect(searchTargets(list, 'turk')[0].code).toBe('tr');
    expect(searchTargets(list, 'turkce')[0].code).toBe('tr');
    expect(searchTargets(list, 'espa')[0].code).toBe('es');
    expect(searchTargets(list, 'zzz')).toHaveLength(0);
  });

  it('suggests your language, then your recent picks, then the rest', () => {
    pushRecentTarget('ja');
    pushRecentTarget('nope');
    expect(suggestedTargets('tr', ['es']).slice(0, 3)).toEqual(['tr', 'ja', 'es']);
    expect(suggestedTargets('zh_tw')[0]).toBe('zh_tw');
  });
});
