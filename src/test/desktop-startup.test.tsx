import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { RadioPlayerProvider, useRadioPlayer } from '@/hooks/use-radio-player';
import type { RadioStation } from '@/lib/api/radio-browser';
import { captureAffiliateRefFromUrl } from '@/lib/affiliateRef';
import { prepareHomeStyles, prepareThemeGatedStyles, syncThemeGatedStyles } from '@/lib/theme-gated-styles';

vi.mock('@/lib/api/radio-browser', () => ({ registerStationClick: vi.fn() }));
vi.mock('@/lib/api/dehub/core', () => ({ apiCall: vi.fn(), getAuthToken: () => null }));
vi.mock('@/lib/media-session', () => ({
  claimMediaSession: vi.fn(), releaseMediaSession: vi.fn(), setMediaSessionPlaying: vi.fn(),
}));
vi.mock('@/lib/connection-source', () => ({ readLastSession: () => null }));
vi.mock('@/i18n/copy', () => ({ translateCopy: (key: string) => key }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('primes only the inactive Home sheets and retains their gates for theme changes', async () => {
  class Media {
    media = { mediaText: '(min-width:0)' };
    cssRules = [{ selectorText: 'html[data-theme="war"] .panel' }];
  }
  vi.stubGlobal('CSSMediaRule', Media);
  const active = new Media();
  const pending = new Media();
  const sheet = { cssRules: [pending] };
  const matches = vi.spyOn(document.documentElement, 'matches').mockReturnValue(false);
  await prepareHomeStyles([
    { media: 'all', sheet: { cssRules: [active] } },
    { media: 'not all', sheet },
    { media: 'not all', sheet: null },
  ] as unknown as HTMLLinkElement[]);
  expect(active.media.mediaText).toBe('(min-width:0)');
  expect(pending.media.mediaText).toBe('not all');
  vi.spyOn(document, 'styleSheets', 'get').mockReturnValue([sheet] as unknown as StyleSheetList);
  matches.mockReturnValue(true);
  syncThemeGatedStyles();
  expect(pending.media.mediaText).toBe('(min-width:0)');
});

it('allows input between startup media changes and reconciles a later theme switch', async () => {
  class Media {
    media = { mediaText: '(min-width:0)' };
    cssRules = [{ selectorText: 'html[data-theme="war"] .panel' }];
  }
  const cssRules = Array.from({ length: 66 }, () => new Media());
  vi.stubGlobal('CSSMediaRule', Media);
  vi.spyOn(document, 'styleSheets', 'get').mockReturnValue([{ cssRules }] as unknown as StyleSheetList);
  const matches = vi.spyOn(document.documentElement, 'matches').mockReturnValue(false);
  vi.useFakeTimers({ toFake: ['setTimeout'] });
  let time = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => time += 10);
  const work = prepareThemeGatedStyles(true);
  expect(cssRules[0].media.mediaText).toBe('not all');
  expect(cssRules[65].media.mediaText).toBe('(min-width:0)');
  await vi.runAllTimersAsync();
  await work;
  expect(cssRules[65].media.mediaText).toBe('not all');
  matches.mockReturnValue(true);
  syncThemeGatedStyles();
  expect(cssRules.every(rule => rule.media.mediaText === '(min-width:0)')).toBe(true);
});

it('yields during a large theme scan and applies the latest theme in one pass', async () => {
  class Media {
    media = { mediaText: '(min-width:0)' };
    cssRules = [{ selectorText: 'html[data-theme="war"] .panel' }];
  }
  const first = new Media();
  const last = new Media();
  const sheet = { cssRules: [first, ...Array(256).fill({}), last] };
  vi.stubGlobal('CSSMediaRule', Media);
  vi.spyOn(document, 'styleSheets', 'get').mockReturnValue([sheet] as unknown as StyleSheetList);
  const matches = vi.spyOn(document.documentElement, 'matches').mockReturnValue(true);
  vi.useFakeTimers({ toFake: ['setTimeout'] });
  let time = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => time += 10);
  const scan = prepareThemeGatedStyles();
  expect(vi.getTimerCount()).toBeGreaterThan(0);
  expect(matches).not.toHaveBeenCalled();
  matches.mockReturnValue(false);
  await vi.runAllTimersAsync();
  await scan;
  syncThemeGatedStyles();
  expect(first.media.mediaText).toBe('not all');
  expect(last.media.mediaText).toBe('not all');
  matches.mockReturnValue(true);
  syncThemeGatedStyles();
  expect(last.media.mediaText).toBe('(min-width:0)');
});

it('avoids guest cookie reads but still reconciles wallet sessions and referral parameters', () => {
  const read = vi.spyOn(document, 'cookie', 'get').mockReturnValue('dehub_aff_ref=OLD%3A123');
  captureAffiliateRefFromUrl(null, '?tab=live');
  expect(read).not.toHaveBeenCalled();
  captureAffiliateRefFromUrl('0x123', '');
  expect(read).toHaveBeenCalledOnce();
  for (const key of ['ref', 'aff', 'live_ref']) {
    read.mockClear();
    captureAffiliateRefFromUrl(null, '?' + key + '=NEW');
    expect(read).toHaveBeenCalledOnce();
  }
});

it('creates audio on first play, reuses it and releases it on unmount', () => {
  const audio = Object.assign(new EventTarget(), {
    play: vi.fn(() => new Promise<void>(() => {})), load: vi.fn(), pause: vi.fn(),
    src: '', volume: 0, crossOrigin: '',
  });
  const create = vi.fn();
  vi.stubGlobal('Audio', class {
    constructor() { create(); return audio; }
  });
  const { result, unmount } = renderHook(() => useRadioPlayer(), { wrapper: RadioPlayerProvider });
  act(() => result.current.setVolume(0.35));
  expect(create).not.toHaveBeenCalled();
  const station = { url: 'https://example.org/radio', name: 'Radio' } as RadioStation;
  act(() => result.current.play(station));
  expect(audio.volume).toBe(0.35);
  expect(audio.crossOrigin).toBe('anonymous');
  act(() => result.current.play({ ...station, url: 'https://example.org/music' }));
  expect(create).toHaveBeenCalledOnce();
  expect(audio.play).toHaveBeenCalledTimes(2);
  expect(audio.src).toBe('https://example.org/music');
  unmount();
  expect(audio.src).toBe('');
  expect(audio.pause).toHaveBeenCalled();
});
