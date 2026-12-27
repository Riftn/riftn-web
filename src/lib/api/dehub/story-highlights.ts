import { apiCall } from './core';
import type { StoryAuthor, StoryItem } from './stories';

/** A named circle on a profile: stories its owner chose from their archive. */
export interface StoryHighlight {
  id: string;
  title: string;
  /** How many of its stories you can see. */
  count: number;
  cover: StoryItem;
  /** Yours only. */
  storyIds?: string[];
}

export const HIGHLIGHT_NAME_MAX = 30;
export const HIGHLIGHT_STORIES_MAX = 100;

const base = '/api/stories/highlights';

export function getHighlights(address: string, signedIn = false): Promise<{ highlights: StoryHighlight[] }> {
  return apiCall(`${base}/of/${encodeURIComponent(address.toLowerCase())}`, { requiresAuth: signedIn });
}

export function openHighlight(id: string, signedIn = false): Promise<{ id: string; title: string; author: StoryAuthor; items: StoryItem[] }> {
  return apiCall(`${base}/${encodeURIComponent(id)}`, { requiresAuth: signedIn });
}

/** Creates one, or changes the one named by `id`. Each story keeps the audience it was shared with. */
export function saveHighlight(id: string | null, body: { title: string; storyIds: string[] }): Promise<{ id: string }> {
  return apiCall(id ? `${base}/${encodeURIComponent(id)}` : base, { method: id ? 'PATCH' : 'POST', body, requiresAuth: true });
}

export function deleteHighlight(id: string): Promise<{ ok: boolean }> {
  return apiCall(`${base}/${encodeURIComponent(id)}`, { method: 'DELETE', requiresAuth: true });
}
