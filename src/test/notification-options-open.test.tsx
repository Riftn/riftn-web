import { act, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRef } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { NotificationMuteMenu, type OpenOptionsAt } from '@/components/app/notifications/NotificationMuteMenu';

const auth = vi.hoisted(() => ({ walletAddress: '0xA' as string | null }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string, fallback?: unknown) => typeof fallback === 'string' ? fallback : key, i18n: { language: 'en' } }),
}));

const mount = (onSelect?: () => void) => {
  const openAt = createRef<OpenOptionsAt>();
  const rowTap = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <div onPointerDown={rowTap} onContextMenu={rowTap} onClick={rowTap}>
        <NotificationMuteMenu type="comment" openAt={openAt} onSelect={onSelect}
          keepTarget={{ rows: [] }} keepActions={{ save: vi.fn(), finish: vi.fn() }} />
      </div>
    </QueryClientProvider>,
  );
  return { openAt, rowTap };
};

beforeEach(() => { auth.walletAddress = '0xA'; });

it('opens the same options at a point, and the menu keeps its events from the row', () => {
  const onSelect = vi.fn();
  const { openAt, rowTap } = mount(onSelect);
  expect(screen.queryByText('Keep for later')).toBeNull();
  act(() => openAt.current!(40, 60));
  const item = screen.getByText('Keep for later');
  expect(screen.getByText('Remind me')).toBeTruthy();
  fireEvent.pointerDown(item);
  fireEvent.contextMenu(item);
  fireEvent.click(screen.getByText('Select'));
  expect(onSelect).toHaveBeenCalledTimes(1);
  expect(rowTap).not.toHaveBeenCalled();
});

it('offers nothing to open when signed out, so the browser menu stays', () => {
  auth.walletAddress = null;
  expect(mount().openAt.current).toBeNull();
});
