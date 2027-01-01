import type { ListLook } from '@/lib/follow-group-looks';
import { apiCall } from './core';

export interface ListInviteLink { token: string; listId: string; title: string }
/** Someone who said yes, or took it back, since the lists were last brought up to date. */
export interface ListInviteChange { id: string; listId: string; address: string; joined: boolean; at: number }

export interface ListInvitePage extends ListLook {
  title: string;
  owner: { address: string; username?: string; displayName?: string; avatarImageUrl?: string };
  mine: boolean;
  joined: boolean;
  closed: boolean;
}

const post = async <T>(path: string, body: Record<string, unknown> = {}) =>
  (await apiCall<{ result: T }>(path, { method: 'POST', body, requiresAuth: true })).result;

export const getListInvites = async () =>
  (await apiCall<{ result: { links: ListInviteLink[]; changes: ListInviteChange[] } }>('/api/lists/invites', { requiresAuth: true })).result;

export const saveListInvite = (listId: string, title: string, look: ListLook = {}) =>
  post<{ token: string }>('/api/lists/invites', { listId, title, ...look });

export const closeListInvite = (listId: string) =>
  apiCall(`/api/lists/invites/${encodeURIComponent(listId)}`, { method: 'DELETE', requiresAuth: true });

export const listChangesDone = (changes: ListInviteChange[]) =>
  post('/api/lists/invites/done', { changes: changes.map(({ id, at }) => ({ id, at })) });

/** Works signed out too; signed in it also says whether you are on the list. */
export const getListInvite = async (token: string) =>
  (await apiCall<{ result: ListInvitePage }>(`/api/lists/invite/${encodeURIComponent(token)}`)).result;

export const answerListInvite = (token: string, yes: boolean) =>
  post<{ joined: boolean }>(`/api/lists/invite/${encodeURIComponent(token)}/${yes ? 'join' : 'leave'}`);
