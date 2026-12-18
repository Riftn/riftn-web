import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { RadioPlayerProvider, useRadioPlayer } from '@/hooks/use-radio-player';
import type { RadioStation } from '@/lib/api/radio-browser';
import { captureAffiliateRefFromUrl } from '@/lib/affiliateRef';

vi.mock('@/lib/api/radio-browser', () => ({ registerStationClick: vi.fn() }));
vi.mock('@/lib/api/dehub/core', () => ({ apiCall: vi.fn(), getAuthToken: () => null }));
vi.mock('@/lib/media-session', () => ({
  claimMediaSession: vi.fn(), releaseMediaSession: vi.fn(), setMediaSessionPlaying: vi.fn(),
}));
vi.mock('@/lib/connection-source', () => ({ readLastSession: () => null }));
vi.mock('@/i18n/copy', () => ({ translateCopy: (key: string) => key }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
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
