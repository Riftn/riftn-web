import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { registerServiceWorker } from './register-sw';

const register = vi.fn(async () => ({}));
let state: DocumentReadyState = 'loading';

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv('PROD', true);
  register.mockClear();
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { register } });
  vi.spyOn(document, 'readyState', 'get').mockImplementation(() => state);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

it('brings the worker in once the page has loaded', () => {
  state = 'interactive';
  registerServiceWorker();
  vi.advanceTimersByTime(10_000);
  expect(register).not.toHaveBeenCalled();
  window.dispatchEvent(new Event('load'));
  vi.advanceTimersByTime(10_000);
  expect(register).toHaveBeenCalledExactlyOnceWith('/sw.js');
});

it('brings it in as well when the page had loaded before the app was there', () => {
  state = 'complete';
  registerServiceWorker();
  vi.advanceTimersByTime(10_000);
  expect(register).toHaveBeenCalledOnce();
});

it('stays away while developing', () => {
  vi.stubEnv('PROD', false);
  state = 'complete';
  registerServiceWorker();
  vi.advanceTimersByTime(10_000);
  expect(register).not.toHaveBeenCalled();
});
