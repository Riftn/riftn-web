/**
 * Age check: a face check first, a photo ID when that isn't enough.
 *
 * The server answers one word, never an age. Face photos are read once and
 * not saved; ID photos are deleted once the team has decided.
 *
 * @module lib/api/dehub/age-check
 */

import { apiCall, authedUpload } from './core';

export type AgeMove = 'smile' | 'open_mouth' | 'close_eyes' | 'look_up' | 'raise_hand';
export type AgeRejectReason = 'under_age' | 'unreadable' | 'no_match' | 'not_accepted';

export interface AgeCheckStatus {
  status: 'none' | 'review' | 'passed' | 'rejected';
  reason: AgeRejectReason | null;
  submittedAt: string | null;
  /** Whether the face check may still be used, and how many tries are left today. */
  face: { open: boolean; left: number };
}

export type AgeFaceAnswer =
  | { result: 'passed' }
  | { result: 'id_needed' }
  | { result: 'retry'; hint: 'face' | 'live' | 'moves' };

type Answer<T> = { status: boolean; result: T };

export const getAgeCheck = () =>
  apiCall<Answer<AgeCheckStatus>>('/api/age-check', { requiresAuth: true }).then(r => r.result);

export const startAgeFace = () =>
  apiCall<Answer<{ id: string; moves: AgeMove[]; seconds: number }>>('/api/age-check/face/start', { method: 'POST', requiresAuth: true }).then(r => r.result);

export function sendAgeFace(id: string, photos: { front: Blob; first: Blob; second: Blob }) {
  const form = new FormData();
  form.append('id', id);
  form.append('front', photos.front, 'front.jpg');
  form.append('first', photos.first, 'first.jpg');
  form.append('second', photos.second, 'second.jpg');
  return authedUpload<Answer<AgeFaceAnswer>>('/api/age-check/face', form, { timeoutMs: 60_000 }).then(r => r.result);
}

export function sendAgeId(front: Blob, selfie: Blob) {
  const form = new FormData();
  form.append('front', front, 'id.jpg');
  form.append('selfie', selfie, 'selfie.jpg');
  return authedUpload<Answer<AgeCheckStatus>>('/api/age-check/id', form, { timeoutMs: 120_000 }).then(r => r.result);
}

export const withdrawAgeId = () =>
  apiCall<Answer<AgeCheckStatus>>('/api/age-check/id', { method: 'DELETE', requiresAuth: true }).then(r => r.result);
