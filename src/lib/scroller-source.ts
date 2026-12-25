/**
 * Which Home feed the Scroller menu asked for from another page. Home may not
 * be mounted yet, so the pick waits here until its feed reads it.
 */
export type ScrollerSourcePick = 'foryou' | 'following' | 'live';
const EVENT = 'scroller-source';
let waiting: ScrollerSourcePick | null = null;

export function openScrollerSource(pick: ScrollerSourcePick) {
  waiting = pick;
  window.dispatchEvent(new Event(EVENT));
}

export function takeScrollerSource() {
  const pick = waiting;
  waiting = null;
  return pick;
}

export function onScrollerSource(listener: () => void) {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
