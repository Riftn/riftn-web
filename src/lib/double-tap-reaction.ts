import { useSyncExternalStore } from 'react';
import { asReaction, isPositiveReaction, reactionMeta, type PostReaction } from './reactions';

/**
 * The reaction a phone double tap on a post sends (Settings > Appearance).
 * Kept on this device; the heart until the person picks another.
 * A mouse double click on a chat message sends it too (lib/dblclick-reply).
 */
const key = 'riftn.posts.doubleTapReaction';
export const DEFAULT_DOUBLE_TAP_REACTION: PostReaction = 'love';

const listeners = new Set<() => void>();

function read(): PostReaction {
  try {
    const value = asReaction(localStorage.getItem(key));
    return value && value !== 'like' && isPositiveReaction(value) ? value : DEFAULT_DOUBLE_TAP_REACTION;
  } catch {
    return DEFAULT_DOUBLE_TAP_REACTION;
  }
}

let current = typeof window === 'undefined' ? DEFAULT_DOUBLE_TAP_REACTION : read();

function update(value: PostReaction) {
  if (current === value) return;
  current = value;
  listeners.forEach((listener) => listener());
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === key || event.key === null) update(read());
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function getDoubleTapReaction(): PostReaction {
  return current;
}

export function setDoubleTapReaction(value: PostReaction) {
  if (!isPositiveReaction(value) || value === 'like') return;
  update(value);
  try { localStorage.setItem(key, value); }
  catch { /* Keep the choice for this session. */ }
}

/** What a double tap or double click on a chat message sends: the same pick, as its emoji. */
export function chatDoubleTapEmoji(): string {
  return reactionMeta(getDoubleTapReaction()).emoji;
}

export function useDoubleTapReaction(): PostReaction {
  return useSyncExternalStore(subscribe, getDoubleTapReaction, () => DEFAULT_DOUBLE_TAP_REACTION);
}
