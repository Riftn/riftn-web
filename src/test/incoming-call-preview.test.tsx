import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CallModalsHost } from '@/components/app/chat/calls/CallModalsHost';

const call = vi.hoisted(() => ({
  currentCall: { id: 'one', call_type: 'video', group_id: '', group_name: '' },
  isIncoming: true, peerAddress: 'alice', acceptCall: vi.fn(), rejectCall: vi.fn(),
}));
vi.mock('@/contexts/CallContext', () => ({ useCall: () => call }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/lib/call-ringtone', () => ({ startCallRingback: vi.fn(), stopCallRingback: vi.fn() }));
vi.mock('@/lib/media-url', () => ({ buildAvatarUrl: vi.fn() }));
vi.mock('@/lib/api/dehub/users', () => ({ getAccountSummaries: async () => [{ address: 'alice', username: 'Alice' }] }));
vi.mock('@/components/app/chat/calls/VideoCallModal', () => ({ default: () => <div>Video screen</div> }));
afterEach(cleanup);

it('previews each incoming call, expands without answering and uses the existing actions', async () => {
  const view = render(<CallModalsHost />);
  const who = await screen.findByRole('button', { name: /Alice.*calls.incomingVideo/ }, { timeout: 4000 });
  expect(screen.queryByText('Video screen')).toBeNull();
  expect(document.activeElement).toBe(document.body);
  fireEvent.click(who);
  await screen.findByText('Video screen');
  expect(call.acceptCall).not.toHaveBeenCalled();
  expect(call.rejectCall).not.toHaveBeenCalled();

  call.currentCall = { id: 'two', call_type: 'audio', group_id: 'g', group_name: 'Team' };
  view.rerender(<CallModalsHost />);
  await screen.findByRole('button', { name: /Team.*calls.groupVoiceCall/ });
  fireEvent.click(screen.getByRole('button', { name: 'calls.decline' }));
  expect(call.rejectCall).toHaveBeenCalledTimes(1);

  call.currentCall = { id: 'three', call_type: 'video', group_id: '', group_name: '' };
  view.rerender(<CallModalsHost />);
  fireEvent.click(screen.getByRole('button', { name: 'calls.accept' }));
  expect(call.acceptCall).toHaveBeenCalledTimes(1);
  call.isIncoming = false;
  view.rerender(<CallModalsHost />);
  expect(screen.queryByRole('button', { name: 'calls.accept' })).toBeNull();
  await screen.findByText('Video screen');
});
