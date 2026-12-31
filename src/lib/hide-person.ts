import { useSyncExternalStore } from 'react';
import type { PersonView } from '@/lib/api/dehub/person-view';

/** Who the Hide sheet is open for. The sheet itself loads on the first ask (PostMenuGate). */
export interface HidePersonOpen {
  address: string;
  /** Shown until their profile is here. */
  name?: string | null;
  /** Runs after each switch that was saved. */
  onChange?: (change: Partial<PersonView>) => void;
}

let current: HidePersonOpen | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export function openHidePerson(person: HidePersonOpen) {
  if (!person.address) return;
  current = person;
  emit();
}

export function closeHidePerson() {
  if (!current) return;
  current = null;
  emit();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export const useHidePersonState = () => useSyncExternalStore(subscribe, () => current, () => null);
