/**
 * Private lives: ask to come in, and the streamer's answers.
 * The server decides who is let in; nothing here opens a live by itself.
 */
import { apiCall } from './core';
import type { LiveAudienceAccount } from './livestream';

export type PrivateLiveStatus = 'host' | 'none' | 'waiting' | 'accepted' | 'declined' | 'removed' | 'left';

/** What a live's row says about its door, for the person looking. */
export interface PrivateLiveView {
  status: PrivateLiveStatus;
  askNote?: boolean;
}

export interface MyPrivateLive {
  status: PrivateLiveStatus;
  note: string;
  askNote: boolean;
  waiting: number;
  faces: LiveAudienceAccount[];
}

export interface PrivateLivePerson extends LiveAudienceAccount {
  note: string;
  askedAt: string;
}

export interface PrivateLiveRequests {
  waiting: PrivateLivePerson[];
  watching: PrivateLivePerson[];
  declined: PrivateLivePerson[];
  waitingCount: number;
  watchingCount: number;
}

export const PRIVATE_LIVE_NOTE_MAX = 140;

/** Private to this viewer until they are the host or were let in. */
export const isPrivateLiveShut = (view?: PrivateLiveView | null): boolean =>
  !!view && view.status !== 'host' && view.status !== 'accepted';

const path = (streamId: string) => {
  if (!/^[a-f\d]{24}$/i.test(streamId)) throw new Error('Invalid stream id');
  return `/api/live/${streamId}/join`;
};

export const getMyPrivateLive = (streamId: string) => apiCall<MyPrivateLive>(path(streamId), { requiresAuth: true });

export const askToJoinLive = (streamId: string, note?: string) =>
  apiCall<MyPrivateLive>(path(streamId), { method: 'POST', body: { note: note?.trim() || undefined }, requiresAuth: true });

export const leaveWaitingRoom = (streamId: string) =>
  apiCall<MyPrivateLive>(path(streamId), { method: 'DELETE', requiresAuth: true });

export const getPrivateLiveRequests = (streamId: string) =>
  apiCall<PrivateLiveRequests>(`${path(streamId)}/requests`, { requiresAuth: true });

export type PrivateLiveAnswer = 'accept' | 'decline' | 'remove';

export const answerPrivateLive = (streamId: string, answer: PrivateLiveAnswer, address: string) =>
  apiCall<PrivateLiveRequests>(`${path(streamId)}/${answer}`, { method: 'POST', body: { address }, requiresAuth: true });

export const acceptAllPrivateLive = (streamId: string) =>
  apiCall<PrivateLiveRequests>(`${path(streamId)}/accept`, { method: 'POST', body: { all: true }, requiresAuth: true });
