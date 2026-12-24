import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { getStoredEnabled } from '@/hooks/use-browser-notifications';
import { BrowserNotificationsSetting } from './BrowserNotificationsSetting';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_: string, text: string) => text }) }));
vi.mock('@/lib/api/dehub', () => ({
  getVapidPublicKey: async () => 'B' + 'A'.repeat(86),
  registerPushToken: vi.fn(),
  unregisterPushToken: vi.fn(async () => {}),
}));
vi.mock('@/lib/device-id', () => ({ getDeviceId: () => 'test' }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});

it.each(['row', 'card'] as const)('keeps the %s switch usable without an active worker', async (variant) => {
  vi.useFakeTimers();
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('navigator', { userAgent: 'Chrome', serviceWorker: { ready: new Promise(() => {}) } });
  const requestPermission = vi.fn();
  vi.stubGlobal('Notification', { permission: 'granted', requestPermission });

  render(<BrowserNotificationsSetting variant={variant} />);
  const control = screen.getByRole('switch');
  expect(control).not.toBeChecked();
  fireEvent.click(control);
  await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
  expect(control).toBeChecked();
  expect(control).toBeEnabled();
  fireEvent.click(screen.getByText('Try again'));
  await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
  expect(control).toBeEnabled();
  fireEvent.click(control);
  expect(getStoredEnabled()).toBe(false);
  expect(requestPermission).not.toHaveBeenCalled();
});

it.each(['default', 'denied'] as const)('leaves notifications off for %s permission', async (permission) => {
  const requestPermission = vi.fn(async () => permission);
  vi.stubGlobal('Notification', { permission, requestPermission });
  render(<BrowserNotificationsSetting />);
  const control = screen.getByRole('switch');
  expect(requestPermission).not.toHaveBeenCalled();
  await act(async () => { fireEvent.click(control); });
  expect(requestPermission).toHaveBeenCalledTimes(permission === 'default' ? 1 : 0);
  expect(control).not.toBeChecked();
  expect(getStoredEnabled()).toBe(false);
});
