import { createInstance } from 'i18next';
import { expect, it } from 'vitest';
import en from '@/i18n/locales/en.json';
import ku from '@/i18n/locales/ku.json';
import { packName } from './name';

const RIFTN = '0x06da979225262715ed57449d0573329a1e685140';

it('names our own packs in the reader’s language and leaves everyone else’s alone', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'ku', fallbackLng: 'en', resources: { en: { translation: en }, ku: { translation: ku } } });
  expect(packName(i18n.t, { name: 'Deep Sea Crew', slug: 'deep-sea-crew', owner: RIFTN })).toBe('Tîma Binê Deryayê');
  expect(packName(i18n.t, { name: 'Brand New', slug: 'brand-new', owner: RIFTN })).toBe('Brand New');
  expect(packName(i18n.t, { name: 'Game Day', slug: 'game-day', owner: '0x1' })).toBe('Game Day');
});
