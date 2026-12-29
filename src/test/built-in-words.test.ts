import { beforeEach, expect, it, vi } from 'vitest';
import { wordFinder } from '@/build/built-in-words-plugin';

const find = wordFinder({
  nav: { home: 'Home' },
  photo: { label: 'Photo', of: '{{current}} of {{total}}', plain: 'Plain' },
  likes: { count_one: '{{count}} like', count_other: '{{count}} likes' },
  tabs: { all: 'All', people: 'People', peopleHint: 'Find people' },
}, { nav: 'core', photo: 'features', likes: 'features', tabs: 'features' });

it('gives a file the English it names, unless it brings its own or the core pack has it', () => {
  expect(find(`t('photo.label'); t("photo.of", { current: 1 }); t('nav.home'); t('photo.missing')`))
    .toEqual({ 'photo.label': 'Photo', 'photo.of': '{{current}} of {{total}}' });
  expect(find(`t('photo.plain', 'Plain'); t('photo.label', { size: 1, defaultValue: 'Photo' }); <Words name="photo.of" fallback={"of"} />`)).toEqual({});
  // A list of keys: the next one is not the words of the one before.
  expect(find(`const rows = ['photo.label', 'photo.plain']`)).toEqual({ 'photo.label': 'Photo', 'photo.plain': 'Plain' });
  expect(find(`t('likes.count', { count })`)).toEqual({ 'likes.count_one': '{{count}} like', 'likes.count_other': '{{count}} likes' });
});

it('finds the words of a key put together at run time', () => {
  const all = { 'tabs.all': 'All', 'tabs.people': 'People', 'tabs.peopleHint': 'Find people' };
  expect(find('t(`tabs.${id}`)')).toEqual(all);
  expect(find(`t('tabs.' + id)`)).toEqual(all);
  expect(find('t(`tabs.${id}Hint`)')).toEqual({ 'tabs.peopleHint': 'Find people' });
});

beforeEach(() => { vi.resetModules(); localStorage.clear(); localStorage.setItem('user-preferred-language', 'en'); });

it('shows them without fetching a pack, whether they came before or after the translator', async () => {
  const fetchPack = vi.fn(async (_url: string) => ({ ok: true, json: async () => ({ chatSearch: { photo: 'Foto' } }) }));
  vi.stubGlobal('fetch', fetchPack);
  const { builtInWords } = await import('@/i18n/built-in-words');
  builtInWords({ 'chatSearch.photo': 'Photo' });
  const { default: i18n } = await import('@/i18n');
  builtInWords({ 'postMoney.sales_one': '{{count}} sale', 'postMoney.sales_other': '{{count}} sales' });
  expect(i18n.t('chatSearch.photo')).toBe('Photo');
  expect(i18n.t('postMoney.sales', { count: 2 })).toBe('2 sales');
  await Promise.resolve();
  expect(fetchPack).not.toHaveBeenCalled();

  // Another language still gets its own pack, and no longer the English one too.
  i18n.t('chatSearch.photo', { lng: 'de' });
  await vi.waitFor(() => expect(i18n.t('chatSearch.photo', { lng: 'de' })).toBe('Foto'));
  expect(fetchPack.mock.calls.map(([url]) => url.split('/').slice(-2).join('/'))).toEqual(['de/features.json']);
  vi.unstubAllGlobals();
});
