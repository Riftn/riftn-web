import type { SyntheticEvent } from 'react';

/**
 * React sends events up the component tree, so a touch on a drawer, dialog or
 * menu opened from a card also reaches the swipe handlers of the page behind
 * it, although the finger never touched that page.
 * True when the event happened on the surface itself.
 */
export function touchedHere(event: SyntheticEvent): boolean {
  return event.target instanceof Node && event.currentTarget.contains(event.target);
}
