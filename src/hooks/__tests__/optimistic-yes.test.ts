import { createElement, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, expect, it, vi } from 'vitest';

const ME = '0xabc';
const server = vi.hoisted(() => ({ write: null as null | (() => Promise<unknown>), invoke: null as null | (() => Promise<unknown>) }));

vi.mock('react-i18next', async (original) => ({
  ...(await original<typeof import('react-i18next')>()),
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true, walletAddress: ME }) }));
vi.mock('@/lib/api/dehub', () => ({ apiCall: vi.fn(), getAccountInfo: vi.fn() }));
vi.mock('@/lib/vote-signature', () => ({ signVote: async () => ({ signature: '0x1', signedAt: 'now' }) }));
vi.mock('@/lib/ai-invoke', () => ({ dehubAuthHeaders: () => ({}) }));
vi.mock('@/hooks/use-dehub-profile', () => ({ mapUserToProfile: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => {
  const forever = new Promise(() => {});
  const read: Record<string, unknown> = {};
  for (const step of ['eq', 'order', 'limit', 'maybeSingle']) read[step] = () => read;
  read.then = forever.then.bind(forever);
  const write = () => { const w: Record<string, unknown> = { eq: () => w, setHeader: () => server.write!() }; return w; };
  return { supabase: { from: () => ({ select: () => read, insert: write, delete: write }), functions: { invoke: () => server.invoke!() } } };
});

import { useStageReminder } from '../use-stage-reminders';
import { useVoteDaoProposal } from '../use-dao-proposals';
import { moveVote } from '@/lib/moderation';

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children);
beforeEach(() => { client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } }); });

const OWN = ['stage-reminders', 's1', ME];
const FACES = ['stage-reminders', 'faces', 's1'];

it('shows a reminder and its count before it is saved, and takes both back when saving fails', async () => {
  let fail!: (value: unknown) => void;
  server.write = () => new Promise((resolve) => { fail = resolve; });
  client.setQueryData(OWN, null);
  client.setQueryData(FACES, { addresses: ['0x1'], total: 1 });
  const { result } = renderHook(() => useStageReminder('s1'), { wrapper });
  act(() => result.current.toggleReminder());
  await waitFor(() => expect(result.current.hasReminder).toBe(true));
  expect(client.getQueryData(FACES)).toEqual({ addresses: ['0x1', ME], total: 2 });
  await waitFor(() => expect(fail).toBeTypeOf('function'));
  await act(async () => fail({ error: new Error('offline') }));
  await waitFor(() => expect(result.current.hasReminder).toBe(false));
  expect(client.getQueryData(FACES)).toEqual({ addresses: ['0x1'], total: 1 });
});

it('moves a DAO vote from one side to the other on the tap', async () => {
  let fail!: (value: unknown) => void;
  server.invoke = () => new Promise((resolve) => { fail = resolve; });
  const votes = { p1: { type: -1, weight: 40 } };
  const rows = [{ id: 'p1', accept_dhb: 10, reject_dhb: 60 }, { id: 'p2', accept_dhb: 1, reject_dhb: 1 }];
  client.setQueryData(['dao-proposal-votes', ME], votes);
  client.setQueryData(['dao-proposal-eligibility', ME], { p1: 40 });
  client.setQueryData(['dao-proposals'], rows);
  const { result } = renderHook(() => useVoteDaoProposal(), { wrapper });
  act(() => result.current.mutate({ proposalId: 'p1', voteType: 1 }));
  await waitFor(() => expect(client.getQueryData(['dao-proposals'])).toEqual([{ id: 'p1', accept_dhb: 50, reject_dhb: 20 }, rows[1]]));
  expect(client.getQueryData(['dao-proposal-votes', ME])).toEqual({ p1: { type: 1, weight: 40 } });
  await waitFor(() => expect(fail).toBeTypeOf('function'));
  await act(async () => fail({ error: new Error('offline') }));
  await waitFor(() => expect(client.getQueryData(['dao-proposals'])).toEqual(rows));
  expect(client.getQueryData(['dao-proposal-votes', ME])).toEqual(votes);
});

it('counts a moderation vote once, moves it, and takes it back', () => {
  const tally = { unbanWeight: 5, keepWeight: 3, unbanVoters: 2, keepVoters: 1 };
  const voted = moveVote({ tally, myVote: null }, 'unban', 4);
  expect(voted).toEqual({ unbanWeight: 9, keepWeight: 3, unbanVoters: 3, keepVoters: 1 });
  expect(moveVote({ tally: voted, myVote: 'unban' }, 'keep', 4)).toEqual({ unbanWeight: 5, keepWeight: 7, unbanVoters: 2, keepVoters: 2 });
  expect(moveVote({ tally: voted, myVote: 'unban' }, null, 4)).toEqual(tally);
});
