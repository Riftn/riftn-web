import { apiCall } from './core';

/**
 * "Who can call me" (Settings > Messages). Both checks let the call through
 * when the answer can't be read, so a slow or older server never blocks calls.
 */
const CALL_CHECK_MS = 2500;

type StatusReply = { callsAllowed?: boolean; data?: { callsAllowed?: boolean } };
type AllowedReply = { allowed?: boolean };

function check(read: () => Promise<boolean>): Promise<boolean> {
  return Promise.race([
    Promise.resolve().then(read),
    new Promise<boolean>(resolve => setTimeout(() => resolve(true), CALL_CHECK_MS)),
  ]).catch(() => true);
}

/** Caller side: may I ring this person? */
export function peerTakesMyCalls(peer: string): Promise<boolean> {
  return check(async () => {
    const res = await apiCall<StatusReply>(`/api/dm/user-status/${peer.toLowerCase()}`, { method: 'GET', requiresAuth: true });
    return (res?.data ?? res)?.callsAllowed !== false;
  });
}

/** Callee side: does my setting take a ring from this person? */
export function takesCallFrom(peer: string): Promise<boolean> {
  return check(async () => {
    const res = await apiCall<AllowedReply>(`/api/dm/call-allowed/${peer.toLowerCase()}`, { method: 'GET', requiresAuth: true });
    return res?.allowed !== false;
  });
}

export interface CallListPerson {
  address: string;
  username?: string;
  displayName?: string;
  avatarImageUrl?: string;
}

/** The people on my own call list ("Only people I choose"). */
export async function getCallList(): Promise<CallListPerson[]> {
  const res = await apiCall<{ data?: CallListPerson[] }>('/api/dm/call-list', { method: 'GET', requiresAuth: true });
  if (!Array.isArray(res?.data)) throw new Error('Could not load the call list');
  return res.data.filter(person => !!person?.address);
}

export async function changeCallList(address: string, add: boolean): Promise<void> {
  await apiCall<unknown>('/api/dm/call-list', { method: add ? 'POST' : 'DELETE', body: { userAddress: address }, requiresAuth: true });
}
