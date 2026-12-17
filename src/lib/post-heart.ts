import { useSyncExternalStore } from 'react';
import type { PostReaction } from './reactions';

const key = 'riftn.posts.heart';
const listeners = new Set<() => void>();

// The heart is the platform's one-tap reaction on posts, Shorts and comments.
// Thumbs is a personal opt-out (Settings > Appearance): only an explicit 'false'
// keeps it. The Build page keeps its own thumbs and never reads this.
function read() {
  try { return localStorage.getItem(key) !== 'false'; }
  catch { return true; }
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
  return useSyncExternalStore(subscribe, () => enabled, () => true);
}

// Preserve the exact reaction for undo, including older boolean-only likes.
export function useHeartTap(held: PostReaction | null, liked: boolean, disliked: boolean, live = false): 'love' | 'like' | null {
  const preferred = usePostHeart() || live;
  if (!preferred || disliked || (held && held !== 'like' && held !== 'love')) return null;
  if (held === 'like' || held === 'love') return held;
  return liked ? 'like' : 'love';
}
