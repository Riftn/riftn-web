import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import DmMessageBanner from './DmMessageBanner';

const state = vi.hoisted(() => ({
  wallet: 'alice', incoming: (_msg: unknown) => {}, navigate: vi.fn(),
  get: vi.fn(), send: vi.fn(), error: vi.fn(),
  query: { getQueryData: vi.fn(), invalidateQueries: vi.fn() },
  t: (_key: string, opts: { defaultValue: string }) => opts.defaultValue,
}));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ walletAddress: state.wallet, isAuthenticated: !!state.wallet }) }));
vi.mock('react-router-dom', () => ({ useLocation: () => ({ pathname: '/app' }), useNavigate: () => state.navigate }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: state.t }) }));
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => state.query }));
vi.mock('@/hooks/use-dm-mute', () => ({ useDmMute: () => false, isDmMuted: () => false }));
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => true }));
vi.mock('@/hooks/use-messages', () => ({ isConversationOpen: () => false, messagesKeys: { conversations: () => [] } }));
vi.mock('@/lib/api/dehub/dm', () => ({ getConversation: state.get }));
vi.mock('@/lib/api/dehub/dm-socket', () => ({
  onDmSendMessage: (cb: typeof state.incoming) => { state.incoming = cb; return () => {}; },
  emitSendMessage: state.send,
}));
vi.mock('@/lib/dm-e2ee/keys', () => ({ decryptFromPeer: async () => 'hello', prepareOutgoing: async () => ({ content: 'sealed' }) }));
vi.mock('@/lib/media-url', () => ({ buildAvatarUrl: () => null }));
vi.mock('@/lib/person-name', () => ({ personName: () => 'Bob' }));
vi.mock('sonner', () => ({ toast: { error: state.error } }));

const incoming = () => act(async () => {
  state.incoming({ _id: 'm1', dmId: 'c1', sender: { address: 'Bob' }, content: 'hello' });
});
const thread = { id: 'c1', participants: [{ address: 'alice' }, { address: 'bob' }] };

beforeEach(() => {
  vi.clearAllMocks();
  state.wallet = 'alice';
  state.get.mockResolvedValue(thread);
});
afterEach(cleanup);

async function reply() {
  const view = render(<DmMessageBanner />);
  await incoming();
  fireEvent.click(screen.getByText('Reply'));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'my reply' } });
  return view;
}

it('sends once in place and ignores a replay', async () => {
  await reply();
  fireEvent.click(screen.getByLabelText('Send'));
  await screen.findByText('Reply sent');
  await incoming();
  expect(screen.getByText('Reply sent')).toBeTruthy();
  expect(state.send).toHaveBeenCalledTimes(1);
  expect(state.send).toHaveBeenCalledWith({ dmId: 'c1', content: 'sealed', type: 'msg' }, 'alice');
  expect(state.navigate).not.toHaveBeenCalled();
});

it('removes the previous account’s reply on a switch', async () => {
  const view = await reply();
  state.wallet = 'charlie';
  view.rerender(<DmMessageBanner />);
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(state.send).not.toHaveBeenCalled();
});

it.each([{ id: 'other' }, { isGroup: true }, { participants: [{ address: 'alice' }, { address: 'other' }] }])(
  'refuses a mismatched conversation and keeps the text', async change => {
    state.get.mockResolvedValueOnce({ ...thread, ...change });
    await reply();
    fireEvent.click(screen.getByLabelText('Send'));
    await waitFor(() => expect(state.error).toHaveBeenCalled());
    expect(state.send).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue('my reply')).toBeTruthy();
    expect(state.navigate).not.toHaveBeenCalled();
  },
);

it('keeps a failed reply editable and opens the chat only on a tap', async () => {
  state.send.mockRejectedValueOnce(new Error('offline'));
  await reply();
  fireEvent.click(screen.getByLabelText('Send'));
  await waitFor(() => expect(state.error).toHaveBeenCalled());
  expect(screen.getByDisplayValue('my reply')).toBeTruthy();
  expect(state.navigate).not.toHaveBeenCalled();
  fireEvent.click(screen.getByLabelText('Open chat'));
  expect(state.navigate).toHaveBeenCalledWith('/app/messages?conversation=c1');
});

it.each([{ cache: { pages: [] } }, { cache: [null, thread] }])(
  'uses the fresh conversation when the banner cache is stale',
  async ({ cache }) => {
    state.query.getQueryData.mockReturnValueOnce(cache);
    await reply();
    fireEvent.click(screen.getByLabelText('Send'));
    await screen.findByText('Reply sent');
    expect(state.send).toHaveBeenCalledTimes(1);
    expect(state.navigate).not.toHaveBeenCalled();
  },
);

it.each([null, {}, { ...thread, participants: [null, { address: 'alice' }] }])(
  'keeps an unavailable conversation editable and retries with fresh data (%#)',
  async unavailable => {
    state.get.mockResolvedValueOnce(unavailable);
    await reply();
    fireEvent.click(screen.getByLabelText('Send'));
    await waitFor(() => expect(state.error).toHaveBeenCalledWith("Your reply wasn't sent", expect.anything()));
    expect(screen.getByDisplayValue('my reply')).toBeTruthy();
    expect(state.send).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText('Send'));
    await screen.findByText('Reply sent');
    expect(state.send).toHaveBeenCalledTimes(1);
    expect(state.navigate).not.toHaveBeenCalled();
  },
);

it('shows the reply failure message if the conversation lookup cannot parse a missing result', async () => {
  state.get.mockRejectedValueOnce(new TypeError('Cannot read properties of null'));
  await reply();
  fireEvent.click(screen.getByLabelText('Send'));
  await waitFor(() => expect(state.error).toHaveBeenCalledWith("Your reply wasn't sent", expect.anything()));
  expect(screen.getByDisplayValue('my reply')).toBeTruthy();
  expect(state.send).not.toHaveBeenCalled();
  expect(state.navigate).not.toHaveBeenCalled();
});
