import { apiCall } from './core';

/** What you and one person see of each other. `true` is visible. They are never told. */
export interface PersonView {
  /** Their stories, on your story row. */
  theirStories: boolean;
  /** Their posts, in your feeds. Off is a mute. */
  theirPosts: boolean;
  myStories: boolean;
  myPosts: boolean;
}

export interface HiddenPerson extends PersonView {
  address: string;
  username?: string | null;
  displayName?: string | null;
  avatarImageUrl?: string | null;
}

const path = (address: string) => `/api/person-view/${encodeURIComponent(address.toLowerCase())}`;

export const getPersonView = (address: string) => apiCall<PersonView>(path(address), { requiresAuth: true });

export const setPersonView = (address: string, change: Partial<PersonView>) =>
  apiCall<PersonView>(path(address), { method: 'PUT', body: change, requiresAuth: true });

/** Everyone you hide something of, or something from, muted people included. */
export const getHiddenPeople = async () =>
  (await apiCall<{ items: HiddenPerson[] }>('/api/person-view', { requiresAuth: true })).items ?? [];
