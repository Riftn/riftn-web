import { useSyncExternalStore } from 'react';

/*
 * How far each outgoing DM attachment has got, keyed by the line's clientKey
 * (the temp id the line is drawn under). Kept out of the query cache so a
 * progress tick repaints only the photo it belongs to, not the whole thread.
 */
const progress = new Map<string, number>();
const aborts = new Map<string, AbortController>();
const listeners = new Set<() => void>();

const emit = () => listeners.forEach(listener => listener());

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Starts tracking an upload and returns the signal that cancels it. */
export function beginDmUpload(key: string): AbortSignal {
  aborts.get(key)?.abort();
  const controller = new AbortController();
  aborts.set(key, controller);
  progress.set(key, 0);
  emit();
  return controller.signal;
}

export function setDmUploadProgress(key: string, percent: number): void {
  const next = Math.max(0, Math.min(100, Math.round(percent)));
  if (progress.get(key) === next) return;
  progress.set(key, next);
  emit();
}

export function endDmUpload(key: string): void {
  aborts.delete(key);
  if (!progress.delete(key)) return;
  emit();
}

/** The X on a sending photo. The send rejects with an AbortError. */
export function cancelDmUpload(key: string): void {
  aborts.get(key)?.abort();
}

export function isUploadAbort(error: unknown): boolean {
  return (error as { name?: string } | null)?.name === 'AbortError';
}

/** Percent sent for this line, or null when no upload is running for it. */
export function useDmUploadProgress(key: string | undefined): number | null {
  return useSyncExternalStore(subscribe, () => (key ? progress.get(key) ?? null : null), () => null);
}
