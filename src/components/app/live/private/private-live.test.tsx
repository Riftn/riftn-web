import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ mine: vi.fn(), ask: vi.fn(), leave: vi.fn(), list: vi.fn(), answer: vi.fn(), all: vi.fn() }));
const auth = vi.hoisted(() => ({ value: { isAuthenticated: true, walletAddress: '0xME' as string | null, openLoginModal: vi.fn() } }));

vi.mock('@/lib/api/dehub/private-live', async (original) => ({
  ...(await original<typeof import('@/lib/api/dehub/private-live')>()),
  getMyPrivateLive: api.mine,
  askToJoinLive: api.ask,
  leaveWaitingRoom: api.leave,
  getPrivateLiveRequests: api.list,
  answerPrivateLive: api.answer,
  acceptAllPrivateLive: api.all,
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth.value }));
vi.mock('@/lib/api/dehub/stream-presence', () => ({ watchPrivateLive: () => ({ leave: () => undefined }) }));
vi.mock('../LiveAudienceSheet', () => ({ audienceName: (a: { username?: string }) => a.username ?? 'x', audienceAvatar: () => undefined }));

import { isPrivateLiveShut } from '@/lib/api/dehub/private-live';
import { privateLiveInfo } from '@/features/post/lib/stream-info';
import { PrivateLiveDoor } from './PrivateLiveDoor';
import { PrivateLiveList } from './PrivateLiveRequests';

const LIVE = 'a'.repeat(24);
const draw = (node: React.ReactNode) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter>{node}</MemoryRouter></QueryClientProvider>,
);
const mine = (status: string, more = {}) => ({ status, note: '', askNote: false, waiting: 0, faces: [], ...more });

beforeEach(() => {
  vi.clearAllMocks();
  auth.value = { isAuthenticated: true, walletAddress: '0xME', openLoginModal: vi.fn() };
});

describe('private live', () => {
  it('is shut to everyone but the host and the people let in', () => {
    expect(['none', 'waiting', 'declined', 'removed', 'left'].every((status) => isPrivateLiveShut({ status } as never))).toBe(true);
    expect(isPrivateLiveShut({ status: 'host' })).toBe(false);
    expect(isPrivateLiveShut({ status: 'accepted' })).toBe(false);
    expect(isPrivateLiveShut(undefined)).toBe(false);
  });

  it('asks for a note only when the streamer wants one', () => {
    expect(privateLiveInfo(false)).toEqual({ isPrivateLive: true });
    expect(privateLiveInfo(true)).toEqual({ isPrivateLive: true, askJoinNote: true });
  });

  it('sends the note and shows the waiting room', async () => {
    api.mine.mockResolvedValue(mine('none', { askNote: true }));
    api.ask.mockResolvedValue(mine('waiting', { waiting: 3 }));
    draw(<PrivateLiveDoor streamId={LIVE} view={{ status: 'none', askNote: true }} hostName="usd" />);
    fireEvent.change(screen.getByPlaceholderText('Add a short note'), { target: { value: 'hi, it is araf' } });
    fireEvent.click(screen.getByText('Ask to join'));
    await screen.findByText("You're in the waiting room");
    expect(api.ask).toHaveBeenCalledWith(LIVE, 'hi, it is araf');
    expect(screen.queryByText('Ask to join')).toBeNull();
  });

  it('asks a signed-out viewer to sign in first', () => {
    auth.value = { isAuthenticated: false, walletAddress: null, openLoginModal: vi.fn() };
    draw(<PrivateLiveDoor streamId={LIVE} view={{ status: 'none' }} hostName="usd" />);
    fireEvent.click(screen.getByText('Ask to join'));
    expect(auth.value.openLoginModal).toHaveBeenCalled();
    expect(api.ask).not.toHaveBeenCalled();
  });

  it('opens the live once the streamer says yes, and offers no second ask after a no', async () => {
    const opened = vi.fn();
    api.mine.mockResolvedValue(mine('accepted'));
    const yes = draw(<PrivateLiveDoor streamId={LIVE} view={{ status: 'waiting' }} hostName="usd" onOpened={opened} />);
    await waitFor(() => expect(opened).toHaveBeenCalled());
    yes.unmount();
    api.mine.mockResolvedValue(mine('declined'));
    draw(<PrivateLiveDoor streamId={LIVE} view={{ status: 'declined' }} hostName="usd" />);
    expect(screen.getByText('Not this time')).toBeTruthy();
    expect(screen.queryByText('Ask to join')).toBeNull();
    expect(screen.getByText('See other lives')).toBeTruthy();
  });

  it('answers one person once, however fast it is tapped', async () => {
    const person = { address: '0xabc', username: 'araf', note: 'hey', askedAt: '' };
    const data = { waiting: [person], watching: [], declined: [], waitingCount: 1, watchingCount: 0 };
    let finish: (value: unknown) => void = () => undefined;
    api.answer.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    draw(<PrivateLiveList streamId={LIVE} data={data as never} />);
    const accept = screen.getByTitle('Accept');
    fireEvent.click(accept);
    fireEvent.click(accept);
    await waitFor(() => expect(api.answer).toHaveBeenCalledTimes(1));
    expect(api.answer).toHaveBeenCalledWith(LIVE, 'accept', '0xabc');
    await act(async () => finish(data));
  });
});
