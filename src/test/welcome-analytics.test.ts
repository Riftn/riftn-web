import { afterEach, expect, it, vi } from 'vitest';
import { captureWelcome, newWelcomeVisit } from '../lib/welcome-analytics';

const sdk = vi.hoisted(() => ({ init: vi.fn(), capture: vi.fn() }));
vi.mock('posthog-js', () => ({ default: sdk }));

afterEach(() => {
  delete document.documentElement.dataset.phoneWelcome;
  delete document.documentElement.dataset.feedLoading;
  localStorage.removeItem('__ph_opt_in_out_demo');
  localStorage.removeItem('ph_demo_posthog');
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it('hands the visit to the full client exactly once on a product event', async () => {
  vi.stubEnv('VITE_POSTHOG_KEY', 'demo');
  vi.stubGlobal('requestIdleCallback', (callback: () => void) => callback());
  document.documentElement.dataset.phoneWelcome = 'on';
  const send = vi.fn().mockResolvedValue({});
  vi.stubGlobal('fetch', send);
  const { initAnalytics, trackEvent } = await import('../lib/analytics-client');
  initAnalytics();
  initAnalytics();
  expect(send).toHaveBeenCalledTimes(1);
  expect(sdk.init).not.toHaveBeenCalled();
  const { distinct_id } = JSON.parse(send.mock.calls[0][1].body).properties;
  trackEvent('share');
  await vi.waitFor(() => expect(sdk.capture).toHaveBeenCalledWith('share', undefined));
  expect(sdk.init).toHaveBeenCalledTimes(1);
  const options = sdk.init.mock.calls[0][1];
  expect(options.bootstrap).toEqual({ distinctID: distinct_id, isIdentifiedID: false });
  const page = { event: '$pageview', properties: {} };
  expect(options.before_send(page)).toBeNull();
  expect(options.before_send(page)).toMatchObject(page);
});

it('only starts a fresh visit for the first welcome and respects SDK state', () => {
  expect(newWelcomeVisit()).toBeNull();
  document.documentElement.dataset.feedLoading = 'on';
  expect(newWelcomeVisit()).toBeTruthy();
  localStorage.setItem('ph_demo_posthog', '{}');
  expect(newWelcomeVisit()).toBeNull();
});

it('scrubs guest vitals, omits credentials and stops after an opt out', () => {
  const send = vi.fn().mockResolvedValue({});
  vi.stubGlobal('fetch', send);
  document.documentElement.dataset.phoneWelcome = 'on';
  const id = newWelcomeVisit();
  expect(id).toBeTruthy();
  captureWelcome('https://example.com/', 'demo', id!, 'web_vitals', {
    url: 'https://riftn.com/?secret=1', access_token: 'secret',
  });
  const [url, options] = send.mock.calls[0];
  expect(url).toBe('https://example.com/i/v0/e/');
  expect(options).toMatchObject({ credentials: 'omit', keepalive: true, referrerPolicy: 'no-referrer' });
  expect(options.body).not.toContain('secret');
  expect(JSON.parse(options.body).properties).toMatchObject({ distinct_id: id, $process_person_profile: false });
  localStorage.setItem('__ph_opt_in_out_demo', '0');
  captureWelcome('https://example.com/', 'demo', id!, '$pageview');
  expect(send).toHaveBeenCalledTimes(1);
});

it('never sends direct events with Do Not Track enabled', () => {
  vi.stubGlobal('navigator', { doNotTrack: '1' });
  const send = vi.fn();
  vi.stubGlobal('fetch', send);
  captureWelcome('https://example.com', 'demo', 'visit', '$pageview');
  expect(send).not.toHaveBeenCalled();
});
