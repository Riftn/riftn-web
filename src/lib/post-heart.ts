import { useSyncExternalStore } from 'react';
import type { PostReaction } from './reactions';

const key = 'riftn.posts.heart';
const listeners = new Set<() => void>();

// Off by default for everyone: 👍 is the standard one-tap reaction. The heart is
// a personal preference (Settings > Appearance), never a platform-wide default.
function read() {
  try { return localStorage.getItem(key) === 'true'; }
  catch { return false; }
}

let enabled = read();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function update(value: boolean) {
  if (enabled === value) return;
  enabled = value;
  listeners.forEach(listener => listener());
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) update(read());
  });
}

export function setPostHeart(value: boolean) {
  update(value);
  try { localStorage.setItem(key, String(value)); }
  catch { /* Keep the choice for this session. */ }
}

export function usePostHeart() {
  return useSyncExternalStore(subscribe, () => enabled, () => false);
}

// Preserve the exact reaction for undo, including older boolean-only likes.
export function useHeartTap(held: PostReaction | null, liked: boolean, disliked: boolean, live = false): 'love' | 'like' | null {
  const preferred = usePostHeart() || live;
  if (!preferred || disliked || (held && held !== 'like' && held !== 'love')) return null;
  if (held === 'like' || held === 'love') return held;
  return liked ? 'like' : 'love';
}
