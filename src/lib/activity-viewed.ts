import { useSyncExternalStore } from 'react';

const KEY = 'riftn.activityViewed';
const KEEP = 500;

/**
 * What this device has already opened from the activity bar: `story:<id>`,
 * `stream:<id>`, `lobby:<code>`, `mint:<id>`... A viewed tile loses its ring,
 * and a new live, story or post has a new key, so its ring comes back.
 */
function read(): ReadonlySet<string> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return new Set(Array.isArray(saved) ? saved.filter((key): key is string => typeof key === 'string') : []);
  } catch {
    return new Set();
  }
}

let viewed = read();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

const getViewed = () => viewed;

export function useViewedActivity() {
  return useSyncExternalStore(subscribe, getViewed, getViewed);
}

export function markActivityViewed(keys: string[]) {
  const fresh = keys.filter(key => !viewed.has(key));
  if (!fresh.length) return;
  viewed = new Set([...viewed, ...fresh].slice(-KEEP));
  try { localStorage.setItem(KEY, JSON.stringify([...viewed])); } catch { /* Keep it for this visit. */ }
  listeners.forEach(listener => listener());
}
