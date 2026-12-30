import { useSyncExternalStore } from 'react';

/**
 * Where the extra "mark all read" button sits. This device's own pick comes first (it is
 * about the hand that holds it); the account keeps the last pick, so a device that has
 * lost its copy, or never had one, takes that instead of going back to Off.
 */
export type ReadButtonPlace = 'off' | 'left' | 'right' | 'move';
export const READ_BUTTON_PLACES: ReadButtonPlace[] = ['off', 'left', 'right', 'move'];
/** Key in the account's `customs`, the same in the app. */
export const READ_BUTTON_KEY = 'readButton';
export const READ_BUTTON_CHANGED_EVENT = 'riftn:read-button-changed';
const PLACE_KEY = 'riftn.readButton';

const listeners = new Set<() => void>();
const parse = (raw: unknown) => (READ_BUTTON_PLACES.includes(raw as ReadButtonPlace) ? (raw as ReadButtonPlace) : null);
const saved = () => {
  try { return parse(localStorage.getItem(PLACE_KEY)); } catch { return null; }
};
const write = (place: ReadButtonPlace) => {
  try { localStorage.setItem(PLACE_KEY, place); } catch { /* Private window: nothing to keep it in. */ }
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useReadButtonPlace = () => useSyncExternalStore(subscribe, () => saved() ?? 'off', () => 'off' as ReadButtonPlace);

export function setReadButtonPlace(place: ReadButtonPlace) {
  write(place);
  window.dispatchEvent(new CustomEvent(READ_BUTTON_CHANGED_EVENT));
}

/** Account value in. True when this device has a pick the account has never had. */
export function adoptAccountReadButton(customs: Record<string, unknown> | undefined): boolean {
  const account = parse(customs?.[READ_BUTTON_KEY]);
  const here = saved();
  if (account && !here) write(account);
  return !!here && !account;
}

/** This device's pick as a customs entry; nothing when it has none. */
export function readButtonCustoms(): Record<string, string> {
  const place = saved();
  return place ? { [READ_BUTTON_KEY]: place } : {};
}
