import { apiCall } from './core';

export type FaqStatus = 'answered' | 'undecided' | 'waiting';
export interface FaqAnswer { key: string; status: FaqStatus; answer: string; updatedAt: string }
/** Answers the owner changed on the page, and how many people asked each question this week. */
export interface FaqPage { answers: FaqAnswer[]; asked: Record<string, number> }

export const getFaqPage = () => apiCall<FaqPage>('/api/faq');
export const getFaqAccess = () => apiCall<{ canEdit: boolean }>('/api/faq/access', { requiresAuth: true });
export const saveFaqAnswer = (key: string, status: FaqStatus, answer: string) =>
  apiCall<FaqAnswer>(`/api/faq/${key}`, { method: 'PUT', body: { status, answer }, requiresAuth: true });
