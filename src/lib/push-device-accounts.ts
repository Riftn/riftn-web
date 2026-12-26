/**
 * Several accounts can be signed in on one browser. Each one registers this
 * browser's push subscription under its own address, so alerts arrive for all
 * of them (each starting with its @handle). A bell in the account switcher
 * keeps one account quiet here. The server is told which accounts are still
 * on this browser with every registration, so a removed one stops reaching it.
 */
import { useSyncExternalStore } from 'react';

const MUTED_KEY = 'riftn.pushMutedAccounts';
export const PUSH_MUTED_CHANGED_EVENT = 'riftn:push-muted-changed';

const EMPTY: string[] = [];
let copy: { raw: string | null; list: string[] } | null = null;

export function getMutedPushAccounts(): string[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(MUTED_KEY);
  } catch {
    return EMPTY;
  }
  if (copy && copy.raw === raw) return copy.list;
  let list: string[] = EMPTY;
  try {
    const parsed = JSON.parse(raw || '[]');
    if (Array.isArray(parsed)) list = parsed.filter((a): a is string => typeof a === 'string');
  } catch { /* unreadable: nothing muted */ }
  copy = { raw, list };
  return list;
}

export function setPushAccountMuted(address: string, muted: boolean): void {
  const target = address.toLowerCase();
  const next = getMutedPushAccounts().filter((a) => a !== target);
  if (muted) next.push(target);
  try {
    localStorage.setItem(MUTED_KEY, JSON.stringify(next));
  } catch { /* storage full or blocked: the switch stays as it was */ }
  window.dispatchEvent(new Event(PUSH_MUTED_CHANGED_EVENT));
}

function subscribe(onChange: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === MUTED_KEY) onChange();
  };
  window.addEventListener(PUSH_MUTED_CHANGED_EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(PUSH_MUTED_CHANGED_EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

/** Every account this browser stays quiet for, as a live list. */
export function useMutedPushAccounts(): string[] {
  return useSyncExternalStore(subscribe, getMutedPushAccounts, () => EMPTY);
}

/** Own sign-ins this browser can still open, plus whoever is signed in now. */
export function deviceAccountAddresses(
  profiles: Array<{ address: string; session: unknown; team?: unknown }>,
  current: string | null | undefined,
): string[] {
  const out = new Set<string>();
  if (current) out.add(current.toLowerCase());
  for (const profile of profiles) {
    if (profile.team || !profile.session || !profile.address) continue;
    out.add(profile.address.toLowerCase());
  }
  return [...out].sort();
}
