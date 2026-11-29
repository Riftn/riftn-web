import { beforeEach, describe, expect, it } from 'vitest';
import {
  addReadLanguage,
  getReadLanguages,
  isReadLanguage,
  MAX_READ_LANGUAGES,
  removeReadLanguage,
  resetReadLanguagesForTest,
} from '@/lib/read-languages';
import { guessTextLanguage } from '@/components/app/TranslatableText';
import { backgroundRoom, clampBackground } from '@/components/app/chat/ChatBackground';

describe('Languages I read', () => {
  beforeEach(() => {
    localStorage.clear();
    resetReadLanguagesForTest();
  });

  it('keeps up to five languages, by their base code', () => {
    expect(addReadLanguage('el-GR')).toBe(true);
    expect(isReadLanguage('el')).toBe(true);
    expect(addReadLanguage('el')).toBe(false);
    for (const l of ['es', 'fr', 'de', 'it']) addReadLanguage(l);
    expect(getReadLanguages()).toHaveLength(MAX_READ_LANGUAGES);
    expect(addReadLanguage('pt')).toBe(false);
    removeReadLanguage('fr');
    expect(isReadLanguage('fr')).toBe(false);
    expect(addReadLanguage('pt')).toBe(true);
  });

  it('never treats an unknown language as read', () => {
    addReadLanguage('el');
    expect(isReadLanguage('und')).toBe(false);
    expect(isReadLanguage(null)).toBe(false);
  });

  it('survives a reload', () => {
    addReadLanguage('tr');
    resetReadLanguagesForTest();
    expect(isReadLanguage('tr')).toBe(true);
  });

  it('guesses a line\'s language on the device', () => {
    expect(guessTextLanguage('Καλημέρα σε όλους')).toBe('el');
    expect(guessTextLanguage('hola a todos los amigos')).toBe('es');
    expect(guessTextLanguage('gm')).toBeNull();
  });
});

describe('chat background', () => {
  it('keeps the photo covering the chat', () => {
    expect(backgroundRoom(1)).toBe(0);
    expect(backgroundRoom(2)).toBe(25);
    expect(clampBackground({ url: 'u', scale: 2, x: 90, y: -90 })).toEqual({ url: 'u', scale: 2, x: 25, y: -25 });
    expect(clampBackground({ url: 'u', scale: 0.5, x: 10, y: 0 })).toEqual({ url: 'u', scale: 1, x: 0, y: 0 });
    expect(clampBackground({ url: 'u', scale: 9, x: 0, y: 0 }).scale).toBe(4);
  });
});
