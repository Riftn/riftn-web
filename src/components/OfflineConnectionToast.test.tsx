import { act, cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { SUPPORTED_LANGUAGES } from '@/i18n';
import titles from '@/i18n/offline-connection-titles.json';
import { resolveLanguage } from '@/lib/user-language-store';
import { OfflineConnectionToast } from './OfflineConnectionToast';

vi.mock('@/lib/user-language-store', () => ({ resolveLanguage: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.useRealTimers();
});

const pill = () => document.querySelector('[data-offline-pill]') as HTMLElement;
const shown = () => pill().getAttribute('aria-hidden') === 'false';

it('bundles a title for every language in the selector', () => {
  expect(Object.keys(titles).sort()).toEqual(SUPPORTED_LANGUAGES.map(({ code }) => code).sort());
  expect(Object.values(titles).every(title => title.trim().length > 0)).toBe(true);
});

it.each([
  ['tr', 'İnternet Bağlantısı Yok', 'ltr'],
  ['ar', 'لا يوجد اتصال بالإنترنت', 'rtl'],
])('shows the slim pill in the saved %s language and direction when the page starts offline', (code, title, direction) => {
  vi.mocked(resolveLanguage).mockReturnValue(code);
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  render(<MemoryRouter><OfflineConnectionToast /></MemoryRouter>);
  expect(shown()).toBe(true);
  expect(pill().textContent).toBe(title);
  expect(pill().getAttribute('lang')).toBe(code);
  expect(pill().getAttribute('dir')).toBe(direction);
  // Never a full screen: nothing under it stops taking taps.
  expect(pill().className).toContain('pointer-events-none');
});

it('skips a brief disconnect and hides the pill on reconnection', () => {
  vi.useFakeTimers();
  vi.mocked(resolveLanguage).mockReturnValue('en');
  const link = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
  render(<MemoryRouter><OfflineConnectionToast /></MemoryRouter>);
  expect(shown()).toBe(false);

  link.mockReturnValue(false);
  act(() => { window.dispatchEvent(new Event('offline')); });
  act(() => vi.advanceTimersByTime(2000));
  link.mockReturnValue(true);
  act(() => { window.dispatchEvent(new Event('online')); });
  act(() => vi.advanceTimersByTime(5000));
  expect(shown()).toBe(false);

  link.mockReturnValue(false);
  act(() => { window.dispatchEvent(new Event('offline')); });
  act(() => vi.advanceTimersByTime(4000));
  expect(shown()).toBe(true);
  link.mockReturnValue(true);
  act(() => { window.dispatchEvent(new Event('online')); });
  expect(shown()).toBe(false);
});

it('leaves the header it lies on after a few seconds', () => {
  vi.useFakeTimers();
  vi.mocked(resolveLanguage).mockReturnValue('en');
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  render(<MemoryRouter><OfflineConnectionToast /></MemoryRouter>);
  expect(shown()).toBe(true);
  act(() => vi.advanceTimersByTime(5000));
  expect(shown()).toBe(false);
});
