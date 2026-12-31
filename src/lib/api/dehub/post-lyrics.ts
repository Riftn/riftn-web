import { apiCall } from './core';

/** A song's own lyrics (riftn-backend src/post-lyrics). Empty text means none. */
export async function getPostLyrics(tokenId: number): Promise<{ text: string }> {
  return apiCall(`/api/post-lyrics/${tokenId}`, { requiresAuth: false });
}

export async function savePostLyrics(tokenId: number, text: string): Promise<{ text: string }> {
  return apiCall(`/api/post-lyrics/${tokenId}`, { method: 'PUT', body: { text }, requiresAuth: true });
}
