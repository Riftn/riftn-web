/**
 * "Post backgrounds in feeds" (Settings > Appearance > Layout). On by default (Requests board); a reader can switch it off.
 *
 * Creators pick a backdrop for their text posts (hold your profile header).
 * It always shows on their profile and on an opened post. This switch lets a
 * reader see it on Home and the other feeds too. It is stored per device,
 * like auto-translate, and read at render time, so flipping it applies at once.
 *
 * @module lib/feed-post-bg-setting
 */

import type { TextPost } from '@/types/feed.types';

const KEY = 'riftn.feedPostBg';
const listeners = new Set<() => void>();

export function subscribeFeedPostBg(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function feedPostBgEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setFeedPostBgEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(KEY, enabled ? 'on' : 'off');
  } catch {
    // Storage disabled; the setting just will not persist.
  }
  listeners.forEach((listener) => listener());
}

/** True when a text post could carry a backdrop. No parsing, so it is cheap on Home's first load. */
export function mayHavePostBg(post: Pick<TextPost, 'articleBody' | 'postBg' | 'authorPostBg'>): boolean {
  return !post.articleBody && !!(post.postBg || post.authorPostBg?.postBg);
}
