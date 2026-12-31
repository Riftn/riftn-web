import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { getStoredEnabled, setStoredEnabled } from '@/hooks/use-browser-notifications';
import { getDocumentScrollTop } from '@/lib/document-scroll';
import { NotificationsPromptToast } from './NotificationsPromptToast';

vi.mock('sonner', () => ({ toast: { message: vi.fn(), dismiss: vi.fn() } }));
vi.mock('@/i18n', () => ({ default: { t: (_key: string, fallback: string) => fallback } }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true }) }));
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => false }));
vi.mock('@/lib/document-scroll', () => ({ getDocumentScrollTop: vi.fn(() => 0) }));
vi.mock('@/lib/quiet-hours', () => ({ isQuietNow: () => false }));
vi.mock('@/lib/web-push', () => ({ subscribeToWebPush: vi.fn(), unsubscribeFromWebPush: vi.fn() }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('Notification', { permission: 'default', requestPermission: vi.fn() });
  vi.mocked(getDocumentScrollTop).mockReturnValue(0);
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function engage() {
  vi.mocked(getDocumentScrollTop).mockReturnValue(1500);
  document.dispatchEvent(new Event('scroll'));
  act(() => { vi.advanceTimersByTime(25_000); });
}

it('keeps an explicit switch-off after a browser permission reset and a dismissed retry', () => {
  vi.stubGlobal('Notification', { permission: 'granted' });
  setStoredEnabled(false);
  vi.stubGlobal('Notification', { permission: 'default', requestPermission: vi.fn() });
  setStoredEnabled(false, 'permission');
  render(<NotificationsPromptToast />);
  engage();
  expect(toast.message).not.toHaveBeenCalled();
  expect(Notification.requestPermission).not.toHaveBeenCalled();
});

it('does not treat an unanswered permission request as an explicit opt-out', () => {
  setStoredEnabled(false, 'permission');
  render(<NotificationsPromptToast />);
  engage();
  expect(toast.message).toHaveBeenCalledTimes(1);
  expect(Notification.requestPermission).not.toHaveBeenCalled();
});

it('rechecks opt-out when an already scheduled prompt becomes due', () => {
  render(<NotificationsPromptToast />);
  setStoredEnabled(false);
  engage();
  expect(toast.message).not.toHaveBeenCalled();
});

it('recovers a later opt-in even with a completed prompt on the old origin', () => {
  setStoredEnabled(false);
  setStoredEnabled(true);
  localStorage.setItem('dehub_notif_prompt', JSON.stringify({ done: true }));
  render(<NotificationsPromptToast />);
  act(() => { vi.advanceTimersByTime(10_000); });
  expect(toast.message).toHaveBeenCalledWith('Turn desktop notifications back on?', expect.anything());
  expect(Notification.requestPermission).not.toHaveBeenCalled();
});

it('keeps a switch-off made while the browser dialog is open', async () => {
  let grant!: (value: NotificationPermission) => void;
  const response = new Promise<NotificationPermission>(resolve => { grant = resolve; });
  vi.stubGlobal('Notification', { permission: 'default', requestPermission: () => response });
  render(<NotificationsPromptToast />);
  engage();
  const options = vi.mocked(toast.message).mock.calls[0][1];
  const description = options?.description;
  if (typeof description === 'function') throw new Error('Expected a rendered notification prompt');
  render(<>{description}</>);
  fireEvent.click(screen.getByText('Turn on'));
  setStoredEnabled(false);
  await act(async () => { grant('granted'); });
  expect(getStoredEnabled()).toBe(false);
});
