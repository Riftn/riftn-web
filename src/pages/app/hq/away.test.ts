import { afterEach, expect, it, vi } from 'vitest';
import { away } from './away';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it('keeps going on another browser tab, and rests when the app is put away', () => {
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  expect(away()).toBe(false);
  vi.stubGlobal('ReactNativeWebView', {});
  expect(away()).toBe(true);
  hidden.mockReturnValue(false);
  expect(away()).toBe(false);
});
