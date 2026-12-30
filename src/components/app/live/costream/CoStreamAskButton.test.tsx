import { render, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const toast = vi.hoisted(() => vi.fn());
const viewer = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock('sonner', () => ({ toast }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null, isAuthenticated: true, openLoginModal: vi.fn() }) }));
vi.mock('./use-costream-viewer', () => ({ useCoStreamViewer: () => viewer.value }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

import { CoStreamAskButton } from './CoStreamAskButton';

const open = (id: string, seat: unknown = null, accepting = true) => {
  viewer.value = {
    state: { room: { id, host_wallet: 'host', accepting_requests: accepting, status: 'active' }, seats: [] },
    seat, me: 'me', refresh: vi.fn(),
  };
};
beforeEach(() => toast.mockClear());
afterEach(cleanup);

it('says once per live what the hand is for', () => {
  open('room-1');
  render(<CoStreamAskButton streamId="s" variant="square" />);
  cleanup();
  render(<CoStreamAskButton streamId="s" variant="square" />);
  expect(toast).toHaveBeenCalledTimes(1);
  expect(toast).toHaveBeenCalledWith('costream.seatsOpen');
});

it('stays quiet when the button already has its words, or asking is not possible', () => {
  open('room-2');
  render(<CoStreamAskButton streamId="s" variant="pill" />);
  open('room-3', { id: 'seat', status: 'removed' });
  render(<CoStreamAskButton streamId="s" variant="square" />);
  open('room-4', null, false);
  render(<CoStreamAskButton streamId="s" variant="square" />);
  expect(toast).not.toHaveBeenCalled();
});
