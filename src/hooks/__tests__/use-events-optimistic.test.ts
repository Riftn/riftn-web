import { beforeEach, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { useToggleRsvp } from '../use-events';

const state = vi.hoisted(() => ({ client: null as any }));
vi.mock('@tanstack/react-query', async importOriginal => ({
  ...await importOriginal<typeof import('@tanstack/react-query')>(),
  useMutation: (options: any) => options,
  useQueryClient: () => state.client,
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ walletAddress: 'viewer' }) }));
vi.mock('@/lib/supabase-wallet-client', () => ({ withWalletHeader: (query: any) => query }));
vi.mock('@/i18n/copy', () => ({ translateCopy: (_key: string, options: any) => options.defaultValue }));

beforeEach(() => { state.client = new QueryClient(); });
it('keeps refreshed counts and restores each untouched list to its own baseline', async () => {
  const first = ['events', 'first'];
  const second = ['events', 'second'];
  const answer = ['event-rsvp', 'one', 'viewer'];
  const event = { id: 'one', going_count: 2, interested_count: 0, is_private: false, gate_fee: 0 };
  state.client.setQueryData(first, [event]);
  state.client.setQueryData(second, [{ ...event, going_count: 8 }]);
  state.client.setQueryData(answer, { status: 'going' });
  const mutation = useToggleRsvp() as any;
  const variables = { eventId: 'one', status: 'remove' };
  const undo = await mutation.onMutate(variables);
  expect(state.client.getQueryData(second)[0].going_count).toBe(7);
  state.client.setQueryData(first, [{ ...event, going_count: 20 }]);
  state.client.setQueryData(answer, { status: 'interested' });
  mutation.onError(new Error('offline'), variables, undo);
  expect(state.client.getQueryData(first)[0].going_count).toBe(20);
  expect(state.client.getQueryData(second)[0].going_count).toBe(8);
  expect(state.client.getQueryData(answer).status).toBe('interested');
});

it('leaves a new session alone if a previous removal fails', async () => {
  const key = ['event-rsvp', 'one', 'viewer'];
  state.client.setQueryData(key, { status: 'going' });
  const mutation = useToggleRsvp() as any;
  const variables = { eventId: 'one', status: 'remove', open: true };
  const undo = await mutation.onMutate(variables);
  state.client.clear();
  state.client.setQueryData(key, null);
  mutation.onError(new Error('offline'), variables, undo);
  expect(state.client.getQueryData(key)).toBeNull();
});

it('moves the RSVP immediately and rolls back only that event after failure', async () => {
  const event = { id: 'one', going_count: 5, interested_count: 2, is_private: false, gate_fee: 0 };
  const key = ['events', 'global', 'upcoming', 'viewer'];
  state.client.setQueryData(key, [event, { ...event, id: 'two' }]);
  state.client.setQueryData(['event-rsvp', 'one', 'viewer'], { status: 'interested' });
  const mutation = useToggleRsvp() as any;
  const variables = { eventId: 'one', status: 'going' };
  const context = await mutation.onMutate(variables);
  expect(state.client.getQueryData(key)[0]).toMatchObject({ going_count: 6, interested_count: 1 });
  expect(state.client.getQueryData(['event-rsvp', 'one', 'viewer']).status).toBe('going');
  state.client.setQueryData(key, (rows: any[]) => rows.map(row => row.id === 'two' ? { ...row, going_count: 99 } : row));
  mutation.onError(new Error('offline'), variables, context);
  expect(state.client.getQueryData(key)[0]).toEqual(event);
  expect(state.client.getQueryData(key)[1].going_count).toBe(99);
  expect(state.client.getQueryData(['event-rsvp', 'one', 'viewer']).status).toBe('interested');
});

it.each([{ is_private: true, gate_fee: 0 }, { is_private: false, gate_fee: 10 }])('does not optimistically grant gated admission', async gate => {
  state.client.setQueryData(['event', 'one'], { id: 'one', ...gate });
  state.client.setQueryData(['event-rsvp', 'one', 'viewer'], null);
  const mutation = useToggleRsvp() as any;
  expect(await mutation.onMutate({ eventId: 'one', status: 'going' })).toBeUndefined();
  expect(state.client.getQueryData(['event-rsvp', 'one', 'viewer'])).toBeNull();
});

it('counts the viewer in on the guest list at once, and takes only them back out after a failure', async () => {
  const guests = ['event-rsvps', 'one'];
  const other = { id: 'a', event_id: 'one', wallet_address: 'other', status: 'going', created_at: '2026-01-01' };
  state.client.setQueryData(['event', 'one'], { id: 'one', going_count: 1, interested_count: 0, is_private: false, gate_fee: 0 });
  state.client.setQueryData(['event-rsvp', 'one', 'viewer'], null);
  state.client.setQueryData(guests, [other]);
  const mutation = useToggleRsvp() as any;
  const variables = { eventId: 'one', status: 'going' };
  const context = await mutation.onMutate(variables);
  expect(state.client.getQueryData(guests).map((row: any) => row.wallet_address)).toEqual(['other', 'viewer']);
  const late = { ...other, id: 'b', wallet_address: 'late' };
  state.client.setQueryData(guests, (rows: any[]) => [...rows, late]);
  mutation.onError(new Error('offline'), variables, context);
  expect(state.client.getQueryData(guests)).toEqual([other, late]);
});

it('drops the viewer from the guest list when they take it back', async () => {
  const guests = ['event-rsvps', 'one'];
  const mine = { id: 'a', event_id: 'one', wallet_address: 'Viewer', status: 'going', created_at: '2026-01-01' };
  state.client.setQueryData(['event', 'one'], { id: 'one', going_count: 1, interested_count: 0, is_private: false, gate_fee: 0 });
  state.client.setQueryData(guests, [mine]);
  const mutation = useToggleRsvp() as any;
  const variables = { eventId: 'one', status: 'remove' };
  const context = await mutation.onMutate(variables);
  expect(state.client.getQueryData(guests)).toEqual([]);
  mutation.onError(new Error('offline'), variables, context);
  expect(state.client.getQueryData(guests)).toEqual([mine]);
});

it('answers at once for an open event that is not loaded, and waits when nobody vouched for it', async () => {
  const guests = ['event-rsvps', 'one'];
  state.client.setQueryData(guests, []);
  const mutation = useToggleRsvp() as any;
  expect(await mutation.onMutate({ eventId: 'one', status: 'going' })).toBeUndefined();
  await mutation.onMutate({ eventId: 'one', status: 'going', open: true });
  expect(state.client.getQueryData(guests)).toHaveLength(1);
});
