import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useBrowserNotifications } from '@/hooks/use-browser-notifications';
import { registerPushToken } from '@/lib/api/dehub';

vi.mock('@/lib/api/dehub', () => ({
  getVapidPublicKey: async () => 'B' + 'A'.repeat(86),
  registerPushToken: vi.fn(async () => ({ success: true })),
}));
vi.mock('@/lib/device-id', () => ({ getDeviceId: () => 'test' }));
vi.mock('@/lib/profiles', () => ({ listProfiles: () => [] }));

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function installBrowser() {
  const status = new EventTarget();
  const notifications = { permission: 'denied', requestPermission: vi.fn() };
  const pushManager = {
    getSubscription: async () => null,
    subscribe: vi.fn(async () => ({
      endpoint: 'https://push.example/device',
      toJSON: () => ({ keys: { p256dh: 'test', auth: 'test' } }),
    })),
  };
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('Notification', notifications);
  vi.stubGlobal('navigator', {
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0.0.0',
    permissions: { query: async () => status },
    serviceWorker: { ready: Promise.resolve({ pushManager }) },
  });
  return { status, notifications, pushManager };
}

it('does not register from browser permission alone', async () => {
  const { notifications, pushManager } = installBrowser();
  notifications.permission = 'granted';
  renderHook(useBrowserNotifications);
  await act(async () => { window.dispatchEvent(new Event('focus')); });
  expect(pushManager.subscribe).not.toHaveBeenCalled();
  expect(notifications.requestPermission).not.toHaveBeenCalled();
});

it('registers once when an opted-in reader restores browser permission', async () => {
  const { status, notifications, pushManager } = installBrowser();
  localStorage.setItem('dehub_browser_notifications', 'true');
  renderHook(useBrowserNotifications);
  await act(async () => { window.dispatchEvent(new Event('focus')); });
  expect(pushManager.subscribe).not.toHaveBeenCalled();

  notifications.permission = 'granted';
  await act(async () => { status.dispatchEvent(new Event('change')); });
  await act(async () => { window.dispatchEvent(new Event('focus')); });
  expect(pushManager.subscribe).toHaveBeenCalledTimes(1);
  await vi.waitFor(() => expect(registerPushToken).toHaveBeenCalledTimes(1));

  // A later revoke and restore must invalidate the earlier success, too.
  notifications.permission = 'denied';
  await act(async () => { window.dispatchEvent(new Event('focus')); });
  expect(pushManager.subscribe).toHaveBeenCalledTimes(1);
  notifications.permission = 'granted';
  await act(async () => { window.dispatchEvent(new Event('focus')); });
  await vi.waitFor(() => expect(registerPushToken).toHaveBeenCalledTimes(2));
  expect(notifications.requestPermission).not.toHaveBeenCalled();
});
