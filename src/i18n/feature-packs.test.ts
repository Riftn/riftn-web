import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { englishCoreFallbacks, fillMissingPluralForms } from './plural-fallback';
import english from './core-en.json';

// A delayed pack announcement can otherwise reach the next test's store
// through the shared i18next instance, even after resetModules().
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); localStorage.clear(); });
describe('feature language packs', () => {
  it('prepares the same missing English forms as the runtime resolver', async () => {
    const patch = englishCoreFallbacks(english);
    expect(englishCoreFallbacks({
      count_one: 'one', count_other: 'many', nested: { replies_other: 'replies' },
    })).toEqual({ nested: { replies_one: 'replies' } });
    vi.resetModules();
    vi.stubGlobal('__EN_CORE_FALLBACKS__', patch);
    const { default: i18n } = await import('./index');
    expect(fillMissingPluralForms(i18n, 'en')).toBe(0);
    expect(i18n.getResource('en', 'translation', 'postInfo.owner_one')).toBeTruthy();
  });

  it('loads an English feature only when its strings are used', async () => {
    vi.resetModules();
    localStorage.clear();
    const fetchPack = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ editor: { packProbe: 'Editor loaded' } }) });
    vi.stubGlobal('fetch', fetchPack);
    const { default: i18n } = await import('./index');
    expect(fetchPack).not.toHaveBeenCalled();
    i18n.t('editor.packProbe');
    await vi.waitFor(() => expect(i18n.getResource('en', 'translation', 'editor.packProbe')).toBe('Editor loaded'));
    expect(fetchPack).toHaveBeenCalledTimes(1);
    expect(fetchPack.mock.calls[0][0]).toMatch(/\/locale-packs\/web\/[^/]+\/en\/creator.json$/);
    expect(i18n.t('editor.packProbe')).toBe('Editor loaded');
    expect(fetchPack).toHaveBeenCalledTimes(1);
  });

  it('keeps cached selected-language packs usable offline', async () => {
    vi.resetModules();
    const manifest = (await import('./locale-manifest.json')).default;
    localStorage.setItem(`locale-pack:${manifest.version}:fr:core`, JSON.stringify({ common: { offlineProbe: 'Hors ligne' } }));
    const fetchPack = vi.fn().mockRejectedValue(new Error('offline'));
    vi.stubGlobal('fetch', fetchPack);
    const { default: i18n, loadLanguage } = await import('./index');
    expect(await loadLanguage('fr')).toBe(true);
    expect(i18n.getResource('fr', 'translation', 'common.offlineProbe')).toBe('Hors ligne');
    expect(fetchPack.mock.calls.every(([url]) => !String(url).endsWith('/core.json'))).toBe(true);
  });

  it('uses the previous build’s language pack when an update starts offline', async () => {
    vi.resetModules();
    const oldKey = 'locale-pack:previous-build:fr:core';
    localStorage.setItem(oldKey, JSON.stringify({ common: { offlineProbe: 'Hors ligne' } }));
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

    const { default: i18n, loadLanguage } = await import('./index');
    expect(await loadLanguage('fr')).toBe(true);
    expect(await loadLanguage('fr')).toBe(true);
    expect(i18n.getResource('fr', 'translation', 'common.offlineProbe')).toBe('Hors ligne');
    expect(localStorage.getItem(oldKey)).not.toBeNull();
  });

  it('starts in the saved language while the replacement core pack is still downloading', async () => {
    vi.resetModules();
    const manifest = (await import('./locale-manifest.json')).default;
    const oldKey = 'locale-pack:previous-build:tr:core';
    const currentKey = `locale-pack:${manifest.version}:tr:core`;
    localStorage.setItem('user-preferred-language', 'tr');
    localStorage.setItem(oldKey, JSON.stringify({ common: { offlineProbe: 'Çevrimdışı' } }));
    let finishDownload!: (response: Response) => void;
    const download = new Promise<Response>(resolve => { finishDownload = resolve; });
    const fetchPack = vi.fn().mockReturnValue(download);
    vi.stubGlobal('fetch', fetchPack);

    const { default: i18n } = await import('./index');
    expect(i18n.language).toBe('tr');
    expect(document.documentElement.lang).toBe('tr');
    expect(i18n.t('common.offlineProbe')).toBe('Çevrimdışı');
    expect(fetchPack).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(oldKey)).not.toBeNull();

    finishDownload(new Response(JSON.stringify({ common: { offlineProbe: 'Güncel' } })));
    await vi.waitFor(() => expect(i18n.t('common.offlineProbe')).toBe('Güncel'));
    expect(localStorage.getItem(currentKey)).not.toBeNull();
    expect(localStorage.getItem(oldKey)).toBeNull();
    expect(localStorage.getItem('user-preferred-language')).toBe('tr');
  });
});

describe('announcing language packs', () => {
  it('tells the page once when several packs land together', async () => {
    vi.resetModules();
    localStorage.clear();
    const packs: Record<string, unknown> = {
      creator: { editor: { packProbe: 'Editor loaded' } },
      commerce: { careers: { packProbe: 'Shop loaded' } },
    };
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const group = String(url).split('/').pop()!.replace('.json', '');
      return { ok: true, json: async () => packs[group] ?? {} };
    }));
    const { default: i18n } = await import('./index');
    // The default waitFor interval and the announcement timer are both
    // 50ms. Resolve the mocked downloads before advancing that timer.
    const announced = vi.fn();
    i18n.store.on('added', announced);

    i18n.t('editor.packProbe');
    i18n.t('careers.packProbe');
    await vi.advanceTimersByTimeAsync(0);
    expect(i18n.getResource('en', 'translation', 'careers.packProbe')).toBe('Shop loaded');
    // In the store, and readable, before anything is announced.
    expect(i18n.t('editor.packProbe')).toBe('Editor loaded');
    expect(announced).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(50);
    expect(announced).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(150);
    expect(announced).toHaveBeenCalledTimes(1);
    expect(announced.mock.calls[0].slice(0, 2)).toEqual(['en', 'translation']);
  });
});
