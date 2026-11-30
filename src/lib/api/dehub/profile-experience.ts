/**
 * Work experience API (riftn-backend src/profile-experience).
 *
 * @module lib/api/dehub/profile-experience
 */
import { apiCall, authedUpload } from './core';
import { readExperience, type ExperienceEntry } from '@/lib/profile-experience';

export type ExperienceDraft = Omit<ExperienceEntry, 'accountUsername'>;

/** Saves the whole list; answers with what the server stored (tags resolved, sorted). */
export async function saveExperience(list: ExperienceDraft[]): Promise<ExperienceEntry[]> {
  const experience = list.map(({ company, title, start, end, logo, account }) => ({ company, title, start, end, logo, account }));
  const response = await apiCall<{ status?: boolean; error?: string; result?: unknown }>('/api/profile-experience', { method: 'PUT', body: { experience }, requiresAuth: true });
  if (response && response.status === false) throw new Error(response.error || 'Request failed');
  return readExperience(response?.result ?? response);
}

/** Uploads a logo picked from the gallery; answers with its CDN key. */
export async function uploadExperienceLogo(file: File): Promise<string> {
  const formData = new FormData();
  formData.append('logo', file);
  const response = await authedUpload<{ status?: boolean; result?: string; error?: string }>('/api/profile-experience/logo', formData);
  if (!response?.status || !response.result) throw new Error(response?.error || 'Upload failed');
  return response.result;
}
