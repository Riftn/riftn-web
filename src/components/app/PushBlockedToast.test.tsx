import { MemoryRouter } from 'react-router-dom';
import { render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PushBlockedToast } from './PushBlockedToast';

const state = vi.hoisted(() => ({
  signedIn: false,
  mobile: false,
  permission: vi.fn(() => 'granted'),
  push: vi.fn(() => 'blocked'),
  message: vi.fn(),
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: state.signedIn }) }));
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => state.mobile }));
vi.mock('@/hooks/use-browser-notifications', () => ({
  getStoredEnabled: () => true,
  useNotificationPermission: state.permission,
  useWebPushState: state.push,
}));
vi.mock('sonner', () => ({ toast: { message: state.message } }));
vi.mock('@/i18n', () => ({ default: { t: (key: string) => key } }));

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  state.mobile = state.signedIn = false;
});

it('skips push checks for guests and phones and shows a desktop failure once across resizes', () => {
  vi.useFakeTimers();
  const view = () => <MemoryRouter><PushBlockedToast /></MemoryRouter>;
  const { rerender, unmount } = render(view());
  state.signedIn = state.mobile = true;
  rerender(view());
  expect(state.permission).not.toHaveBeenCalled();
  expect(state.push).not.toHaveBeenCalled();

  state.mobile = false;
  rerender(view());
  expect(state.permission).toHaveBeenCalled();
  expect(state.push).toHaveBeenCalled();
  vi.advanceTimersByTime(10_000);
  expect(state.message).toHaveBeenCalledTimes(1);
  state.mobile = true;
  rerender(view());
  state.mobile = false;
  rerender(view());
  vi.advanceTimersByTime(10_000);
  expect(state.message).toHaveBeenCalledTimes(1);
  unmount();
});
