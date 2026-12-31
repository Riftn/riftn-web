import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { useLiveChatMessages } from '@/hooks/use-livechat';
import { SaleRefusedError, wasShownToUser } from '@/lib/chat-refusal';

const me = '0x00000000000000000000000000000000000000ab';
const errors = vi.hoisted(() => new Set<(data: unknown) => void>());
const refusal = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
const toastError = vi.hoisted(() => vi.fn());
const nobody = vi.hoisted(() => new Set<string>());
const auth = vi.hoisted(() => ({ isAuthenticated: true, walletAddress: '0x00000000000000000000000000000000000000ab', user: { username: 'me' } }));
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { error: toastError, success: vi.fn() }) }));
vi.mock('@/hooks/use-blocked-people', () => ({ useBlockedPeople: () => nobody }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('@/lib/api/dehub/socket', () => {
  const noop = () => () => {};
  const refuse = () => queueMicrotask(() => [...errors].forEach((run) => run(refusal.current)));
  return {
    getSocket: () => ({ connected: true, on: vi.fn(), off: vi.fn() }),
    joinRoom: vi.fn(), leaveRoom: vi.fn(), debugSocketEvents: noop,
    waitForLiveChatSend: async () => true, emitSendMessage: refuse, emitEditMessage: refuse,
    onLiveChatError: (_room: string, run: (data: unknown) => void) => { errors.add(run); return () => errors.delete(run); },
    onLiveChatMessage: noop, onMessageDeleted: noop, onRoomJoined: noop, onMessageEdited: noop,
    onUserBanned: noop, onUserUnbanned: noop, onReactionUpdated: noop,
    onStreamModeration: noop, onDownvoteUpdated: noop, onTipUpdated: noop, onCommunityMuted: noop,
  };
});
vi.mock('@/lib/api/dehub', async (load) => ({
  ...(await load<object>()),
  getLiveChatMessages: async () => [{ id: 'a', content: 'gm', createdAt: '2026-01-01T00:00:00Z', sender: { address: me } }],
}));

const sale = { code: 'AUTOMOD', rule: 'selling', message: 'The public chat is not the right place for this' };
beforeEach(() => { toastError.mockClear(); errors.clear(); });

const open = async () => {
  const hook = renderHook(() => useLiveChatMessages('global'));
  await waitFor(() => expect(hook.result.current.messages.length).toBe(1));
  return hook;
};
const trySend = async (hook: Awaited<ReturnType<typeof open>>) => {
  let error: unknown;
  await act(async () => { await hook.result.current.send('selling my tokens').catch((e) => { error = e; }); });
  return error;
};

it('a refused sale leaves the chat, with one toast and nothing to retry', async () => {
  refusal.current = sale;
  const hook = await open();
  const error = await trySend(hook);
  expect(error).toBeInstanceOf(SaleRefusedError);
  expect(wasShownToUser(error)).toBe(true);
  expect(hook.result.current.messages.map((m) => m.content)).toEqual(['gm']);
  expect(toastError).toHaveBeenCalledTimes(1);
  expect(toastError.mock.calls[0][0]).toBe(sale.message);
});

it('an edit into a sale puts the old words back', async () => {
  refusal.current = sale;
  const hook = await open();
  let result: unknown;
  await act(async () => { result = await hook.result.current.editMessage('a', 'selling my tokens'); });
  expect(result).toBe('dropped');
  expect(hook.result.current.messages.map((m) => m.content)).toEqual(['gm']);
  expect(toastError).toHaveBeenCalledTimes(1);
});

it('any other refusal keeps the line to retry', async () => {
  refusal.current = { code: 'AUTOMOD', rule: 'links', message: 'x' };
  const hook = await open();
  const error = await trySend(hook);
  expect(error).not.toBeInstanceOf(SaleRefusedError);
  expect(hook.result.current.messages.at(-1)).toMatchObject({ content: 'selling my tokens', send_state: 'failed' });
});
