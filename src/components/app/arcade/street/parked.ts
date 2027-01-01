/**
 * The street stands still behind a game, so coming back needs no loading.
 * One at most, and only where there is memory for it and the game.
 */
import type { Street } from './world';

let parked: { street: Street; key: string; watch: number } | null = null;

export function dropStreet() {
  if (!parked) return;
  const { street, watch } = parked;
  parked = null;
  window.clearInterval(watch);
  street.close();
}

/** Whether this device can hold the street next to a game that asks for this many GB (GAME_FACTS). */
export function roomFor(ram: number) {
  const phone = !window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  // Safari and Firefox do not say how much there is, and nobody says more than 8.
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? (phone ? 4 : 8);
  return memory >= 4 && (ram <= 4 || (memory >= 8 && ram <= (phone ? 8 : 16)));
}

/** Puts the street away, or says it could not be kept. */
export function parkStreet(street: Street, key: string) {
  dropStreet();
  if (!street.rest(() => { if (parked?.street === street) dropStreet(); })) return false;
  // Whoever goes on from the game to the rest of Riftn does not carry the street along.
  const game = window.location.pathname;
  const watch = window.setInterval(() => {
    const { pathname } = window.location;
    if (pathname !== game && !pathname.startsWith('/arcade')) dropStreet();
  }, 15_000);
  parked = { street, key, watch };
  return true;
}

export const streetParked = (key: string) => parked?.key === key;

/** Hands the street over, once. A street for other games or another shape of window is let go. */
export function takeStreet(key: string) {
  if (!parked) return null;
  if (parked.key !== key) { dropStreet(); return null; }
  const { street, watch } = parked;
  parked = null;
  window.clearInterval(watch);
  return street;
}
