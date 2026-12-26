import { afterEach, beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => { vi.resetModules(); localStorage.clear(); localStorage.setItem('user-preferred-language', 'en'); });
afterEach(() => vi.unstubAllGlobals());

it('renders inline English and interpolation without downloading optional dictionaries', async () => {
  const fetchPack = vi.fn();
  vi.stubGlobal('fetch', fetchPack);
  const { default: i18n } = await import('./index');
  expect(i18n.t('copy.performanceProbe', { defaultValue: 'Hello {{name}}', name: 'Sam' })).toBe('Hello Sam');
  expect(i18n.t('editor.rail.agent', 'Agent')).toBe('Agent');
  expect(i18n.t('creator.editor', 'Editor')).toBe('Editor');
  expect(i18n.t('commandCentre.creator', 'Creator')).toBe('Creator');
  expect(i18n.t('stats.feedback.title', 'Feedback')).toBe('Feedback');
  for (const [key, label] of [
    ['stages.fullscreen', 'Fullscreen'], ['stages.exitFullscreen', 'Exit fullscreen'],
    ['stages.title', 'Stages'], ['commandCentre.viewAll', 'View all'],
    ['dub.audio', 'Audio'], ['dub.original', 'Original audio'], ['dub.dubbed', 'Dubbed audio'],
    ['emojiPicker.tabEmoji', 'Emoji'], ['creatorPacks.tabStickers', 'Stickers'], ['emojiPicker.tabGif', 'GIF'],
  ]) expect(i18n.t(key, label)).toBe(label);
  for (const count of [0, 1, 28]) {
    expect(i18n.t('publicChat.online', { count, defaultValue: '{{count}} online' })).toBe(`${count} online`);
  }
  await Promise.resolve();
  expect(fetchPack).not.toHaveBeenCalled();
});

it('still loads translated copy for an explicit language without duplicating the English fallback', async () => {
  const fetchPack = vi.fn(async (_url: string) => ({ ok: true, json: async () => ({ copy: { performanceProbe: 'Hallo {{name}}' } }) }));
  vi.stubGlobal('fetch', fetchPack);
  const { default: i18n } = await import('./index');
  i18n.t('copy.performanceProbe', { lng: 'de', defaultValue: 'Hello {{name}}', name: 'Sam' });
  await vi.waitFor(() => expect(i18n.getResource('de', 'translation', 'copy.performanceProbe')).toBe('Hallo {{name}}'));
  expect(fetchPack).toHaveBeenCalledTimes(1);
  expect(fetchPack.mock.calls[0][0]).toContain('/de/features.json');
  expect(i18n.t('copy.performanceProbe', { lng: 'de', defaultValue: 'Hello {{name}}', name: 'Sam' })).toBe('Hallo Sam');
});

it('keeps a label blank while its English pack loads, then shows the copy', async () => {
  let land!: (value: unknown) => void;
  vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve) => { land = resolve; })));
  const { default: i18n } = await import('./index');
  expect(i18n.t('copy.performanceProbe')).toBe('');
  await vi.waitFor(() => expect(land).toBeTypeOf('function'));
  expect(i18n.t('copy.performanceProbe')).toBe('');
  land({ ok: true, json: async () => ({ copy: { performanceProbe: 'Hello' } }) });
  await vi.waitFor(() => expect(i18n.t('copy.performanceProbe')).toBe('Hello'));
});

it('falls back to words from the key, and tells the page, when the pack cannot be fetched', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false })));
  const { default: i18n } = await import('./index');
  const added = vi.fn();
  i18n.store.on('added', added);
  expect(i18n.t('copy.performanceProbe')).toBe('');
  await vi.waitFor(() => expect(added).toHaveBeenCalled());
  expect(i18n.t('copy.performanceProbe')).toBe('Performance Probe');
});
