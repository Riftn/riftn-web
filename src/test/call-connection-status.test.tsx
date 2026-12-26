import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { CallConnectionStatus } from '@/components/app/chat/calls/CallConnectionStatus';

const call = { isCallActive: false, isReconnecting: false };
vi.mock('@/contexts/CallContext', () => ({ useCall: () => call }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

it('keeps one live region across loss and recovery and clears it on hangup', () => {
  const { rerender } = render(<CallConnectionStatus />);
  const status = screen.getByRole('status');
  expect(status.textContent).toBe('');
  call.isCallActive = true;
  call.isReconnecting = true;
  rerender(<CallConnectionStatus />);
  expect(status.textContent).toBe('calls.reconnecting');
  call.isReconnecting = false;
  rerender(<CallConnectionStatus />);
  expect(status.textContent).toBe('calls.connected');
  call.isCallActive = false;
  rerender(<CallConnectionStatus />);
  expect(status.textContent).toBe('');
});
